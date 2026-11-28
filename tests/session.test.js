import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";

process.env.TOKEN_SECRET = crypto.randomBytes(32).toString("hex");
process.env.TOKEN_EXPIRED = "1h";
process.env.BCRYPTION_STRONG = "4";
process.env.NODE_ENV = "test";
process.env.MONGO_URL ||= "mongodb://127.0.0.1:27017/hospelyra_test";
process.env.FRONTEND_URL = "http://localhost:5173";

const [
  { default: Session },
  { default: Patient },
  { default: Employee },
  { default: Hospital },
  { default: User },
  { default: Subscription },
  { signToken },
  {
    createSession,
    listSessions,
    getSession,
    updateSession,
    approveSession,
    rejectSession,
    completeSession,
    cancelSession,
  },
  { default: app },
  {
    createSessionSchema,
    updateSessionSchema,
    approveSessionSchema,
    sessionListQuerySchema,
  },
] = await Promise.all([
  import("../models/Session.model.js"),
  import("../models/Patient.model.js"),
  import("../models/Employee.model.js"),
  import("../models/Hospital.model.js"),
  import("../models/User.model.js"),
  import("../models/Subscription.model.js"),
  import("../utils/jwt.js"),
  import("../services/session.service.js"),
  import("../app.js"),
  import("../validators/session.validator.js"),
]);

const queryResult = (value) => ({
  select() { return this; },
  populate() { return this; },
  sort() { return this; },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const stub = (context, object, name, replacement) => {
  const original = object[name];
  object[name] = replacement;
  context.after(() => {
    object[name] = original;
  });
};

const makeEmployee = (role = "admin", hospitalId = new mongoose.Types.ObjectId()) => ({
  _id: new mongoose.Types.ObjectId(),
  role,
  isActive: true,
  hospitalId,
});

test("session creation trusts Employee tenant context and validates related records", async (t) => {
  const employee = makeEmployee();
  const patientId = new mongoose.Types.ObjectId();
  const doctorId = new mongoose.Types.ObjectId();
  const patient = { _id: patientId, hospitalId: employee.hospitalId };
  const doctor = { _id: doctorId, hospitalId: employee.hospitalId, role: "doctor" };
  let savedSession;

  stub(t, Patient, "findOne", (filter) => {
    assert.equal(String(filter.hospitalId), employee.hospitalId.toString());
    return queryResult(String(filter._id) === patientId.toString() ? patient : null);
  });
  stub(t, Employee, "findOne", (filter) => {
    assert.equal(String(filter.hospitalId), employee.hospitalId.toString());
    assert.equal(filter.role, "doctor");
    assert.equal(filter.isActive, true);
    return queryResult(String(filter._id) === doctorId.toString() ? doctor : null);
  });
  stub(t, Session.prototype, "save", async function () {
    savedSession = this;
    return this;
  });

  const created = await createSession(employee, {
    patientId,
    doctorId,
    serviceType: "consultation",
    hospitalId: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    reviewedBy: new mongoose.Types.ObjectId(),
    status: "approved",
  });
  assert.equal(created, savedSession);
  assert.equal(String(savedSession.hospitalId), employee.hospitalId.toString());
  assert.equal(String(savedSession.createdBy), employee._id.toString());
  assert.equal(String(savedSession.patientId), patientId.toString());
  assert.equal(String(savedSession.doctorId), doctorId.toString());
  assert.equal(savedSession.status, "requested");
  assert.equal(savedSession.reviewedBy, undefined);

  const doctorEmployee = {
    ...makeEmployee("doctor", employee.hospitalId),
    _id: doctorId,
  };
  const selfAssignedSession = await createSession(doctorEmployee, {
    patientId,
    doctorId,
    medicalNotes: "Initial clinical note",
  });
  assert.equal(String(selfAssignedSession.createdBy), doctorId.toString());
  assert.equal(String(selfAssignedSession.doctorId), doctorId.toString());
  assert.equal(selfAssignedSession.medicalNotes, "Initial clinical note");

  await assert.rejects(createSession(employee, { patientId: new mongoose.Types.ObjectId() }), {
    statusCode: 404,
    message: "Patient not found",
  });
  stub(t, Patient, "findOne", (filter) => queryResult(
    String(filter._id) === patientId.toString() ? patient : null
  ));
  await assert.rejects(createSession(employee, { patientId, doctorId: new mongoose.Types.ObjectId() }), {
    statusCode: 404,
    message: "Active doctor not found in this hospital",
  });
});

test("session lists and updates remain tenant-scoped and reject protected direct updates", async (t) => {
  const employee = makeEmployee("doctor");
  const assignedSession = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId: employee.hospitalId,
    doctorId: employee._id,
    patientId: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    status: "requested",
    notes: "appointment note",
    medicalNotes: "private medical note",
  };
  let listFilter;
  let detailFilter;
  let updateFilter;
  let updateCalls = 0;
  let listProjection;
  let detailProjection;
  let updatedValues;

  stub(t, Session, "find", (filter) => {
    listFilter = filter;
    return {
      select(projection) {
        listProjection = projection;
        return this;
      },
      populate() { return this; },
      sort() { return Promise.resolve([assignedSession]); },
    };
  });
  stub(t, Session, "findOne", (filter) => {
    detailFilter = filter;
    return {
      select(projection) {
        detailProjection = projection;
        return this;
      },
      populate() { return this; },
      then(resolve, reject) {
        return Promise.resolve(assignedSession).then(resolve, reject);
      },
    };
  });
  stub(t, Session, "findOneAndUpdate", async (filter, update) => {
    updateCalls += 1;
    updateFilter = filter;
    updatedValues = update.$set;
    return { ...assignedSession, ...update.$set };
  });

  const sessions = await listSessions(employee, {
    status: "requested",
    doctorId: new mongoose.Types.ObjectId(),
    from: new Date("2026-01-01"),
    to: new Date("2026-12-31"),
  });
  assert.deepEqual(sessions, [assignedSession]);
  assert.equal(String(listFilter.hospitalId), employee.hospitalId.toString());
  assert.equal(String(listFilter.doctorId), employee._id.toString());
  assert.equal(listFilter.status, "requested");
  assert.deepEqual(listFilter.date, {
    $gte: new Date("2026-01-01"),
    $lte: new Date("2026-12-31"),
  });
  assert.equal(listProjection.includes("medicalNotes"), false);

  const detail = await getSession(assignedSession._id, employee);
  assert.equal(detail, assignedSession);
  assert.equal(String(detailFilter.hospitalId), employee.hospitalId.toString());
  assert.equal(detailProjection.includes("medicalNotes"), true);

  const otherDoctor = makeEmployee("doctor", employee.hospitalId);
  await assert.rejects(getSession(assignedSession._id, otherDoctor), { statusCode: 404 });
  await assert.rejects(listSessions(employee, {
    hospitalId: new mongoose.Types.ObjectId(),
  }), { statusCode: 400 });

  for (const protectedUpdate of [
    { hospitalId: new mongoose.Types.ObjectId() },
    { createdBy: new mongoose.Types.ObjectId() },
    { reviewedBy: new mongoose.Types.ObjectId() },
    { status: "approved" },
    {},
  ]) {
    await assert.rejects(
      updateSession(assignedSession._id, employee, protectedUpdate),
      { statusCode: 400 }
    );
  }
  assert.equal(updateCalls, 0);

  const updated = await updateSession(assignedSession._id, employee, {
    notes: "updated note",
  });
  assert.equal(updated.notes, "updated note");
  assert.equal(String(updateFilter.hospitalId), employee.hospitalId.toString());
  assert.equal(String(updateFilter.doctorId), employee._id.toString());
  assert.deepEqual(updatedValues, { notes: "updated note" });
});

test("doctor update and cancellation writes remain authorized after concurrent reassignment", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const doctorA = makeEmployee("doctor", hospitalId);
  const doctorB = makeEmployee("doctor", hospitalId);
  const supervisor = makeEmployee("supervisor", hospitalId);
  const creator = makeEmployee("receptionist", hospitalId);
  const session = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    patientId: new mongoose.Types.ObjectId(),
    createdBy: creator._id,
    doctorId: doctorA._id,
    status: "requested",
    notes: "before",
  };
  let reassignOnNextWrite;
  const updateFilters = [];
  const cancellationFilters = [];
  let successfulUpdates = 0;
  let successfulCancellations = 0;

  stub(t, Session, "findOne", (filter) => queryResult(
    String(filter._id) === session._id.toString()
      && String(filter.hospitalId) === hospitalId.toString()
      ? session
      : null
  ));
  stub(t, Session, "findOneAndUpdate", async (filter, update) => {
    if (reassignOnNextWrite) {
      session.doctorId = reassignOnNextWrite;
      reassignOnNextWrite = null;
    }

    if (update.$set.status === "cancelled") {
      cancellationFilters.push(filter);
    } else {
      updateFilters.push(filter);
    }

    const matches = (
      String(filter._id) === session._id.toString()
      && String(filter.hospitalId) === hospitalId.toString()
      && (
        typeof filter.status !== "string"
        || filter.status === session.status
      )
      && (
        !filter.status?.$in
        || filter.status.$in.includes(session.status)
      )
      && (
        filter.doctorId === undefined
        || String(filter.doctorId) === String(session.doctorId)
      )
      && (
        filter.createdBy === undefined
        || String(filter.createdBy) === String(session.createdBy)
      )
    );
    if (!matches) return null;

    Object.assign(session, update.$set);
    if (update.$set.status === "cancelled") successfulCancellations += 1;
    else successfulUpdates += 1;
    return session;
  });

  reassignOnNextWrite = doctorB._id;
  await assert.rejects(
    updateSession(session._id, doctorA, { notes: "Doctor A update" }),
    { statusCode: 409 }
  );
  assert.equal(String(session.doctorId), doctorB._id.toString());
  assert.equal(session.notes, "before");
  assert.equal(successfulUpdates, 0);
  assert.equal(String(updateFilters.at(-1).doctorId), doctorA._id.toString());

  const doctorBUpdate = await updateSession(session._id, doctorB, {
    notes: "Doctor B update",
  });
  assert.equal(doctorBUpdate.notes, "Doctor B update");
  assert.equal(String(updateFilters.at(-1).doctorId), doctorB._id.toString());
  assert.equal(successfulUpdates, 1);

  session.status = "requested";
  session.doctorId = doctorA._id;
  session.notes = "before cancellation";
  reassignOnNextWrite = doctorB._id;
  await assert.rejects(cancelSession(session._id, doctorA), { statusCode: 409 });
  assert.equal(String(session.doctorId), doctorB._id.toString());
  assert.equal(session.status, "requested");
  assert.equal(successfulCancellations, 0);
  assert.equal(String(cancellationFilters.at(-1).doctorId), doctorA._id.toString());

  const doctorBCancellation = await cancelSession(session._id, doctorB);
  assert.equal(doctorBCancellation.status, "cancelled");
  assert.equal(String(cancellationFilters.at(-1).doctorId), doctorB._id.toString());
  assert.equal(successfulCancellations, 1);

  session.status = "requested";
  session.doctorId = doctorA._id;
  const supervisorUpdated = await updateSession(session._id, supervisor, {
    notes: "Supervisor update",
  });
  assert.equal(supervisorUpdated.notes, "Supervisor update");
  assert.equal("doctorId" in updateFilters.at(-1), false);

  session.status = "requested";
  session.createdBy = creator._id;
  session.doctorId = doctorB._id;
  const creatorCancellation = await cancelSession(session._id, creator);
  assert.equal(creatorCancellation.status, "cancelled");
  assert.equal(String(cancellationFilters.at(-1).createdBy), creator._id.toString());
  assert.equal("doctorId" in cancellationFilters.at(-1), false);

  session.status = "approved";
  const supervisorCompleted = await completeSession(session._id, supervisor);
  assert.equal(supervisorCompleted.status, "completed");
  assert.equal("doctorId" in updateFilters.at(-1), false);
});

test("doctor completion remains bound to its assignment at write time", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const doctorA = makeEmployee("doctor", hospitalId);
  const doctorB = makeEmployee("doctor", hospitalId);
  const session = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    doctorId: doctorA._id,
    status: "approved",
  };
  let reassignOnNextWrite;
  const completionFilters = [];
  let successfulCompletions = 0;

  stub(t, Session, "findOne", (filter) => queryResult(
    String(filter._id) === session._id.toString()
      && String(filter.hospitalId) === hospitalId.toString()
      ? session
      : null
  ));
  stub(t, Session, "findOneAndUpdate", async (filter, update) => {
    if (reassignOnNextWrite) {
      session.doctorId = reassignOnNextWrite;
      reassignOnNextWrite = null;
    }
    completionFilters.push(filter);
    if (
      String(filter._id) !== session._id.toString()
      || String(filter.hospitalId) !== hospitalId.toString()
      || filter.status !== session.status
      || (
        filter.doctorId !== undefined
        && String(filter.doctorId) !== String(session.doctorId)
      )
    ) {
      return null;
    }
    Object.assign(session, update.$set);
    successfulCompletions += 1;
    return session;
  });

  reassignOnNextWrite = doctorB._id;
  await assert.rejects(completeSession(session._id, doctorA), { statusCode: 409 });
  assert.equal(String(session.doctorId), doctorB._id.toString());
  assert.equal(session.status, "approved");
  assert.equal(successfulCompletions, 0);
  assert.equal(String(completionFilters.at(-1).doctorId), doctorA._id.toString());

  const completedByDoctorB = await completeSession(session._id, doctorB);
  assert.equal(completedByDoctorB.status, "completed");
  assert.equal(String(completionFilters.at(-1).doctorId), doctorB._id.toString());
  assert.equal(successfulCompletions, 1);
});

test("receptionists cannot set or update medical notes through Session services", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const receptionist = makeEmployee("receptionist", hospitalId);
  const doctor = makeEmployee("doctor", hospitalId);
  const patientId = new mongoose.Types.ObjectId();
  const session = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    patientId,
    doctorId: doctor._id,
    createdBy: receptionist._id,
    status: "requested",
    medicalNotes: "Existing clinical note",
  };
  let saveCalls = 0;
  let sessionReadCalls = 0;
  let updateCalls = 0;

  stub(t, Patient, "findOne", () => queryResult({ _id: patientId }));
  stub(t, Employee, "findOne", () => queryResult({ _id: doctor._id }));
  stub(t, Session.prototype, "save", async () => {
    saveCalls += 1;
  });
  stub(t, Session, "findOne", () => {
    sessionReadCalls += 1;
    return queryResult(session);
  });
  stub(t, Session, "findOneAndUpdate", async () => {
    updateCalls += 1;
    return session;
  });

  await assert.rejects(createSession(receptionist, {
    patientId,
    doctorId: doctor._id,
    medicalNotes: "Unauthorized note",
  }), { statusCode: 403 });
  await assert.rejects(updateSession(session._id, receptionist, {
    medicalNotes: "Unauthorized modification",
  }), { statusCode: 403 });
  assert.equal(saveCalls, 0);
  assert.equal(sessionReadCalls, 0);
  assert.equal(updateCalls, 0);
  assert.equal(session.medicalNotes, "Existing clinical note");
});

test("session review and lifecycle operations enforce role and state transitions", async (t) => {
  const supervisor = makeEmployee("supervisor");
  const doctor = makeEmployee("doctor", supervisor.hospitalId);
  const patientId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const session = {
    _id: sessionId,
    hospitalId: supervisor.hospitalId,
    patientId,
    createdBy: supervisor._id,
    doctorId: undefined,
    reviewedBy: undefined,
    status: "requested",
  };

  stub(t, Employee, "findOne", (filter) => queryResult(
    String(filter._id) === doctor._id.toString()
      && String(filter.hospitalId) === supervisor.hospitalId.toString()
      && filter.role === "doctor"
      ? doctor
      : null
  ));
  stub(t, Session, "findOne", (filter) => queryResult(
    String(filter._id) === sessionId.toString()
      && String(filter.hospitalId) === supervisor.hospitalId.toString()
      ? session
      : null
  ));
  stub(t, Session, "findOneAndUpdate", async (filter, update) => {
    if (
      String(filter._id) !== sessionId.toString()
      || String(filter.hospitalId) !== supervisor.hospitalId.toString()
      || (typeof filter.status === "string" && session.status !== filter.status)
      || (filter.status?.$in && !filter.status.$in.includes(session.status))
    ) {
      return null;
    }
    Object.assign(session, update.$set);
    return session;
  });

  const approved = await approveSession(sessionId, supervisor, {
    doctorId: doctor._id,
    date: new Date("2026-12-01T10:00:00Z"),
    type: "online",
  });
  assert.equal(approved.status, "approved");
  assert.equal(String(approved.reviewedBy), supervisor._id.toString());
  assert.equal(String(approved.doctorId), doctor._id.toString());

  const completed = await completeSession(sessionId, doctor);
  assert.equal(completed.status, "completed");
  await assert.rejects(cancelSession(sessionId, supervisor), { statusCode: 409 });
  await assert.rejects(completeSession(sessionId, doctor), { statusCode: 409 });
  await assert.rejects(approveSession(sessionId, supervisor, {
    doctorId: doctor._id,
    date: new Date(),
    type: "offline",
  }), { statusCode: 409 });

  session.status = "requested";
  session.doctorId = undefined;
  const rejected = await rejectSession(sessionId, supervisor);
  assert.equal(rejected.status, "rejected");
  assert.equal(String(rejected.reviewedBy), supervisor._id.toString());
  await assert.rejects(rejectSession(sessionId, supervisor), { statusCode: 409 });

  session.status = "approved";
  session.createdBy = supervisor._id;
  const cancelled = await cancelSession(sessionId, supervisor);
  assert.equal(cancelled.status, "cancelled");
  await assert.rejects(completeSession(sessionId, supervisor), { statusCode: 409 });

  const receptionist = makeEmployee("receptionist", supervisor.hospitalId);
  await assert.rejects(approveSession(sessionId, receptionist, {
    doctorId: doctor._id,
    date: new Date(),
    type: "online",
  }), { statusCode: 403 });
});

test("session routes enforce employee authentication and omit medical notes for receptionists", async (t) => {
  const receptionist = makeEmployee("receptionist");
  const administrator = makeEmployee("admin", receptionist.hospitalId);
  const inactiveEmployee = {
    ...makeEmployee("doctor", receptionist.hospitalId),
    isActive: false,
  };
  const unapprovedHospitalId = new mongoose.Types.ObjectId();
  const unapprovedEmployee = makeEmployee("doctor", unapprovedHospitalId);
  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const platformAdmin = {
    _id: new mongoose.Types.ObjectId(),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const hospital = {
    _id: receptionist.hospitalId,
    status: "approved",
    userId: hospitalAccount._id,
  };
  const session = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId: receptionist.hospitalId,
    patientId: {
      _id: new mongoose.Types.ObjectId(),
      name: "Patient Name",
      phone: "555-0101",
      guardianIdImage: "private/guardian.pdf",
    },
    doctorId: { _id: administrator._id, name: "Doctor Name", role: "doctor", password: "secret" },
    createdBy: { _id: receptionist._id, name: "Receptionist", role: "receptionist" },
    reviewedBy: null,
    date: new Date("2026-12-01"),
    type: "offline",
    serviceType: "consultation",
    status: "requested",
    notes: "appointment note",
    medicalNotes: "confidential",
  };
  const foreignSession = {
    ...session,
    _id: new mongoose.Types.ObjectId(),
    hospitalId: new mongoose.Types.ObjectId(),
  };
  const sessionRecords = [session, foreignSession];
  const employees = new Map([
    [receptionist._id.toString(), receptionist],
    [administrator._id.toString(), administrator],
    [inactiveEmployee._id.toString(), inactiveEmployee],
    [unapprovedEmployee._id.toString(), unapprovedEmployee],
  ]);
  const users = new Map([
    [hospitalAccount._id.toString(), hospitalAccount],
    [platformAdmin._id.toString(), platformAdmin],
  ]);
  let capturedSessionFilter;

  stub(t, Employee, "findById", (id) => queryResult(employees.get(String(id)) || null));
  stub(t, Hospital, "findOne", async (filter) => {
    if (filter.status !== "approved") return null;
    if (filter._id && String(filter._id) === receptionist.hospitalId.toString()) {
      return hospital;
    }
    if (filter._id && String(filter._id) === unapprovedHospitalId.toString()) {
      return null;
    }
    if (filter.userId && String(filter.userId) === hospitalAccount._id.toString()) {
      return hospital;
    }
    return null;
  });
  stub(t, User, "findById", (id) => queryResult(users.get(String(id)) || null));
  stub(t, Subscription, "findOne", () => {
    const subscription = {
      _id: new mongoose.Types.ObjectId(),
      status: "active",
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000),
      planId: {
        isActive: true,
        features: ["sessionManagement"],
      },
    };
    return {
      populate() { return this; },
      select() { return this; },
      then(resolve, reject) {
        return Promise.resolve(subscription).then(resolve, reject);
      },
    };
  });
  stub(t, Session, "findOne", (filter) => {
    capturedSessionFilter = filter;
    const storedSession = sessionRecords.find(
      (candidate) => String(candidate._id) === String(filter._id)
    );
    return queryResult(
      storedSession
      && String(storedSession.hospitalId) === String(filter.hospitalId)
        ? storedSession
        : null
    );
  });
  stub(t, Session, "find", (filter) => {
    capturedSessionFilter = filter;
    return {
      select() { return this; },
      populate() { return this; },
      sort() {
        return Promise.resolve(sessionRecords.filter(
          (candidate) => String(candidate.hospitalId) === String(filter.hospitalId)
        ));
      },
    };
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/sessions`;
  const tokenFor = (account) => signToken({
    _id: account._id.toString(),
    role: account.role,
    ...(account.hospitalId ? { hospitalId: account.hospitalId.toString() } : {}),
    accountType: account.role === "hospitalAccount" || account.role === "platformAdmin"
      ? "platform"
      : "employee",
  });
  const get = (path, token) => fetch(`${baseUrl}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

  assert.equal((await get("/", null)).status, 401);
  assert.equal((await get("/", tokenFor(platformAdmin))).status, 403);
  assert.equal((await get("/", tokenFor(hospitalAccount))).status, 403);
  assert.equal((await get("/", tokenFor(inactiveEmployee))).status, 401);
  assert.equal((await get("/", tokenFor(unapprovedEmployee))).status, 401);

  const receptionistToken = tokenFor(receptionist);
  const detailsResponse = await get(`/${session._id}`, receptionistToken);
  assert.equal(detailsResponse.status, 200);
  const details = await detailsResponse.json();
  assert.equal("medicalNotes" in details.data.session, false);
  assert.equal("password" in details.data.session.doctor, false);
  assert.equal("guardianIdImage" in details.data.session.patient, false);

  const listResponse = await get("/", receptionistToken);
  assert.equal(listResponse.status, 200);
  const listBody = await listResponse.json();
  assert.equal("medicalNotes" in listBody.data.sessions[0], false);
  assert.equal(String(capturedSessionFilter.hospitalId), receptionist.hospitalId.toString());
  const crossHospitalDetailsResponse = await get(
    `/${foreignSession._id}`,
    receptionistToken
  );
  assert.equal(crossHospitalDetailsResponse.status, 404);

  const adminDetailsResponse = await get(`/${session._id}`, tokenFor(administrator));
  assert.equal(adminDetailsResponse.status, 200);
  const adminDetails = await adminDetailsResponse.json();
  assert.equal(adminDetails.data.session.medicalNotes, "confidential");

  assert.ok(createSessionSchema.validate({
    patientId: session.patientId._id.toString(),
    hospitalId: receptionist.hospitalId.toString(),
  }).error);
  assert.ok(updateSessionSchema.validate({ status: "approved" }).error);
  assert.ok(approveSessionSchema.validate({
    doctorId: administrator._id.toString(),
    date: "invalid date",
    type: "online",
  }).error);
  assert.ok(sessionListQuerySchema.validate({
    from: "2026-12-31",
    to: "2026-01-01",
  }).error);
});
