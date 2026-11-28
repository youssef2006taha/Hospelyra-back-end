import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Writable } from "node:stream";
import mongoose from "mongoose";

process.env.TOKEN_SECRET = crypto.randomBytes(32).toString("hex");
process.env.TOKEN_EXPIRED = "1h";
process.env.BCRYPTION_STRONG = "4";
process.env.NODE_ENV = "test";
process.env.MONGO_URL ||= "mongodb://127.0.0.1:27017/hospelyra_test";
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
process.env.CLOUDINARY_API_KEY = "test-key";
process.env.CLOUDINARY_API_SECRET = "test-secret";

const [
  { default: app },
  { default: User },
  { default: Employee },
  { default: Hospital },
  { default: Patient },
  { default: Subscription },
  { signToken },
  { v2: cloudinary },
] = await Promise.all([
  import("../app.js"),
  import("../models/User.model.js"),
  import("../models/Employee.model.js"),
  import("../models/Hospital.model.js"),
  import("../models/Patient.model.js"),
  import("../models/Subscription.model.js"),
  import("../utils/jwt.js"),
  import("cloudinary"),
]);

const stub = (context, object, name, replacement) => {
  const original = object[name];
  object[name] = replacement;
  context.after(() => {
    object[name] = original;
  });
};

const queryResult = (value) => ({
  select() { return this; },
  populate() { return this; },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const imageFile = (name = "identity.png") => new Blob(
  [Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
    "base64"
  )],
  { type: "image/png" }
);
const pdfFile = (name = "document.pdf") => new Blob(
  [Buffer.from("%PDF-1.7\nprivate test document")],
  { type: "application/pdf" }
);

const setup = async (t) => {
  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const hospitalId = new mongoose.Types.ObjectId();
  const hospital = {
    _id: hospitalId,
    userId: hospitalAccount._id,
    status: "approved",
    manager: {
      identityDocument: "legacy/manager-id.pdf",
      ownershipDocuments: ["legacy/ownership.pdf"],
    },
  };
  const platformAdmin = {
    _id: new mongoose.Types.ObjectId(),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const adminEmployee = {
    _id: new mongoose.Types.ObjectId(),
    role: "admin",
    isActive: true,
    hospitalId,
  };
  const receptionist = {
    _id: new mongoose.Types.ObjectId(),
    role: "receptionist",
    isActive: true,
    hospitalId,
  };
  const patient = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    guardianIdImage: "legacy/guardian.pdf",
  };
  const foreignPatientId = new mongoose.Types.ObjectId();
  const state = {
    cloudFailure: false,
    hospitalUpdateFailure: false,
    uploadDelayMs: 0,
    uploads: [],
    deletions: [],
    updateCalls: 0,
    ownershipUpdateFilters: [],
    signedUrlOptions: [],
  };

  const users = new Map([
    [hospitalAccount._id.toString(), hospitalAccount],
    [platformAdmin._id.toString(), platformAdmin],
  ]);
  const employees = new Map([
    [adminEmployee._id.toString(), adminEmployee],
    [receptionist._id.toString(), receptionist],
  ]);
  stub(t, User, "findById", (id) => queryResult(users.get(String(id)) || null));
  stub(t, Employee, "findById", (id) => queryResult(employees.get(String(id)) || null));
  stub(t, Hospital, "findOne", (filter) => {
    if (filter.userId) {
      const found = String(filter.userId) === String(hospitalAccount._id)
        && (!filter._id || String(filter._id) === String(hospitalId))
        && filter.status === hospital.status
        ? {
          ...hospital,
          manager: {
            ...hospital.manager,
            ownershipDocuments: [...hospital.manager.ownershipDocuments],
          },
        }
        : null;
      return queryResult(found);
    }
    if (filter._id) {
      const found = String(filter._id) === String(hospitalId)
        && filter.status === "approved"
        ? hospital
        : null;
      return queryResult(found);
    }
    return queryResult(null);
  });
  stub(t, Hospital, "findById", () => queryResult(hospital));
  stub(t, Hospital, "findOneAndUpdate", async (filter, update) => {
    state.updateCalls += 1;
    if (state.hospitalUpdateFailure) {
      throw new Error("mock hospital update failure");
    }
    if (
      String(filter._id) !== String(hospitalId)
      || String(filter.userId) !== String(hospitalAccount._id)
      || filter.status !== hospital.status
    ) {
      return null;
    }
    if (update.$set?.["manager.identityDocument"]) {
      hospital.manager.identityDocument = update.$set["manager.identityDocument"];
    }
    if (update.$push?.["manager.ownershipDocuments"]) {
      state.ownershipUpdateFilters.push(filter);
      const additions = update.$push["manager.ownershipDocuments"].$each;
      if (hospital.manager.ownershipDocuments.length + additions.length > 10) {
        return null;
      }
      hospital.manager.ownershipDocuments.push(
        ...additions
      );
    }
    return hospital;
  });
  stub(t, Patient, "findOne", (filter) => queryResult(
    String(filter._id) === String(patient._id)
    && String(filter.hospitalId) === String(hospitalId)
      ? patient
      : null
  ));
  stub(t, Patient, "findOneAndUpdate", async (filter, update) => {
    if (
      String(filter._id) !== String(patient._id)
      || String(filter.hospitalId) !== String(hospitalId)
    ) {
      return null;
    }
    patient.guardianIdImage = update.$set.guardianIdImage;
    return patient;
  });
  stub(t, Subscription, "findOne", () => queryResult({
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 86_400_000),
    planId: { isActive: true, features: ["patientManagement"] },
  }));
  stub(t, cloudinary.uploader, "upload_stream", (options, callback) => {
    const chunks = [];
    return new Writable({
      write(chunk, encoding, done) {
        chunks.push(Buffer.from(chunk));
        done();
      },
      final(done) {
        const completeUpload = () => {
          if (state.cloudFailure) {
            callback(new Error("mock Cloudinary failure"));
          } else {
            const bytes = Buffer.concat(chunks);
            const format = options.format || (
              bytes[0] === 0xff ? "jpg" : bytes.toString("ascii", 0, 5) === "%PDF-" ? "pdf" : "png"
            );
            state.uploads.push({ options, bytes });
            callback(null, {
              public_id: `${options.folder}/${options.public_id}`,
              format,
            });
          }
          done();
        };
        if (state.uploadDelayMs > 0) {
          setTimeout(completeUpload, state.uploadDelayMs);
        } else {
          completeUpload();
        }
      },
    });
  });
  stub(t, cloudinary.uploader, "destroy", async (publicId, options) => {
    state.deletions.push({ publicId, options });
    return { result: "ok" };
  });
  stub(t, cloudinary.utils, "private_download_url", (publicId, format, options) => {
    state.signedUrlOptions.push({ publicId, format, options });
    return "https://private.example.test/expiring-document-link";
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/documents`;
  const tokenForHospital = signToken({
    _id: hospitalAccount._id.toString(),
    role: "hospitalAccount",
    accountType: "platform",
  });
  const tokenForApplication = (applicationHospitalId = hospitalId) => signToken({
    _id: hospitalAccount._id.toString(),
    hospitalId: applicationHospitalId.toString(),
    role: "hospitalAccount",
    purpose: "hospitalApplicationDocuments",
  });
  const tokenForPlatformAdmin = signToken({
    _id: platformAdmin._id.toString(),
    role: "platformAdmin",
    accountType: "platform",
  });
  const tokenForEmployee = (employee) => signToken({
    _id: employee._id.toString(),
    role: employee.role,
    hospitalId: employee.hospitalId.toString(),
    accountType: "employee",
  });

  return {
    baseUrl,
    hospital,
    hospitalId,
    hospitalAccount,
    adminEmployee,
    receptionist,
    patient,
    foreignPatientId,
    state,
    tokenForHospital,
    tokenForApplication,
    tokenForPlatformAdmin,
    tokenForEmployee,
  };
};

const formRequest = (url, token, field, files, method = "POST") => {
  const body = new FormData();
  for (const [file, name] of files) {
    body.append(field, file, name);
  }
  return fetch(url, {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
  });
};

test("hospital identity and ownership uploads support private images and PDFs", async (t) => {
  const context = await setup(t);
  const identityResponse = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    context.tokenForHospital,
    "file",
    [[imageFile(), "manager.png"]]
  );
  assert.equal(identityResponse.status, 200);
  const identityBody = await identityResponse.json();
  assert.match(identityBody.data.documentReference, /^cld:v1:image:png:/);
  assert.equal(context.state.uploads[0].options.type, "authenticated");
  assert.equal(context.state.uploads[0].options.resource_type, "image");

  const privateLinkResponse = await fetch(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    { headers: { authorization: `Bearer ${context.tokenForHospital}` } }
  );
  assert.equal(privateLinkResponse.status, 200);
  assert.equal((await privateLinkResponse.json()).data.url, "https://private.example.test/expiring-document-link");
  assert.equal(context.state.signedUrlOptions[0].options.type, "authenticated");

  const ownershipResponse = await formRequest(
    `${context.baseUrl}/hospitals/me/ownership`,
    context.tokenForHospital,
    "files",
    [[pdfFile(), "ownership.pdf"], [imageFile("ownership.png"), "ownership.png"]]
  );
  assert.equal(ownershipResponse.status, 200);
  const ownershipBody = await ownershipResponse.json();
  assert.equal(ownershipBody.data.documentReferences.length, 3);
  assert.ok(ownershipBody.data.documentReferences.some((reference) => reference.startsWith("cld:v1:raw:pdf:")));
  assert.equal(context.state.uploads[1].options.resource_type, "raw");
  assert.equal(context.state.uploads[1].options.type, "authenticated");
});

test("document uploads reject invalid signatures and files over the size limit before storage", async (t) => {
  const context = await setup(t);
  const invalid = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    context.tokenForHospital,
    "file",
    [[new Blob(["not an image"], { type: "image/jpeg" }), "fake.jpg"]]
  );
  assert.equal(invalid.status, 400);
  assert.equal(context.state.uploads.length, 0);

  const oversized = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    context.tokenForHospital,
    "file",
    [[new Blob([Buffer.alloc(5 * 1024 * 1024 + 1, 0xff)], { type: "image/jpeg" }), "large.jpg"]]
  );
  assert.equal(oversized.status, 413);
  assert.equal(context.state.uploads.length, 0);
});

test("hospital document routes require ownership and do not accept public or employee callers", async (t) => {
  const context = await setup(t);
  const noToken = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    null,
    "file",
    [[imageFile(), "manager.jpg"]]
  );
  assert.equal(noToken.status, 401);

  const unauthenticatedRead = await fetch(
    `${context.baseUrl}/hospitals/me/manager-identity`
  );
  assert.equal(unauthenticatedRead.status, 401);

  const otherHospitalRead = await fetch(
    `${context.baseUrl}/hospitals/${new mongoose.Types.ObjectId()}/manager-identity`,
    { headers: { authorization: `Bearer ${context.tokenForHospital}` } }
  );
  assert.equal(otherHospitalRead.status, 403);

  const employeeToken = context.tokenForEmployee(context.adminEmployee);
  const employeeDenied = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    employeeToken,
    "file",
    [[imageFile(), "manager.jpg"]]
  );
  assert.equal(employeeDenied.status, 403);
  assert.equal(context.state.uploads.length, 0);
});

test("pending applicants can upload and retrieve only their own private hospital documents", async (t) => {
  const context = await setup(t);
  context.hospital.status = "pending";
  const applicantToken = context.tokenForApplication();
  const managerUrl = `${context.baseUrl}/applications/me/manager-identity`;
  const ownershipUrl = `${context.baseUrl}/applications/me/ownership`;

  const managerUpload = await formRequest(
    managerUrl,
    applicantToken,
    "file",
    [[imageFile(), "manager.png"]]
  );
  assert.equal(managerUpload.status, 200);
  assert.equal(context.hospital.manager.identityDocument.startsWith("cld:v1:image:png:"), true);

  const ownershipUpload = await formRequest(
    ownershipUrl,
    applicantToken,
    "files",
    [[pdfFile("title.pdf"), "title.pdf"], [imageFile("deed.png"), "deed.png"]]
  );
  assert.equal(ownershipUpload.status, 200);
  assert.equal(context.hospital.manager.ownershipDocuments.length, 3);

  const managerRead = await fetch(managerUrl, {
    headers: { authorization: `Bearer ${applicantToken}` },
  });
  assert.equal(managerRead.status, 200);
  assert.equal((await managerRead.json()).data.url, "https://private.example.test/expiring-document-link");

  const ownershipRead = await fetch(`${ownershipUrl}/1`, {
    headers: { authorization: `Bearer ${applicantToken}` },
  });
  assert.equal(ownershipRead.status, 200);

  const foreignApplicationRead = await fetch(managerUrl, {
    headers: { authorization: `Bearer ${context.tokenForApplication(new mongoose.Types.ObjectId())}` },
  });
  assert.equal(foreignApplicationRead.status, 403);
  const foreignApplicationUpload = await formRequest(
    managerUrl,
    context.tokenForApplication(new mongoose.Types.ObjectId()),
    "file",
    [[imageFile(), "foreign.png"]]
  );
  assert.equal(foreignApplicationUpload.status, 403);
  assert.equal(context.state.uploads.length, 3);
  assert.equal(context.state.signedUrlOptions.length, 2);

  const pendingDashboardAccess = await fetch(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    { headers: { authorization: `Bearer ${applicantToken}` } }
  );
  assert.equal(pendingDashboardAccess.status, 401);

  const adminReview = await fetch(
    `${context.baseUrl}/hospitals/${context.hospitalId}/manager-identity`,
    { headers: { authorization: `Bearer ${context.tokenForPlatformAdmin}` } }
  );
  assert.equal(adminReview.status, 200);
});

test("patient guardian document operations enforce role and hospital isolation", async (t) => {
  const context = await setup(t);
  const adminToken = context.tokenForEmployee(context.adminEmployee);
  const ownPatientUrl = `${context.baseUrl}/patients/${context.patient._id}/guardian-identity`;
  const ownUpload = await formRequest(
    ownPatientUrl,
    adminToken,
    "file",
    [[pdfFile("guardian.pdf"), "guardian.pdf"]]
  );
  assert.equal(ownUpload.status, 200);
  assert.match(context.patient.guardianIdImage, /^cld:v1:raw:pdf:/);

  const privateLinkResponse = await fetch(ownPatientUrl, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(privateLinkResponse.status, 200);
  assert.equal((await privateLinkResponse.json()).data.url, "https://private.example.test/expiring-document-link");
  assert.equal(context.state.signedUrlOptions[0].options.type, "authenticated");
  assert.ok(
    context.state.signedUrlOptions[0].options.expires_at
    <= Math.floor(Date.now() / 1000) + 300
  );

  const foreignPatientUrl = `${context.baseUrl}/patients/${context.foreignPatientId}/guardian-identity`;
  const foreignResponse = await formRequest(
    foreignPatientUrl,
    adminToken,
    "file",
    [[imageFile(), "foreign.png"]]
  );
  assert.equal(foreignResponse.status, 404);
  assert.equal(context.state.uploads.length, 1);

  const receptionistToken = context.tokenForEmployee(context.receptionist);
  const receptionistResponse = await formRequest(
    ownPatientUrl,
    receptionistToken,
    "file",
    [[imageFile(), "guardian.png"]]
  );
  assert.equal(receptionistResponse.status, 403);
  const receptionistRead = await fetch(ownPatientUrl, {
    headers: { authorization: `Bearer ${receptionistToken}` },
  });
  assert.equal(receptionistRead.status, 403);
});

test("Cloudinary failure leaves existing document references unchanged", async (t) => {
  const context = await setup(t);
  context.state.cloudFailure = true;
  const response = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    context.tokenForHospital,
    "file",
    [[imageFile(), "manager.jpg"]]
  );
  assert.equal(response.status, 502);
  assert.equal(context.hospital.manager.identityDocument, "legacy/manager-id.pdf");
  assert.equal(context.state.updateCalls, 0);
});

test("database failure cleans up the newly uploaded private document", async (t) => {
  const context = await setup(t);
  context.state.hospitalUpdateFailure = true;
  const response = await formRequest(
    `${context.baseUrl}/hospitals/me/manager-identity`,
    context.tokenForHospital,
    "file",
    [[imageFile(), "manager.jpg"]]
  );
  assert.equal(response.status, 500);
  assert.equal(context.hospital.manager.identityDocument, "legacy/manager-id.pdf");
  assert.equal(context.state.uploads.length, 1);
  assert.equal(context.state.deletions.length, 1);
  assert.equal(context.state.deletions[0].options.type, "authenticated");
});

test("ownership uploads preserve existing references and enforce the total document cap", async (t) => {
  const context = await setup(t);
  const references = Array.from({ length: 9 }, (_, index) => `legacy/ownership-${index}.pdf`);
  context.hospital.manager.ownershipDocuments = [...references];
  const tooMany = await formRequest(
    `${context.baseUrl}/hospitals/me/ownership`,
    context.tokenForHospital,
    "files",
    [[pdfFile(), "one.pdf"], [pdfFile("two.pdf"), "two.pdf"]]
  );
  assert.equal(tooMany.status, 400);
  assert.equal(context.state.uploads.length, 0);
  assert.deepEqual(context.hospital.manager.ownershipDocuments, references);

  const oneMore = await formRequest(
    `${context.baseUrl}/hospitals/me/ownership`,
    context.tokenForHospital,
    "files",
    [[pdfFile(), "one.pdf"]]
  );
  assert.equal(oneMore.status, 200);
  assert.equal(context.hospital.manager.ownershipDocuments.length, 10);
  assert.deepEqual(context.hospital.manager.ownershipDocuments.slice(0, 9), references);
  assert.ok(context.state.ownershipUpdateFilters[0].$expr);
});

test("ownership uploads accept five files when the total remains at ten", async (t) => {
  const context = await setup(t);
  context.hospital.manager.ownershipDocuments = Array.from(
    { length: 5 },
    (_, index) => `legacy/ownership-${index}.pdf`
  );
  const response = await formRequest(
    `${context.baseUrl}/hospitals/me/ownership`,
    context.tokenForHospital,
    "files",
    Array.from({ length: 5 }, (_, index) => [pdfFile(`title-${index}.pdf`), `title-${index}.pdf`])
  );
  assert.equal(response.status, 200);
  assert.equal(context.hospital.manager.ownershipDocuments.length, 10);

  const tooManyFiles = await formRequest(
    `${context.baseUrl}/hospitals/me/ownership`,
    context.tokenForHospital,
    "files",
    Array.from({ length: 6 }, (_, index) => [pdfFile(`extra-${index}.pdf`), `extra-${index}.pdf`])
  );
  assert.equal(tooManyFiles.status, 400);
  assert.equal(context.hospital.manager.ownershipDocuments.length, 10);
});

test("concurrent ownership appends enforce the atomic total limit and clean rejected uploads", async (t) => {
  const context = await setup(t);
  context.state.uploadDelayMs = 50;
  context.hospital.manager.ownershipDocuments = Array.from(
    { length: 9 },
    (_, index) => `legacy/ownership-${index}.pdf`
  );
  const url = `${context.baseUrl}/hospitals/me/ownership`;
  const [first, second] = await Promise.all([
    formRequest(url, context.tokenForHospital, "files", [[pdfFile("first.pdf"), "first.pdf"]]),
    formRequest(url, context.tokenForHospital, "files", [[pdfFile("second.pdf"), "second.pdf"]]),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 400]);
  assert.equal(context.hospital.manager.ownershipDocuments.length, 10);
  assert.equal(context.state.uploads.length, 2);
  assert.equal(context.state.deletions.length, 1);
  assert.ok(context.state.ownershipUpdateFilters.every((filter) => filter.$expr));
  const rejectedResponse = first.status === 400 ? first : second;
  assert.match((await rejectedResponse.json()).message, /at most 10 ownership documents/i);
});

test("patient guardian document references cannot be overwritten through patient updates", async () => {
  const { updatePatient } = await import("../services/patient.service.js");
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    role: "admin",
    isActive: true,
    hospitalId: new mongoose.Types.ObjectId(),
  };
  const patientId = new mongoose.Types.ObjectId();
  await assert.rejects(
    updatePatient(patientId, employee, { guardianIdImage: "https://untrusted.example/document.pdf" }),
    { statusCode: 400 }
  );
});
