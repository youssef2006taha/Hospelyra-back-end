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
  { default: app },
  { default: User },
  { default: Employee },
  { default: Hospital },
  { default: Patient },
  { default: Session },
  { default: Subscription },
  { default: Plan },
  { signToken },
] = await Promise.all([
  import("../app.js"),
  import("../models/User.model.js"),
  import("../models/Employee.model.js"),
  import("../models/Hospital.model.js"),
  import("../models/Patient.model.js"),
  import("../models/Session.model.js"),
  import("../models/Subscription.model.js"),
  import("../models/Plan.model.js"),
  import("../utils/jwt.js"),
]);

const stub = (context, object, name, replacement) => {
  const original = object[name];
  object[name] = replacement;
  context.after(() => {
    object[name] = original;
  });
};

const objectId = () => new mongoose.Types.ObjectId();

const makeQuery = (value) => ({
  populate() { return this; },
  select() { return this; },
  sort() { return this; },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const setup = async (t, options = {}) => {
  const hospitalId = objectId();
  const owner = {
    _id: objectId(),
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const platformAdmin = {
    _id: objectId(),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const superAdmin = {
    _id: objectId(),
    role: "superAdmin",
    isActive: true,
    isVerified: true,
  };
  const employee = (role) => ({
    _id: objectId(),
    role,
    isActive: true,
    hospitalId,
  });
  const admin = employee("admin");
  const supervisor = employee("supervisor");
  const receptionist = employee("receptionist");
  const doctor = employee("doctor");
  const hospital = {
    _id: hospitalId,
    userId: owner._id,
    status: "approved",
  };
  const plan = {
    _id: objectId(),
    name: "Demo Plan",
    description: "Current plan",
    duration: 1,
    durationUnit: "month",
    features: options.features || [
      "employeeManagement",
      "patientManagement",
      "sessionManagement",
    ],
    isActive: options.planActive !== false,
  };
  const latestSubscription = options.subscription === undefined
    ? {
      status: "active",
      startDate: new Date(Date.now() - 3_600_000),
      endDate: new Date(Date.now() + 86_400_000),
      planId: plan,
    }
    : options.subscription;
  const state = {
    empty: options.empty === true,
    failure: false,
    activeSubscription: options.activeSubscription === undefined
      ? latestSubscription?.status === "active" ? latestSubscription : null
      : options.activeSubscription,
    latestSubscription,
    updateCalls: 0,
    aggregatePipelines: {
      employee: [],
      patient: [],
      session: [],
      hospital: [],
      subscription: [],
    },
    countCalls: {
      employee: [],
      patient: [],
      plan: [],
    },
  };

  const users = new Map([
    [owner._id.toString(), owner],
    [platformAdmin._id.toString(), platformAdmin],
    [superAdmin._id.toString(), superAdmin],
  ]);
  const employees = new Map([
    [admin._id.toString(), admin],
    [supervisor._id.toString(), supervisor],
    [receptionist._id.toString(), receptionist],
    [doctor._id.toString(), doctor],
  ]);

  stub(t, User, "findById", (id) => makeQuery(users.get(String(id)) || null));
  stub(t, Employee, "findById", (id) => makeQuery(employees.get(String(id)) || null));
  stub(t, Hospital, "findOne", async (filter) => {
    if (filter.userId) {
      return String(filter.userId) === String(owner._id)
        && filter.status === "approved"
        ? hospital
        : null;
    }
    if (filter._id) {
      return String(filter._id) === String(hospitalId)
        && filter.status === "approved"
        ? hospital
        : null;
    }
    return null;
  });
  stub(t, Employee, "aggregate", async (pipeline) => {
    state.aggregatePipelines.employee.push(pipeline);
    if (state.failure) throw new Error("mock employee aggregate failure");
    if (state.empty) return [];
    return [{ _id: null, total: 7, active: 5, doctors: 2 }];
  });
  stub(t, Patient, "aggregate", async (pipeline) => {
    state.aggregatePipelines.patient.push(pipeline);
    if (state.failure) throw new Error("mock patient aggregate failure");
    if (state.empty) {
      return [{ total: [], recent: [] }];
    }
    return [{
      total: [{ count: 11 }],
      recent: [{
        _id: objectId(),
        name: "Recent Patient",
        createdAt: new Date("2026-11-25T10:00:00.000Z"),
        email: "private@example.test",
        guardianIdImage: "private/document.pdf",
      }],
    }];
  });
  stub(t, Session, "aggregate", async (pipeline) => {
    state.aggregatePipelines.session.push(pipeline);
    if (state.failure) throw new Error("mock session aggregate failure");
    if (pipeline[0]?.$match) {
      if (state.empty) {
        return [{
          byStatus: [],
          byType: [],
          byServiceType: [],
          upcomingApproved: [],
          recent: [],
        }];
      }
      const upcomingFacet = pipeline[1]?.$facet?.upcomingApproved || [];
      const upcomingMatch = upcomingFacet.find((stage) => stage.$match)?.$match;
      const upcomingLimit = upcomingFacet.find((stage) => stage.$limit)?.$limit || 5;
      const upcomingApproved = (options.sessions || [{
        _id: objectId(),
        date: new Date(Date.now() + 3_600_000),
        type: "online",
        serviceType: "consultation",
        status: "approved",
      }])
        .filter((session) => (
          session.status === upcomingMatch?.status
          && session.date > upcomingMatch?.date?.$gt
        ))
        .sort((left, right) => left.date - right.date)
        .slice(0, upcomingLimit)
        .map(({ _id, date, type, serviceType, status }) => ({
          _id,
          date,
          type,
          serviceType,
          status,
        }));
      return [{
        byStatus: [{ _id: "approved", count: 4 }, { _id: "completed", count: 2 }],
        byType: [{ _id: "online", count: 3 }, { _id: "offline", count: 3 }],
        byServiceType: [
          { _id: "consultation", count: 3 },
          { _id: "treatment", count: 2 },
          { _id: "followUp", count: 1 },
        ],
        upcomingApproved,
        recent: [{
          _id: objectId(),
          date: new Date(Date.now() + 3_600_000),
          type: "online",
          serviceType: "consultation",
          status: "approved",
          createdAt: new Date(),
          medicalNotes: "private",
          notes: "not for dashboard",
        }],
      }];
    }
    return state.empty
      ? []
      : [{ _id: "approved", count: 4 }, { _id: "completed", count: 3 }];
  });
  stub(t, Hospital, "aggregate", async (pipeline) => {
    state.aggregatePipelines.hospital.push(pipeline);
    if (state.failure) throw new Error("mock hospital aggregate failure");
    if (state.empty) {
      return [{
        total: [],
        byStatus: [],
        pendingTotal: [],
        pendingApplications: [],
      }];
    }
    return [{
      total: [{ count: 20 }],
      byStatus: [
        { _id: "pending", count: 4 },
        { _id: "approved", count: 14 },
        { _id: "rejected", count: 2 },
      ],
      pendingTotal: [{ count: 4 }],
      pendingApplications: [{
        _id: objectId(),
        name: "Pending Hospital",
        hospitalCode: "HSP-AABBCCDDEEFF",
        createdAt: new Date(),
        manager: { nationalId: "sensitive" },
      }],
    }];
  });
  stub(t, Subscription, "aggregate", async (pipeline) => {
    state.aggregatePipelines.subscription.push(pipeline);
    if (state.failure) throw new Error("mock subscription aggregate failure");
    return state.empty
      ? []
      : [
        { _id: "active", count: 8 },
        { _id: "pending", count: 2 },
        { _id: "expired", count: 3 },
        { _id: "cancelled", count: 1 },
      ];
  });
  stub(t, Subscription, "findOne", (filter) => (
    makeQuery(filter.status === "active"
      ? state.activeSubscription
      : state.latestSubscription)
  ));
  stub(t, Subscription, "findOneAndUpdate", async () => {
    state.updateCalls += 1;
    if (state.latestSubscription?.status === "active") {
      state.latestSubscription.status = "expired";
    }
    return { _id: objectId() };
  });
  stub(t, Employee, "countDocuments", async (filter) => {
    state.countCalls.employee.push(filter);
    if (state.failure) throw new Error("mock employee count failure");
    return state.empty ? 0 : 30;
  });
  stub(t, Patient, "countDocuments", async (filter) => {
    state.countCalls.patient.push(filter);
    if (state.failure) throw new Error("mock patient count failure");
    return state.empty ? 0 : 100;
  });
  stub(t, Plan, "countDocuments", async (filter) => {
    state.countCalls.plan.push(filter);
    if (state.failure) throw new Error("mock plan count failure");
    return state.empty ? 0 : 5;
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/dashboard`;
  const tokenFor = (account, accountType = "platform") => signToken({
    _id: account._id.toString(),
    role: account.role,
    ...(account.hospitalId ? { hospitalId: account.hospitalId.toString() } : {}),
    accountType,
  });

  return {
    baseUrl,
    hospitalId,
    owner,
    platformAdmin,
    superAdmin,
    admin,
    supervisor,
    receptionist,
    doctor,
    state,
    tokenFor,
  };
};

const get = (url, token) => fetch(url, {
  headers: token ? { authorization: `Bearer ${token}` } : {},
});

test("hospital dashboard returns scoped statistics and safe recent records", async (t) => {
  const context = await setup(t);
  const token = context.tokenFor(context.admin, "employee");
  const otherHospitalId = objectId();
  const response = await get(
    `${context.baseUrl}/hospital?hospitalId=${otherHospitalId}`,
    token
  );
  assert.equal(response.status, 200);
  const body = await response.json();

  assert.equal(body.success, true);
  assert.deepEqual(body.data.employees, { total: 7, active: 5, doctors: 2 });
  assert.equal(body.data.patients.total, 11);
  assert.equal(body.data.patients.recent[0].name, "Recent Patient");
  assert.equal("email" in body.data.patients.recent[0], false);
  assert.equal("guardianIdImage" in body.data.patients.recent[0], false);
  assert.deepEqual(body.data.sessions.byStatus, {
    requested: 0,
    approved: 4,
    rejected: 0,
    completed: 2,
    cancelled: 0,
  });
  assert.deepEqual(body.data.sessions.byType, { online: 3, offline: 3 });
  assert.deepEqual(body.data.sessions.byServiceType, {
    consultation: 3,
    treatment: 2,
    followUp: 1,
  });
  assert.equal(body.data.sessions.upcomingApproved.length, 1);
  assert.equal("medicalNotes" in body.data.sessions.recent[0], false);
  assert.equal("notes" in body.data.sessions.recent[0], false);
  assert.equal(body.data.subscription.status, "active");
  assert.equal(body.data.subscription.plan.name, "Demo Plan");
  assert.equal(body.data.featureAccess.sessionManagement, true);

  const [employeePipeline] = context.state.aggregatePipelines.employee;
  const [patientPipeline] = context.state.aggregatePipelines.patient;
  const sessionPipeline = context.state.aggregatePipelines.session[0];
  assert.equal(String(employeePipeline[0].$match.hospitalId), String(context.hospitalId));
  assert.equal(String(patientPipeline[0].$match.hospitalId), String(context.hospitalId));
  assert.equal(String(sessionPipeline[0].$match.hospitalId), String(context.hospitalId));

  const upcomingMatch = sessionPipeline[1].$facet.upcomingApproved[0].$match;
  assert.equal(upcomingMatch.status, "approved");
  assert.ok(upcomingMatch.date.$gt instanceof Date);
  assert.ok(upcomingMatch.date.$gt.getTime() <= Date.now());
});

test("hospital dashboard derives scope from the authenticated hospital and not caller filters", async (t) => {
  const context = await setup(t);
  const token = context.tokenFor(context.owner);
  const response = await get(
    `${context.baseUrl}/hospital?hospitalId=${objectId()}`,
    token
  );
  assert.equal(response.status, 200);
  for (const [model, pipeline] of [
    ["employee", context.state.aggregatePipelines.employee[0]],
    ["patient", context.state.aggregatePipelines.patient[0]],
    ["session", context.state.aggregatePipelines.session[0]],
  ]) {
    assert.equal(String(pipeline[0].$match.hospitalId), String(context.hospitalId), model);
  }
});

test("only hospital accounts, admins, and supervisors can access the hospital dashboard", async (t) => {
  const context = await setup(t);
  assert.equal((await get(`${context.baseUrl}/hospital`)).status, 401);
  assert.equal(
    (await get(`${context.baseUrl}/hospital`, context.tokenFor(context.receptionist, "employee"))).status,
    403
  );
  assert.equal(
    (await get(`${context.baseUrl}/hospital`, context.tokenFor(context.doctor, "employee"))).status,
    403
  );
  assert.equal(
    (await get(`${context.baseUrl}/hospital`, context.tokenFor(context.platformAdmin))).status,
    403
  );
  assert.equal(
    (await get(`${context.baseUrl}/hospital`, context.tokenFor(context.supervisor, "employee"))).status,
    200
  );
});

test("hospital users cannot access platform-wide statistics", async (t) => {
  const context = await setup(t);
  assert.equal(
    (await get(`${context.baseUrl}/platform`, context.tokenFor(context.owner))).status,
    403
  );
  assert.equal(
    (await get(`${context.baseUrl}/platform`, context.tokenFor(context.admin, "employee"))).status,
    403
  );
});

test("platform administrators receive platform statistics without financial data", async (t) => {
  const context = await setup(t);
  const response = await get(
    `${context.baseUrl}/platform`,
    context.tokenFor(context.platformAdmin)
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.data.hospitals.total, 20);
  assert.deepEqual(body.data.hospitals.byStatus, {
    pending: 4,
    approved: 14,
    rejected: 2,
  });
  assert.equal(body.data.hospitals.pendingApplications.total, 4);
  assert.equal(body.data.hospitals.pendingApplications.items.length, 1);
  assert.equal("manager" in body.data.hospitals.pendingApplications.items[0], false);
  assert.deepEqual(body.data.subscriptions.byStatus, {
    pending: 2,
    active: 8,
    expired: 3,
    cancelled: 1,
  });
  assert.equal(body.data.plans.active, 5);
  assert.equal(body.data.patients.total, 100);
  assert.equal(body.data.employees.total, 30);
  assert.deepEqual(body.data.sessions.byStatus, {
    requested: 0,
    approved: 4,
    rejected: 0,
    completed: 3,
    cancelled: 0,
  });
  assert.equal("revenue" in body.data, false);
});

test("empty collections return zero counts and empty lists", async (t) => {
  const context = await setup(t, { empty: true });
  const hospitalResponse = await get(
    `${context.baseUrl}/hospital`,
    context.tokenFor(context.owner)
  );
  assert.equal(hospitalResponse.status, 200);
  const hospitalData = (await hospitalResponse.json()).data;
  assert.deepEqual(hospitalData.employees, { total: 0, active: 0, doctors: 0 });
  assert.deepEqual(hospitalData.patients, { total: 0, recent: [] });
  assert.deepEqual(hospitalData.sessions.byStatus, {
    requested: 0,
    approved: 0,
    rejected: 0,
    completed: 0,
    cancelled: 0,
  });
  assert.deepEqual(hospitalData.sessions.upcomingApproved, []);

  const platformResponse = await get(
    `${context.baseUrl}/platform`,
    context.tokenFor(context.platformAdmin)
  );
  assert.equal(platformResponse.status, 200);
  const platformData = (await platformResponse.json()).data;
  assert.equal(platformData.hospitals.total, 0);
  assert.deepEqual(platformData.hospitals.byStatus, {
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  assert.deepEqual(platformData.hospitals.pendingApplications, { total: 0, items: [] });
  assert.deepEqual(platformData.subscriptions.byStatus, {
    pending: 0,
    active: 0,
    expired: 0,
    cancelled: 0,
  });
  assert.equal(platformData.plans.active, 0);
  assert.equal(platformData.patients.total, 0);
  assert.equal(platformData.employees.total, 0);
});

test("dashboard hides feature data when a subscription is absent or expired", async (t) => {
  const missingContext = await setup(t, { subscription: null });
  const missingResponse = await get(
    `${missingContext.baseUrl}/hospital`,
    missingContext.tokenFor(missingContext.owner)
  );
  assert.equal(missingResponse.status, 200);
  const missingData = (await missingResponse.json()).data;
  assert.deepEqual(missingData.subscription, { status: "none", plan: null, endDate: null });
  assert.equal(missingData.employees, null);
  assert.equal(missingData.patients, null);
  assert.equal(missingData.sessions, null);

  const expiredSubscription = {
    status: "active",
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() - 1_000),
    planId: {
      _id: objectId(),
      name: "Expired Plan",
      isActive: true,
      features: ["employeeManagement", "patientManagement", "sessionManagement"],
    },
  };
  const expiredContext = await setup(t, {
    subscription: expiredSubscription,
    activeSubscription: expiredSubscription,
  });
  const expiredResponse = await get(
    `${expiredContext.baseUrl}/hospital`,
    expiredContext.tokenFor(expiredContext.owner)
  );
  assert.equal(expiredResponse.status, 200);
  const expiredData = (await expiredResponse.json()).data;
  assert.equal(expiredData.subscription.status, "expired");
  assert.equal(expiredData.employees, null);
  assert.equal(expiredData.patients, null);
  assert.equal(expiredData.sessions, null);
  assert.equal(expiredContext.state.updateCalls, 1);
});

test("upcoming sessions include only future approved sessions", async (t) => {
  const pastApproved = {
    _id: objectId(),
    date: new Date(Date.now() - 60_000),
    type: "online",
    serviceType: "consultation",
    status: "approved",
  };
  const futureRequested = {
    _id: objectId(),
    date: new Date(Date.now() + 60_000),
    type: "offline",
    serviceType: "treatment",
    status: "requested",
  };
  const futureApproved = {
    _id: objectId(),
    date: new Date(Date.now() + 120_000),
    type: "online",
    serviceType: "followUp",
    status: "approved",
  };
  const context = await setup(t, {
    sessions: [pastApproved, futureRequested, futureApproved],
  });
  const response = await get(
    `${context.baseUrl}/hospital`,
    context.tokenFor(context.owner)
  );
  assert.equal(response.status, 200);
  const upcoming = (await response.json()).data.sessions.upcomingApproved;
  assert.deepEqual(upcoming.map(({ _id }) => String(_id)), [
    String(futureApproved._id),
  ]);
});

test("future-dated active subscriptions are reported as not_started", async (t) => {
  const futureSubscription = {
    status: "active",
    startDate: new Date(Date.now() + 60_000),
    endDate: new Date(Date.now() + 86_400_000),
    planId: {
      _id: objectId(),
      name: "Scheduled Plan",
      isActive: true,
      features: ["employeeManagement", "patientManagement", "sessionManagement"],
    },
  };
  const context = await setup(t, { subscription: futureSubscription });
  const response = await get(
    `${context.baseUrl}/hospital`,
    context.tokenFor(context.owner)
  );
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.equal(data.subscription.status, "not_started");
  assert.equal(data.employees, null);
  assert.equal(data.patients, null);
  assert.equal(data.sessions, null);
});

test("dashboard does not expose statistics for disabled plan features", async (t) => {
  const context = await setup(t, {
    features: ["employeeManagement", "sessionManagement"],
  });
  const response = await get(
    `${context.baseUrl}/hospital`,
    context.tokenFor(context.admin, "employee")
  );
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.deepEqual(data.employees, { total: 7, active: 5, doctors: 2 });
  assert.equal(data.patients, null);
  assert.equal(data.featureAccess.patientManagement, false);
  assert.equal(context.state.aggregatePipelines.patient.length, 0);
});

test("dashboard database failures use the existing generic server error response", async (t) => {
  const context = await setup(t);
  context.state.failure = true;
  const response = await get(
    `${context.baseUrl}/hospital`,
    context.tokenFor(context.owner)
  );
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    success: false,
    message: "Internal server error",
  });
});
