import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

process.env.TOKEN_SECRET = crypto.randomBytes(32).toString("hex");
process.env.TOKEN_EXPIRED = "1h";
process.env.BCRYPTION_STRONG = "4";
process.env.NODE_ENV = "test";
process.env.MONGO_URL ||= "mongodb://127.0.0.1:27017/hospelyra_test";
process.env.FRONTEND_URL = "http://localhost:5173";

const [
  { default: User },
  { default: Employee },
  { default: Hospital },
  { default: Patient },
  { default: Subscription },
  { loginPlatform },
  { loginEmployee },
  { authenticate },
  { authorize },
  { loginRateLimit },
  { signToken, verifyToken },
  { hashPassword, comparePassword },
  {
    generateHospitalCode,
    createHospital,
    signupHospital,
    approveHospital,
    rejectHospital,
  },
  { default: app },
  { employeeLoginSchema },
  { createHospitalSchema },
  { hospitalSignupSchema },
  { currentAccount },
  { createHospitalController },
  { createEmployee, updateEmployee },
  { createPatient, listPatients, getPatient, updatePatient },
  {
    createEmployeeSchema,
    updateEmployeeSchema,
    employeeIdSchema,
    employeeStatusSchema,
  },
  {
    createPatientSchema,
    updatePatientSchema,
    patientIdSchema,
    patientListQuerySchema,
  },
] = await Promise.all([
  import("../models/User.model.js"),
  import("../models/Employee.model.js"),
  import("../models/Hospital.model.js"),
  import("../models/Patient.model.js"),
  import("../models/Subscription.model.js"),
  import("../services/platformAuth.service.js"),
  import("../services/employeeAuth.service.js"),
  import("../middleware/authenticate.js"),
  import("../middleware/authorization.js"),
  import("../middleware/loginRateLimit.js"),
  import("../utils/jwt.js"),
  import("../utils/password.js"),
  import("../services/hospital.service.js"),
  import("../app.js"),
  import("../validators/auth.validator.js"),
  import("../validators/hospital.validator.js"),
  import("../validators/hospital.validator.js"),
  import("../controllers/platformAuth.controller.js"),
  import("../controllers/hospital.controller.js"),
  import("../services/employee.service.js"),
  import("../services/patient.service.js"),
  import("../validators/employee.validator.js"),
  import("../validators/patient.validator.js"),
]);

const password = "ExamplePass123!";
const hospitalId = new mongoose.Types.ObjectId();
const managerDetails = () => ({
  name: "  Hospital Manager  ",
  email: " Manager.Contact@Example.com ",
  phone: " +1 555 123 4567 ",
  nationalId: " ID-12345 ",
});
const hospitalSignupPayload = () => ({
  account: {
    username: "Example Hospital",
    email: " Official@Hospital.example.org ",
    password,
  },
  hospital: {
    name: "Example Hospital",
    country: "Example Country",
    city: "Example City",
    street: "1 Main Street",
    phone: "+1 555 123 4567",
    email: "contact@hospital.example.org",
  },
  manager: managerDetails(),
});
const hospital = {
  _id: hospitalId,
  name: "Demo Hospital",
  hospitalCode: "HSP-A7F29C81D4B6",
  status: "approved",
};

const queryResult = (value) => ({
  select: async () => value,
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
});

const queryChainResult = (value) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

const stub = (testContext, object, name, replacement) => {
  const original = object[name];
  object[name] = replacement;
  testContext.after(() => {
    object[name] = original;
  });
};

const responseStub = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const requestWithToken = (token) => ({
  headers: token ? { authorization: `Bearer ${token}` } : {},
  get(name) {
    return this.headers[name];
  },
});

test("platform login handles valid, invalid, inactive, unverified, and unapproved accounts", async (t) => {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    username: "Platform Admin",
    email: "admin@example.com",
    password: await hashPassword(password),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  let linkedHospital = null;

  stub(t, User, "findOne", (filter) => {
    assert.deepEqual(filter, { email: "admin@example.com" });
    return queryResult(user);
  });
  stub(t, Hospital, "findOne", async (filter) => {
    assert.equal(filter.status, "approved");
    return linkedHospital;
  });

  const result = await loginPlatform({ email: " ADMIN@example.com ", password });
  assert.equal(verifyToken(result.token).accountType, "platform");
  assert.equal(verifyToken(result.token).role, "platformAdmin");
  await assert.rejects(loginPlatform({ email: user.email, password: "WrongPass123!" }), {
    statusCode: 401,
    message: "Invalid credentials",
  });

  user.isActive = false;
  await assert.rejects(loginPlatform({ email: user.email, password }), { statusCode: 401 });
  user.isActive = true;
  user.isVerified = false;
  await assert.rejects(loginPlatform({ email: user.email, password }), { statusCode: 401 });
  user.isVerified = true;

  user.role = "hospitalAccount";
  linkedHospital = { ...hospital, status: "pending" };
  await assert.rejects(loginPlatform({ email: user.email, password }), { statusCode: 401 });
  linkedHospital = { ...hospital, status: "rejected" };
  await assert.rejects(loginPlatform({ email: user.email, password }), { statusCode: 401 });
  linkedHospital = hospital;
  assert.equal((await loginPlatform({ email: user.email, password })).hospital, hospital);
});

test("employee login requires the identified approved hospital and an active employee", async (t) => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    name: "Doctor",
    email: "doctor@example.com",
    password: await hashPassword(password),
    role: "doctor",
    isActive: true,
    hospitalId,
  };
  let foundHospital = hospital;

  stub(t, Hospital, "findOne", async (filter) => {
    assert.equal(filter.status, "approved");
    return filter.hospitalCode === hospital.hospitalCode ? foundHospital : null;
  });
  stub(t, Employee, "findOne", (filter) => {
    assert.equal(filter.email, employee.email);
    assert.equal(String(filter.hospitalId), String(hospitalId));
    return queryResult(employee);
  });

  const result = await loginEmployee({
    hospitalCode: " hsp-a7f29c81d4b6 ",
    email: employee.email,
    password,
  });
  const payload = verifyToken(result.token);
  assert.equal(payload.accountType, "employee");
  assert.equal(payload.hospitalId, String(hospitalId));
  assert.equal(payload.role, "doctor");
  assert.ok(employeeLoginSchema.validate({
    hospitalCode: hospital.hospitalCode,
    email: employee.email,
    password,
    hospitalId: new mongoose.Types.ObjectId().toString(),
  }).error);

  await assert.rejects(loginEmployee({
    hospitalCode: hospital.hospitalCode,
    email: employee.email,
    password: "WrongPass123!",
  }), { statusCode: 401 });

  employee.isActive = false;
  await assert.rejects(loginEmployee({
    hospitalCode: hospital.hospitalCode,
    email: employee.email,
    password,
  }), { statusCode: 401 });
  employee.isActive = true;

  foundHospital = null;
  await assert.rejects(loginEmployee({
    hospitalCode: "HSP-FFFFFFFFFFFF",
    email: employee.email,
    password,
  }), { statusCode: 401 });
});

test("Bearer authentication handles missing, invalid, valid, and inactive accounts", async (t) => {
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    role: "doctor",
    isActive: true,
    hospitalId,
  };
  let currentHospital = hospital;
  stub(t, Employee, "findById", () => queryResult(employee));
  stub(t, Hospital, "findOne", async () => currentHospital);

  const missingResponse = responseStub();
  await authenticate(requestWithToken(), missingResponse, () => assert.fail("next should not run"));
  assert.equal(missingResponse.statusCode, 401);

  const invalidResponse = responseStub();
  await authenticate(requestWithToken("invalid"), invalidResponse, () => assert.fail("next should not run"));
  assert.equal(invalidResponse.statusCode, 401);

  const expiredToken = jwt.sign(
    { _id: employee._id.toString(), role: "doctor", accountType: "employee" },
    process.env.TOKEN_SECRET,
    { expiresIn: -1 }
  );
  const expiredResponse = responseStub();
  await authenticate(requestWithToken(expiredToken), expiredResponse, () => assert.fail("next should not run"));
  assert.equal(expiredResponse.statusCode, 401);

  const validToken = signToken({
    _id: employee._id.toString(),
    role: "doctor",
    hospitalId: hospitalId.toString(),
    accountType: "employee",
  });
  const request = requestWithToken(validToken);
  let nextCalled = false;
  await authenticate(request, responseStub(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(request.user.accountType, "employee");
  assert.equal(request.user.hospitalId, hospitalId.toString());

  currentHospital = { ...hospital, status: "pending" };
  const pendingHospitalResponse = responseStub();
  await authenticate(requestWithToken(validToken), pendingHospitalResponse, () => assert.fail("next should not run"));
  assert.equal(pendingHospitalResponse.statusCode, 401);
  currentHospital = hospital;

  const otherHospitalToken = signToken({
    _id: employee._id.toString(),
    role: "doctor",
    hospitalId: new mongoose.Types.ObjectId().toString(),
    accountType: "employee",
  });
  const otherHospitalResponse = responseStub();
  await authenticate(requestWithToken(otherHospitalToken), otherHospitalResponse, () => assert.fail("next should not run"));
  assert.equal(otherHospitalResponse.statusCode, 401);

  employee.isActive = false;
  const inactiveResponse = responseStub();
  await authenticate(requestWithToken(validToken), inactiveResponse, () => assert.fail("next should not run"));
  assert.equal(inactiveResponse.statusCode, 401);
});

test("role authorization allows listed roles and rejects others", () => {
  const platformOnly = authorize("superAdmin", "platformAdmin");
  let nextCalled = false;
  platformOnly({ user: { role: "platformAdmin" } }, responseStub(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  const forbiddenResponse = responseStub();
  platformOnly({ user: { role: "doctor" } }, forbiddenResponse, () => assert.fail("next should not run"));
  assert.equal(forbiddenResponse.statusCode, 403);
});

test("login requests are limited to ten per IP during a 60-second window", () => {
  const ip = `rate-limit-test-${crypto.randomBytes(8).toString("hex")}`;
  let nextCalls = 0;
  const response = {
    statusCode: null,
    headers: {},
    body: null,
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  for (let attempt = 0; attempt < 10; attempt += 1) {
    loginRateLimit({ ip }, response, () => {
      nextCalls += 1;
    });
  }

  loginRateLimit({ ip }, response, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 10);
  assert.equal(response.statusCode, 429);
  assert.ok(Number(response.headers["Retry-After"]) >= 1);
  assert.ok(Number(response.headers["Retry-After"]) <= 60);
});

test("HTTP routes return JWTs and accept Bearer tokens without cookies", async (t) => {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    username: "Platform Admin",
    email: "admin@example.com",
    password: await hashPassword(password),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    name: "Doctor",
    email: "doctor@example.com",
    password: await hashPassword(password),
    role: "doctor",
    isActive: true,
    hospitalId,
  };

  stub(t, User, "findOne", () => queryResult(user));
  stub(t, User, "findById", () => queryResult(user));
  stub(t, Employee, "findOne", () => queryResult(employee));
  stub(t, Employee, "findById", () => queryResult(employee));
  stub(t, Hospital, "findOne", async () => hospital);

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const preflight = await fetch(`${baseUrl}/api/auth/platform/me`, {
    method: "OPTIONS",
    headers: {
      origin: "http://localhost:5173",
      "access-control-request-method": "GET",
      "access-control-request-headers": "authorization",
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "http://localhost:5173");
  assert.match(preflight.headers.get("access-control-allow-headers"), /authorization/i);

  const platformResponse = await fetch(`${baseUrl}/api/auth/platform/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: user.email, password }),
  });
  assert.equal(platformResponse.status, 200);
  assert.equal(platformResponse.headers.get("set-cookie"), null);
  const platformBody = await platformResponse.json();
  assert.equal(verifyToken(platformBody.data.token).accountType, "platform");
  assert.equal("password" in platformBody.data.account, false);

  const platformMe = await fetch(`${baseUrl}/api/auth/platform/me`, {
    headers: { authorization: `Bearer ${platformBody.data.token}` },
  });
  assert.equal(platformMe.status, 200);

  const employeeResponse = await fetch(`${baseUrl}/api/auth/employee/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      hospitalCode: hospital.hospitalCode,
      email: employee.email,
      password,
    }),
  });
  assert.equal(employeeResponse.status, 200);
  const employeeBody = await employeeResponse.json();
  assert.equal(verifyToken(employeeBody.data.token).accountType, "employee");
  assert.equal("password" in employeeBody.data.account, false);

  const employeeMe = await fetch(`${baseUrl}/api/auth/employee/me`, {
    headers: { authorization: `Bearer ${employeeBody.data.token}` },
  });
  assert.equal(employeeMe.status, 200);

  const wrongAccountRoute = await fetch(`${baseUrl}/api/auth/platform/me`, {
    headers: { authorization: `Bearer ${employeeBody.data.token}` },
  });
  assert.equal(wrongAccountRoute.status, 403);
});

test("JSON parser errors return matching safe client error messages", async (t) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth/platform/login`;

  const malformedResponse = await fetch(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{invalid",
  });
  assert.equal(malformedResponse.status, 400);
  assert.equal(
    (await malformedResponse.json()).message,
    "Invalid JSON request body"
  );

  const oversizedResponse = await fetch(baseUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "x".repeat(120_000),
  });
  assert.equal(oversizedResponse.status, 413);
  assert.equal(
    (await oversizedResponse.json()).message,
    "Request body is too large"
  );
});

test("platform hospital login uses the User email, not manager contact email", async (t) => {
  const officialEmail = "hospital@example.com";
  const managerEmail = "manager@example.com";
  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    email: officialEmail,
    password: await hashPassword(password),
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const linkedHospital = {
    ...hospital,
    userId: hospitalAccount._id,
    manager: { email: managerEmail },
  };

  stub(t, User, "findOne", (filter) => {
    if (filter.email === officialEmail) {
      return queryResult(hospitalAccount);
    }
    return queryResult(null);
  });
  stub(t, Hospital, "findOne", (filter) => {
    assert.deepEqual(filter, {
      userId: hospitalAccount._id,
      status: "approved",
    });
    return queryResult(linkedHospital);
  });

  const result = await loginPlatform({ email: officialEmail, password });
  assert.equal(result.account, hospitalAccount);
  assert.equal(result.hospital.manager.email, managerEmail);
  await assert.rejects(loginPlatform({ email: managerEmail, password }), {
    statusCode: 401,
    message: "Invalid credentials",
  });
});

test("platform current-account response does not expose manager details", () => {
  const response = responseStub();
  const privateHospital = {
    ...hospital,
    manager: {
      name: "Hospital Manager",
      email: "manager@example.com",
      phone: "555-0100",
      nationalId: "ID-12345",
      identityDocument: "private/identity.pdf",
      ownershipDocuments: ["private/ownership.pdf"],
    },
  };

  currentAccount({
    authenticatedAccount: {
      _id: new mongoose.Types.ObjectId(),
      username: "Hospital",
      email: "hospital@example.com",
      role: "hospitalAccount",
    },
    authenticatedHospital: privateHospital,
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal("manager" in response.body.data.hospital, false);
  assert.equal("nationalId" in response.body.data.hospital, false);
  assert.equal(JSON.stringify(response.body).includes("private/identity.pdf"), false);
});

test("hospital creation requires a hospital account and stores manager information without returning it", async (t) => {
  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
  };
  let savedHospital;
  const input = {
    name: "Example Hospital",
    userId: hospitalAccount._id.toString(),
    email: "contact@example.com",
    manager: {
      ...managerDetails(),
      identityDocument: "cld:v1:raw:pdf:hospelyra-private/hospitals/manager-id",
      ownershipDocuments: ["cld:v1:raw:pdf:hospelyra-private/hospitals/ownership"],
    },
  };
  const validation = createHospitalSchema.validate(input);
  assert.equal(validation.error, undefined);
  assert.equal(validation.value.manager.email, "manager.contact@example.com");
  assert.deepEqual(validation.value.manager.ownershipDocuments, [
    "cld:v1:raw:pdf:hospelyra-private/hospitals/ownership",
  ]);
  assert.ok(createHospitalSchema.validate({
    ...input,
    manager: { ...managerDetails(), nationalId: undefined },
  }).error);
  assert.ok(createHospitalSchema.validate({
    ...input,
    manager: {
      ...managerDetails(),
      identityDocument: "https://external.test/id.pdf",
    },
  }).error);

  stub(t, User, "findById", (id) => {
    assert.equal(String(id), hospitalAccount._id.toString());
    return queryResult(hospitalAccount);
  });
  stub(t, Hospital, "exists", async (filter) => {
    assert.equal(String(filter.userId), hospitalAccount._id.toString());
    return null;
  });
  stub(t, Hospital.prototype, "save", async function () {
    savedHospital = this;
    return this;
  });

  const response = responseStub();
  await createHospitalController({ validatedBody: validation.value }, response, (error) => {
    assert.fail(error);
  });

  assert.equal(response.statusCode, 201);
  assert.equal(savedHospital.userId.toString(), hospitalAccount._id.toString());
  assert.equal(savedHospital.status, "pending");
  assert.equal(savedHospital.manager.name, "Hospital Manager");
  assert.equal(savedHospital.manager.email, "manager.contact@example.com");
  assert.equal(savedHospital.manager.phone, "+1 555 123 4567");
  assert.equal(savedHospital.manager.nationalId, "ID-12345");
  assert.equal(
    savedHospital.manager.identityDocument,
    "cld:v1:raw:pdf:hospelyra-private/hospitals/manager-id"
  );
  assert.deepEqual(savedHospital.manager.ownershipDocuments, [
    "cld:v1:raw:pdf:hospelyra-private/hospitals/ownership",
  ]);
  await savedHospital.validate();
  assert.equal("manager" in response.body.data.hospital, false);
  assert.equal(JSON.stringify(response.body).includes("ID-12345"), false);
  assert.equal(Hospital.schema.path("status").defaultValue, "pending");
  assert.equal(Hospital.schema.path("userId").options.unique, true);
});

test("a non-hospital user cannot be linked to a Hospital", async (t) => {
  const platformUser = {
    _id: new mongoose.Types.ObjectId(),
    role: "platformAdmin",
  };

  stub(t, User, "findById", () => queryResult(platformUser));
  stub(t, Hospital, "exists", async () => {
    assert.fail("Hospital.exists should not run for a non-hospital account");
  });
  stub(t, Hospital.prototype, "save", async () => {
    assert.fail("Hospital must not be saved for a non-hospital account");
  });

  await assert.rejects(createHospital({
    name: "Example Hospital",
    userId: platformUser._id.toString(),
    manager: managerDetails(),
  }), {
    statusCode: 400,
    message: "A valid hospitalAccount user is required",
  });
});

test("a hospital account cannot be linked to more than one Hospital", async (t) => {
  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
  };

  stub(t, User, "findById", () => queryResult(hospitalAccount));
  stub(t, Hospital, "exists", async () => ({ _id: hospitalId }));
  stub(t, Hospital.prototype, "save", async () => {
    assert.fail("A second Hospital must not be saved for the same account");
  });

  await assert.rejects(createHospital({
    name: "Second Hospital",
    userId: hospitalAccount._id.toString(),
    manager: managerDetails(),
  }), {
    statusCode: 409,
    message: "This hospital account is already linked to a hospital",
  });
});

test("public hospital signup creates a pending account and rejects protected fields", async (t) => {
  let savedUser;
  let savedHospital;
  let userSaveCount = 0;

  stub(t, User.prototype, "save", async function () {
    userSaveCount += 1;
    this.password = await hashPassword(this.password);
    savedUser = this;
    return this;
  });
  stub(t, User, "exists", async () => null);
  stub(t, User, "findById", () => queryResult(savedUser));
  stub(t, User, "findOne", (filter) => {
    assert.equal(filter.email, "official@hospital.example.org");
    return queryResult(savedUser);
  });
  stub(t, Hospital, "exists", async () => null);
  stub(t, Hospital.prototype, "save", async function () {
    savedHospital = this;
    return this;
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const payload = hospitalSignupPayload();
  const signupResponse = await fetch(`${baseUrl}/api/hospitals/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  assert.equal(signupResponse.status, 201);
  const signupBody = await signupResponse.json();
  assert.equal(savedUser.role, "hospitalAccount");
  assert.equal(savedUser.email, "official@hospital.example.org");
  assert.equal(savedUser.isActive, false);
  assert.equal(savedUser.isVerified, false);
  assert.equal(savedHospital.status, "pending");
  assert.equal(savedHospital.userId.toString(), savedUser._id.toString());
  assert.match(savedHospital.hospitalCode, /^HSP-[A-F0-9]{12}$/);
  assert.equal(signupBody.data.account.email, savedUser.email);
  assert.equal(signupBody.data.account.role, "hospitalAccount");
  assert.equal("password" in signupBody.data.account, false);
  assert.equal("manager" in signupBody.data.hospital, false);
  assert.equal(JSON.stringify(signupBody).includes("ID-12345"), false);
  const documentToken = verifyToken(signupBody.data.documentUploadToken);
  assert.equal(documentToken.purpose, "hospitalApplicationDocuments");
  assert.equal(documentToken.hospitalId, savedHospital._id.toString());
  assert.ok(hospitalSignupSchema.validate({
    ...hospitalSignupPayload(),
    manager: { ...managerDetails(), identityDocument: "https://external.test/id.pdf" },
  }).error);

  const protectedPayload = hospitalSignupPayload();
  protectedPayload.hospital.status = "approved";
  protectedPayload.account.role = "platformAdmin";
  protectedPayload.hospital.hospitalCode = "HSP-A7F29C81D4B6";
  const protectedResponse = await fetch(`${baseUrl}/api/hospitals/signup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(protectedPayload),
  });
  assert.equal(protectedResponse.status, 400);
  assert.equal(userSaveCount, 1);

  await assert.rejects(loginPlatform({
    email: savedUser.email,
    password,
  }), { statusCode: 401 });

  const invalidInputs = [
    { ...hospitalSignupPayload(), account: { ...hospitalSignupPayload().account, username: undefined } },
    { ...hospitalSignupPayload(), account: { ...hospitalSignupPayload().account, email: "not-an-email" } },
    { ...hospitalSignupPayload(), account: { ...hospitalSignupPayload().account, password: "weak" } },
    {
      ...hospitalSignupPayload(),
      account: {
        ...hospitalSignupPayload().account,
        password: `$2b$04$${"A".repeat(53)}`,
      },
    },
    { ...hospitalSignupPayload(), hospital: { ...hospitalSignupPayload().hospital, city: "" } },
  ];
  for (const invalidInput of invalidInputs) {
    assert.ok(hospitalSignupSchema.validate(invalidInput).error);
  }
});

test("duplicate hospital account email is rejected", async (t) => {
  let existingAccount = { _id: new mongoose.Types.ObjectId() };
  stub(t, User, "exists", async (filter) => {
    assert.equal(filter.email, "official@hospital.example.org");
    return existingAccount;
  });
  stub(t, User.prototype, "save", async () => {
    const error = new Error("duplicate email");
    error.code = 11000;
    error.keyPattern = { email: 1 };
    throw error;
  });
  stub(t, Hospital, "exists", async () => {
    assert.fail("Hospital must not be checked when account creation fails");
  });

  await assert.rejects(signupHospital(hospitalSignupPayload()), {
    statusCode: 409,
    message: "An account with this official email already exists",
  });

  existingAccount = null;
  await assert.rejects(signupHospital(hospitalSignupPayload()), {
    statusCode: 409,
    message: "An account with this official email already exists",
  });
});

test("failed Hospital creation preserves the inactive signup User without unsafe cleanup", async (t) => {
  let savedUser;
  let hospitalDeleteCalls = 0;
  let userDeleteCalls = 0;
  stub(t, User.prototype, "save", async function () {
    savedUser = this;
    return this;
  });
  stub(t, User, "exists", async () => null);
  stub(t, User, "findById", () => queryResult(savedUser));
  stub(t, User, "deleteOne", async (filter) => {
    userDeleteCalls += 1;
    assert.fail(`User deletion must not be attempted for ${filter._id}`);
  });
  stub(t, Hospital, "deleteMany", async (filter) => {
    assert.equal(String(filter.userId), savedUser._id.toString());
    hospitalDeleteCalls += 1;
    assert.fail("Hospital deletion must not be attempted during signup rollback");
  });
  stub(t, Hospital, "exists", async () => null);
  stub(t, Hospital.prototype, "save", async () => {
    throw new Error("simulated Hospital save failure");
  });

  await assert.rejects(signupHospital(hospitalSignupPayload()), (error) => {
    assert.equal(error.statusCode, 500);
    assert.match(error.message, /inactive signup account was retained/);
    assert.equal(error.cause.message, "simulated Hospital save failure");
    return true;
  });
  assert.ok(savedUser);
  assert.equal(savedUser.role, "hospitalAccount");
  assert.equal(savedUser.isActive, false);
  assert.equal(savedUser.isVerified, false);
  assert.equal(hospitalDeleteCalls, 0);
  assert.equal(userDeleteCalls, 0);
});

test("signup failure preserves a Hospital already linked to its new User", async (t) => {
  let savedUser;
  const existingHospital = {
    _id: new mongoose.Types.ObjectId(),
    status: "pending",
    userId: null,
  };
  stub(t, User.prototype, "save", async function () {
    savedUser = this;
    return this;
  });
  stub(t, User, "exists", async () => null);
  stub(t, User, "findById", () => queryResult(savedUser));
  stub(t, User, "deleteOne", async () => {
    assert.fail("The User linked to an existing Hospital must not be deleted");
  });
  stub(t, Hospital, "deleteMany", async () => {
    assert.fail("An existing Hospital must not be deleted");
  });
  stub(t, Hospital, "exists", async (filter) => {
    existingHospital.userId = filter.userId;
    return existingHospital;
  });

  await assert.rejects(signupHospital(hospitalSignupPayload()), (error) => {
    assert.equal(error.statusCode, 409);
    assert.match(error.message, /already linked to a hospital/);
    assert.match(error.message, /inactive signup account was retained/);
    return true;
  });
  assert.equal(existingHospital.status, "pending");
  assert.equal(existingHospital.userId.toString(), savedUser._id.toString());
  assert.equal(savedUser.isActive, false);
  assert.equal(savedUser.isVerified, false);
});

test("signup preserves partial records if rollback operations would fail", async (t) => {
  let savedUser;
  let partiallyCreatedHospital;
  let hospitalDeleteCalls = 0;
  let userDeleteCalls = 0;
  stub(t, User.prototype, "save", async function () {
    savedUser = this;
    return this;
  });
  stub(t, User, "exists", async () => null);
  stub(t, User, "findById", () => queryResult(savedUser));
  stub(t, User, "deleteOne", async () => {
    userDeleteCalls += 1;
    throw new Error("simulated User cleanup failure");
  });
  stub(t, Hospital, "deleteMany", async () => {
    hospitalDeleteCalls += 1;
    throw new Error("simulated Hospital cleanup failure");
  });
  stub(t, Hospital, "exists", async () => null);
  stub(t, Hospital.prototype, "save", async function () {
    partiallyCreatedHospital = {
      _id: this._id,
      userId: this.userId,
      status: this.status,
    };
    throw new Error("simulated ambiguous Hospital save failure");
  });

  await assert.rejects(signupHospital(hospitalSignupPayload()), (error) => {
    assert.equal(error.statusCode, 500);
    assert.match(error.message, /inactive signup account was retained/);
    assert.equal(error.cause.message, "simulated ambiguous Hospital save failure");
    return true;
  });
  assert.ok(savedUser);
  assert.equal(savedUser.isActive, false);
  assert.equal(savedUser.isVerified, false);
  assert.ok(partiallyCreatedHospital);
  assert.equal(partiallyCreatedHospital.userId.toString(), savedUser._id.toString());
  assert.equal(hospitalDeleteCalls, 0);
  assert.equal(userDeleteCalls, 0);
});

test("admin hospital review routes enforce permissions and complete pending transitions", async (t) => {
  const admin = {
    _id: new mongoose.Types.ObjectId(),
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const nonAdmin = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
    email: "other-hospital@example.com",
  };
  const accountToApprove = {
    _id: new mongoose.Types.ObjectId(),
    username: "Approve Hospital",
    email: "approve@example.com",
    password: await hashPassword(password),
    role: "hospitalAccount",
    isActive: false,
    isVerified: false,
  };
  const accountToReject = {
    _id: new mongoose.Types.ObjectId(),
    username: "Reject Hospital",
    email: "reject@example.com",
    password: await hashPassword(password),
    role: "hospitalAccount",
    isActive: false,
    isVerified: false,
  };
  const approvedAccessHospital = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: nonAdmin._id,
    status: "approved",
  };
  const approvalCandidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: accountToApprove._id,
    name: "Approve Hospital",
    status: "pending",
    manager: {
      ...managerDetails(),
      email: "manager-approve@example.com",
      nationalId: "APPROVAL-ID",
      identityDocument: "cld:v1:raw:pdf:hospelyra-private/hospitals/approval-id",
      ownershipDocuments: ["cld:v1:raw:pdf:hospelyra-private/hospitals/approval-owner"],
    },
  };
  const rejectionCandidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: accountToReject._id,
    name: "Reject Hospital",
    status: "pending",
    manager: {
      ...managerDetails(),
      email: "manager-reject@example.com",
      nationalId: "REJECTION-ID",
      identityDocument: "private/reject-id.pdf",
      ownershipDocuments: ["private/reject-owner.pdf"],
    },
  };
  const hospitals = new Map([
    [approvalCandidate._id.toString(), approvalCandidate],
    [rejectionCandidate._id.toString(), rejectionCandidate],
  ]);
  const users = new Map([
    [admin._id.toString(), admin],
    [nonAdmin._id.toString(), nonAdmin],
    [accountToApprove._id.toString(), accountToApprove],
    [accountToReject._id.toString(), accountToReject],
  ]);

  stub(t, User, "findById", (id) => queryResult(users.get(String(id)) || null));
  stub(t, User, "findOne", (filter) => queryResult(
    Array.from(users.values()).find((user) => user.email === filter.email) || null
  ));
  stub(t, User, "findOneAndUpdate", async (filter, update) => {
    const user = users.get(String(filter._id));
    if (!user || user.role !== filter.role) {
      return null;
    }
    Object.assign(user, update.$set);
    return user;
  });
  stub(t, User, "updateOne", async (filter, update) => {
    const user = users.get(String(filter._id));
    if (!user || user.role !== filter.role) {
      return { matchedCount: 0 };
    }
    Object.assign(user, update.$set);
    return { matchedCount: 1 };
  });
  stub(t, Hospital, "find", (filter) => {
    assert.deepEqual(filter, { status: "pending" });
    return queryChainResult([
      {
        ...approvalCandidate,
        userId: { email: accountToApprove.email },
      },
      {
        ...rejectionCandidate,
        userId: { email: accountToReject.email },
      },
    ].filter((item) => item.status === "pending"));
  });
  stub(t, Hospital, "findOne", (filter) => {
    if (String(filter.userId) === nonAdmin._id.toString()) {
      return queryResult(approvedAccessHospital);
    }
    const linkedHospital = Array.from(hospitals.values()).find((item) => (
      String(item.userId) === String(filter.userId)
      && item.status === filter.status
    ));
    return queryResult(linkedHospital || null);
  });
  stub(t, Hospital, "findById", (id) => queryResult(hospitals.get(String(id)) || null));
  stub(t, Hospital, "findOneAndUpdate", async (filter, update) => {
    const candidate = hospitals.get(String(filter._id));
    if (
      !candidate
      || candidate.status !== filter.status
      || (filter.userId && String(candidate.userId) !== String(filter.userId))
    ) {
      return null;
    }
    candidate.status = update.$set.status;
    return candidate;
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const adminToken = signToken({
    _id: admin._id.toString(),
    role: admin.role,
    accountType: "platform",
  });
  const nonAdminToken = signToken({
    _id: nonAdmin._id.toString(),
    role: nonAdmin.role,
    accountType: "platform",
    hospitalId: approvedAccessHospital._id.toString(),
  });

  await assert.rejects(loginPlatform({
    email: accountToApprove.email,
    password,
  }), { statusCode: 401 });

  const pendingResponse = await fetch(`${baseUrl}/api/hospitals/pending`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(pendingResponse.status, 200);
  const pendingBody = await pendingResponse.json();
  assert.equal(pendingBody.data.hospitals.length, 2);
  assert.equal(pendingBody.data.hospitals[0].accountEmail, accountToApprove.email);
  assert.equal(pendingBody.data.hospitals[0].manager.nationalId, "APPROVAL-ID");
  assert.equal(
    pendingBody.data.hospitals[0].manager.identityDocument,
    "cld:v1:raw:pdf:hospelyra-private/hospitals/approval-id"
  );
  assert.equal("password" in pendingBody.data.hospitals[0], false);

  const deniedList = await fetch(`${baseUrl}/api/hospitals/pending`, {
    headers: { authorization: `Bearer ${nonAdminToken}` },
  });
  assert.equal(deniedList.status, 403);
  const deniedApprove = await fetch(
    `${baseUrl}/api/hospitals/${approvalCandidate._id}/approve`,
    { method: "PATCH", headers: { authorization: `Bearer ${nonAdminToken}` } }
  );
  assert.equal(deniedApprove.status, 403);
  const deniedReject = await fetch(
    `${baseUrl}/api/hospitals/${rejectionCandidate._id}/reject`,
    { method: "PATCH", headers: { authorization: `Bearer ${nonAdminToken}` } }
  );
  assert.equal(deniedReject.status, 403);

  const approvalResponse = await fetch(
    `${baseUrl}/api/hospitals/${approvalCandidate._id}/approve`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(approvalResponse.status, 200);
  const approvalBody = await approvalResponse.json();
  assert.equal(approvalBody.data.hospital.status, "approved");
  assert.equal("manager" in approvalBody.data.hospital, false);
  assert.equal(accountToApprove.isActive, true);
  assert.equal(accountToApprove.isVerified, true);
  const approvedLogin = await loginPlatform({
    email: accountToApprove.email,
    password,
  });
  assert.equal(verifyToken(approvedLogin.token).role, "hospitalAccount");

  const rejectionResponse = await fetch(
    `${baseUrl}/api/hospitals/${rejectionCandidate._id}/reject`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(rejectionResponse.status, 200);
  const rejectionBody = await rejectionResponse.json();
  assert.equal(rejectionBody.data.hospital.status, "rejected");
  assert.equal("manager" in rejectionBody.data.hospital, false);
  assert.equal(accountToReject.isActive, false);
  assert.equal(accountToReject.isVerified, false);
  await assert.rejects(loginPlatform({
    email: accountToReject.email,
    password,
  }), { statusCode: 401 });

  const unknownIdResponse = await fetch(
    `${baseUrl}/api/hospitals/${new mongoose.Types.ObjectId()}/approve`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(unknownIdResponse.status, 404);
  const invalidIdResponse = await fetch(
    `${baseUrl}/api/hospitals/not-an-id/approve`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(invalidIdResponse.status, 400);

  const alreadyApproved = await fetch(
    `${baseUrl}/api/hospitals/${approvalCandidate._id}/reject`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(alreadyApproved.status, 409);
  const alreadyRejected = await fetch(
    `${baseUrl}/api/hospitals/${rejectionCandidate._id}/approve`,
    { method: "PATCH", headers: { authorization: `Bearer ${adminToken}` } }
  );
  assert.equal(alreadyRejected.status, 409);
});

test("approval restores pending status if the linked account cannot be activated", async (t) => {
  const candidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    status: "pending",
    manager: { identityDocument: "cld:v1:raw:pdf:hospelyra-private/hospitals/restore-id" },
  };
  const linkedUser = {
    _id: candidate.userId,
    role: "hospitalAccount",
  };

  stub(t, Hospital, "findById", () => queryResult(candidate));
  stub(t, User, "findById", () => queryResult(linkedUser));
  stub(t, Hospital, "findOneAndUpdate", async (filter, update) => {
    if (candidate.status !== filter.status) {
      return null;
    }
    candidate.status = update.$set.status;
    return candidate;
  });
  stub(t, User, "findOneAndUpdate", async () => {
    throw new Error("simulated account update failure");
  });

  await assert.rejects(approveHospital(candidate._id.toString()), {
    message: "simulated account update failure",
  });
  assert.equal(candidate.status, "pending");
});

test("approval refuses missing or non-hospital account links", async (t) => {
  const candidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    status: "pending",
    manager: { identityDocument: "cld:v1:raw:pdf:hospelyra-private/hospitals/approval-id" },
  };
  let linkedUser = null;

  stub(t, Hospital, "findById", () => queryResult(candidate));
  stub(t, User, "findById", () => queryResult(linkedUser));
  stub(t, Hospital, "findOneAndUpdate", async () => {
    assert.fail("Hospital must not be approved without a valid hospital account");
  });

  await assert.rejects(approveHospital(candidate._id.toString()), { statusCode: 409 });
  linkedUser = { _id: candidate.userId, role: "platformAdmin" };
  await assert.rejects(approveHospital(candidate._id.toString()), { statusCode: 409 });
  assert.equal(candidate.status, "pending");
});

test("approval requires a privately uploaded manager identity document", async (t) => {
  const candidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    status: "pending",
    manager: { identityDocument: "https://external.example/manager-id.pdf" },
  };
  stub(t, Hospital, "findById", () => queryResult(candidate));
  stub(t, User, "findById", () => {
    assert.fail("Approval must reject the external reference before loading the account");
  });

  await assert.rejects(approveHospital(candidate._id.toString()), {
    statusCode: 409,
    message: "A private manager identity document is required before approval",
  });
  assert.equal(candidate.status, "pending");
});

test("rejection remains safe when its linked User is missing", async (t) => {
  const candidate = {
    ...hospital,
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    status: "pending",
  };

  stub(t, Hospital, "findById", () => queryResult(candidate));
  stub(t, Hospital, "findOneAndUpdate", async (filter, update) => {
    assert.equal(filter.status, "pending");
    candidate.status = update.$set.status;
    return candidate;
  });
  stub(t, User, "updateOne", async () => ({ matchedCount: 0 }));

  const rejected = await rejectHospital(candidate._id.toString());
  assert.equal(rejected.status, "rejected");
});

test("Hospital Code generation retries collisions and rejects client-supplied codes", async (t) => {
  assert.match(generateHospitalCode(), /^HSP-[A-F0-9]{12}$/);
  assert.ok(createHospitalSchema.validate({
    name: "Hospital",
    userId: new mongoose.Types.ObjectId().toString(),
    hospitalCode: "HSP-A7F29C81D4B6",
  }).error);
  assert.equal(Hospital.schema.path("hospitalCode").options.immutable, true);
  assert.ok(Hospital.schema.indexes().some(([keys, options]) => keys.hospitalCode === 1 && options.unique));

  const hospitalAccount = {
    _id: new mongoose.Types.ObjectId(),
    role: "hospitalAccount",
  };
  let saveAttempts = 0;
  stub(t, User, "findById", () => queryResult(hospitalAccount));
  stub(t, Hospital, "exists", async () => null);
  stub(t, Hospital.prototype, "save", async function () {
    saveAttempts += 1;
    if (saveAttempts === 1) {
      const error = new Error("duplicate code");
      error.code = 11000;
      error.keyPattern = { hospitalCode: 1 };
      throw error;
    }
    return this;
  });

  const created = await createHospital({
    name: "Hospital",
    userId: hospitalAccount._id,
    manager: managerDetails(),
  });
  assert.equal(saveAttempts, 2);
  assert.match(created.hospitalCode, /^HSP-[A-F0-9]{12}$/);
});

test("hospital employee management is authenticated, tenant-scoped, and returns safe responses", async (t) => {
  const accountId = new mongoose.Types.ObjectId();
  const platformAdminId = new mongoose.Types.ObjectId();
  const pendingAccountId = new mongoose.Types.ObjectId();
  const foreignEmployeeId = new mongoose.Types.ObjectId();
  const linkedHospital = {
    ...hospital,
    userId: accountId,
    status: "approved",
  };
  const hospitalAccount = {
    _id: accountId,
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const platformAdmin = {
    _id: platformAdminId,
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const pendingAccount = {
    _id: pendingAccountId,
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const users = new Map([
    [accountId.toString(), hospitalAccount],
    [platformAdminId.toString(), platformAdmin],
    [pendingAccountId.toString(), pendingAccount],
  ]);
  let createdEmployee;
  const duplicateKeyError = () => {
    const error = new Error("duplicate employee email");
    error.code = 11000;
    error.keyPattern = { email: 1, hospitalId: 1 };
    return error;
  };
  const employeePayload = (overrides = {}) => ({
    name: "Example Doctor",
    email: "DOCTOR@Hospital.example.org",
    password,
    phone: "+1 555 100 2000",
    role: "doctor",
    ...overrides,
  });

  stub(t, User, "findById", (id) => queryResult(users.get(String(id)) || null));
  stub(t, Hospital, "findOne", async (filter) => {
    if (filter.userId) {
      return String(filter.userId) === accountId.toString()
        && filter.status === "approved"
        ? linkedHospital
        : null;
    }
    if (filter.hospitalCode) {
      return filter.hospitalCode === linkedHospital.hospitalCode
        && filter.status === "approved"
        ? linkedHospital
        : null;
    }
    if (filter._id) {
      return String(filter._id) === linkedHospital._id.toString()
        && filter.status === "approved"
        ? linkedHospital
        : null;
    }
    return null;
  });
  stub(t, Subscription, "findOne", () => {
    const subscription = {
      _id: new mongoose.Types.ObjectId(),
      status: "active",
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000),
      planId: {
        isActive: true,
        features: ["employeeManagement"],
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
  stub(t, Employee.prototype, "save", async function () {
    if (this.email === "duplicate@hospital.example.org") {
      throw duplicateKeyError();
    }
    this.password = await hashPassword(this.password);
    createdEmployee = this;
    return this;
  });
  stub(t, Employee, "find", (filter) => {
    assert.deepEqual(filter, { hospitalId: linkedHospital._id });
    return queryChainResult(createdEmployee ? [createdEmployee] : []);
  });
  stub(t, Employee, "findOne", (filter) => {
    assert.equal(String(filter.hospitalId), linkedHospital._id.toString());
    if (filter.email) {
      return queryResult(
        createdEmployee
        && filter.email === createdEmployee.email
        ? createdEmployee
        : null
      );
    }
    return queryResult(
      createdEmployee && String(filter._id) === createdEmployee._id.toString()
        ? createdEmployee
        : null
    );
  });
  stub(t, Employee, "findById", (id) => queryResult(
    createdEmployee && String(id) === createdEmployee._id.toString()
      ? createdEmployee
      : null
  ));
  stub(t, Employee, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.hospitalId), linkedHospital._id.toString());
    if (!createdEmployee || String(filter._id) !== createdEmployee._id.toString()) {
      return null;
    }
    if (update.$set.email === "duplicate@hospital.example.org") {
      throw duplicateKeyError();
    }
    Object.assign(createdEmployee, update.$set);
    return createdEmployee;
  });

  assert.ok(createEmployeeSchema.validate({}).error);
  assert.ok(updateEmployeeSchema.validate({}).error);
  assert.ok(employeeIdSchema.validate("not-an-id").error);
  assert.ok(employeeStatusSchema.validate({ isActive: "false" }).error);

  const hospitalToken = signToken({
    _id: accountId.toString(),
    role: "hospitalAccount",
    accountType: "platform",
  });
  const platformAdminToken = signToken({
    _id: platformAdminId.toString(),
    role: "platformAdmin",
    accountType: "platform",
  });
  const pendingHospitalToken = signToken({
    _id: pendingAccountId.toString(),
    role: "hospitalAccount",
    accountType: "platform",
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method, body, token = hospitalToken) => fetch(
    `${baseUrl}/api/employees${path}`,
    {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }
  );

  const missingAuth = await send("/", "GET", undefined, null);
  assert.equal(missingAuth.status, 401);
  const adminDenied = await send("/", "GET", undefined, platformAdminToken);
  assert.equal(adminDenied.status, 403);
  const pendingDenied = await send("/", "GET", undefined, pendingHospitalToken);
  assert.equal(pendingDenied.status, 401);

  const createResponse = await send("/", "POST", employeePayload());
  assert.equal(createResponse.status, 201);
  const createdBody = await createResponse.json();
  assert.equal(createdEmployee.email, "doctor@hospital.example.org");
  assert.equal(String(createdEmployee.hospitalId), linkedHospital._id.toString());
  assert.equal(createdEmployee.role, "doctor");
  assert.equal(createdEmployee.isActive, true);
  assert.equal(await comparePassword(password, createdEmployee.password), true);
  assert.equal("password" in createdBody.data.employee, false);
  assert.equal(createdBody.data.employee.email, createdEmployee.email);

  const injectedHospital = await send("/", "POST", employeePayload({
    hospitalId: new mongoose.Types.ObjectId().toString(),
  }));
  assert.equal(injectedHospital.status, 400);
  const protectedRole = await send("/", "POST", employeePayload({ role: "superAdmin" }));
  assert.equal(protectedRole.status, 400);
  const missingFields = await send("/", "POST", {});
  assert.equal(missingFields.status, 400);
  const invalidPassword = await send("/", "POST", employeePayload({ password: "weak" }));
  assert.equal(invalidPassword.status, 400);
  assert.equal(JSON.stringify(await invalidPassword.json()).includes("weak"), false);
  const prehashedWeakPassword = await hashPassword("weak");
  const prehashedPasswordResponse = await send("/", "POST", employeePayload({
    password: prehashedWeakPassword,
  }));
  assert.equal(prehashedPasswordResponse.status, 400);
  const duplicateCreate = await send("/", "POST", employeePayload({
    email: "duplicate@hospital.example.org",
  }));
  assert.equal(duplicateCreate.status, 409);

  const employeeToken = signToken({
    _id: createdEmployee._id.toString(),
    role: "doctor",
    hospitalId: linkedHospital._id.toString(),
    accountType: "employee",
  });
  const employeeCreateDenied = await send("/", "POST", employeePayload({
    email: "another@hospital.example.org",
  }), employeeToken);
  assert.equal(employeeCreateDenied.status, 403);

  const listResponse = await send("/", "GET");
  assert.equal(listResponse.status, 200);
  const listBody = await listResponse.json();
  assert.equal(listBody.data.employees.length, 1);
  assert.equal(listBody.data.employees[0].email, createdEmployee.email);
  assert.equal("password" in listBody.data.employees[0], false);

  const detailResponse = await send(`/${createdEmployee._id}`, "GET");
  assert.equal(detailResponse.status, 200);
  assert.equal("password" in (await detailResponse.json()).data.employee, false);
  const crossHospitalDetail = await send(`/${foreignEmployeeId}`, "GET");
  assert.equal(crossHospitalDetail.status, 404);
  const invalidId = await send("/not-an-id", "GET");
  assert.equal(invalidId.status, 400);

  const updateResponse = await send(`/${createdEmployee._id}`, "PATCH", {
    name: "Updated Doctor",
    role: "supervisor",
    phone: "+1 555 200 3000",
  });
  assert.equal(updateResponse.status, 200);
  assert.equal(createdEmployee.name, "Updated Doctor");
  assert.equal(createdEmployee.role, "supervisor");
  assert.equal(createdEmployee.phone, "+1 555 200 3000");

  const emptyUpdate = await send(`/${createdEmployee._id}`, "PATCH", {});
  assert.equal(emptyUpdate.status, 400);
  const protectedUpdate = await send(`/${createdEmployee._id}`, "PATCH", {
    password: "ChangedPass123!",
  });
  assert.equal(protectedUpdate.status, 400);
  const hospitalUpdate = await send(`/${createdEmployee._id}`, "PATCH", {
    hospitalId: new mongoose.Types.ObjectId().toString(),
  });
  assert.equal(hospitalUpdate.status, 400);
  const crossHospitalUpdate = await send(`/${foreignEmployeeId}`, "PATCH", {
    name: "Intruder",
  });
  assert.equal(crossHospitalUpdate.status, 404);
  const duplicateUpdate = await send(`/${createdEmployee._id}`, "PATCH", {
    email: "duplicate@hospital.example.org",
  });
  assert.equal(duplicateUpdate.status, 409);

  const deactivated = await send(`/${createdEmployee._id}/status`, "PATCH", {
    isActive: false,
  });
  assert.equal(deactivated.status, 200);
  assert.equal(createdEmployee.isActive, false);
  const stringStatus = await send(`/${createdEmployee._id}/status`, "PATCH", {
    isActive: "true",
  });
  assert.equal(stringStatus.status, 400);
  const crossHospitalStatus = await send(`/${foreignEmployeeId}/status`, "PATCH", {
    isActive: false,
  });
  assert.equal(crossHospitalStatus.status, 404);

  const loginPayload = {
    hospitalCode: linkedHospital.hospitalCode,
    email: createdEmployee.email,
    password,
  };
  await assert.rejects(loginEmployee(loginPayload), { statusCode: 401 });

  const reactivated = await send(`/${createdEmployee._id}/status`, "PATCH", {
    isActive: true,
  });
  assert.equal(reactivated.status, 200);
  assert.equal(createdEmployee.isActive, true);
  assert.equal((await loginEmployee(loginPayload)).account, createdEmployee);

  const updatedEmployeeToken = signToken({
    _id: createdEmployee._id.toString(),
    role: createdEmployee.role,
    hospitalId: linkedHospital._id.toString(),
    accountType: "employee",
  });
  const selfStatusChange = await send(`/${createdEmployee._id}/status`, "PATCH", {
    isActive: false,
  }, updatedEmployeeToken);
  assert.equal(selfStatusChange.status, 403);
});

test("Employee compound unique index scopes email uniqueness to a hospital", async (t) => {
  const compoundIndex = Employee.schema.indexes().find(([keys, options]) => (
    keys.email === 1
    && keys.hospitalId === 1
    && options.unique === true
  ));
  assert.ok(compoundIndex);
  assert.deepEqual(compoundIndex[0], { email: 1, hospitalId: 1 });

  const savedRecords = [];
  stub(t, Employee.prototype, "save", async function () {
    const duplicate = savedRecords.some((record) => (
      record.email === this.email
      && record.hospitalId.toString() === this.hospitalId.toString()
    ));
    if (duplicate) {
      const error = new Error("duplicate employee email in hospital");
      error.code = 11000;
      error.keyPattern = { email: 1, hospitalId: 1 };
      throw error;
    }

    savedRecords.push({
      email: this.email,
      hospitalId: this.hospitalId,
    });
    return this;
  });

  const firstHospitalId = new mongoose.Types.ObjectId();
  const secondHospitalId = new mongoose.Types.ObjectId();
  const employeeData = {
    name: "Shared Email Employee",
    email: "shared@example.org",
    password,
    role: "doctor",
  };

  await createEmployee(firstHospitalId, employeeData);
  await createEmployee(secondHospitalId, employeeData);
  await assert.rejects(
    createEmployee(firstHospitalId, employeeData),
    { statusCode: 409 }
  );
  assert.equal(savedRecords.length, 2);
  assert.notEqual(
    savedRecords[0].hospitalId.toString(),
    savedRecords[1].hospitalId.toString()
  );
});

test("updateEmployee rejects protected, unknown, and empty updates before database access", async (t) => {
  const employeeId = new mongoose.Types.ObjectId();
  const authenticatedHospitalId = new mongoose.Types.ObjectId();
  let updateCalls = 0;

  stub(t, Employee, "findOneAndUpdate", async () => {
    updateCalls += 1;
    return { _id: employeeId };
  });

  const invalidUpdates = [
    { hospitalId: new mongoose.Types.ObjectId() },
    { password: "PlaintextPassword123!" },
    { isActive: false },
    { resetPasswordToken: "unexpected" },
    {},
  ];

  for (const updates of invalidUpdates) {
    await assert.rejects(
      updateEmployee(employeeId, authenticatedHospitalId, updates),
      { statusCode: 400 }
    );
  }
  assert.equal(updateCalls, 0);
});

test("updateEmployee preserves valid updates and tenant scoping", async (t) => {
  const employeeId = new mongoose.Types.ObjectId();
  const authenticatedHospitalId = new mongoose.Types.ObjectId();
  let capturedQuery;
  let capturedUpdate;
  let capturedOptions;
  const updatedEmployee = { _id: employeeId, hospitalId: authenticatedHospitalId };

  stub(t, Employee, "findOneAndUpdate", async (query, update, options) => {
    capturedQuery = query;
    capturedUpdate = update;
    capturedOptions = options;
    return updatedEmployee;
  });

  const result = await updateEmployee(employeeId, authenticatedHospitalId, {
    name: "Updated Employee",
    email: "  Updated@Hospital.example.org ",
    phone: "+1 555 200 3000",
    role: "supervisor",
  });

  assert.equal(result, updatedEmployee);
  assert.deepEqual(capturedQuery, {
    _id: employeeId,
    hospitalId: authenticatedHospitalId,
  });
  assert.deepEqual(capturedUpdate.$set, {
    name: "Updated Employee",
    email: "updated@hospital.example.org",
    phone: "+1 555 200 3000",
    role: "supervisor",
  });
  assert.deepEqual(capturedOptions, { new: true, runValidators: true });
});

test("Patient management routes enforce employee access and hospital-scoped operations", async (t) => {
  const linkedHospitalId = new mongoose.Types.ObjectId();
  const hospitalAccountId = new mongoose.Types.ObjectId();
  const platformAdminId = new mongoose.Types.ObjectId();
  const employeeId = new mongoose.Types.ObjectId();
  const pendingEmployeeId = new mongoose.Types.ObjectId();
  const pendingHospitalId = new mongoose.Types.ObjectId();
  const linkedHospital = {
    ...hospital,
    _id: linkedHospitalId,
    userId: hospitalAccountId,
    status: "approved",
  };
  const pendingHospital = {
    ...hospital,
    _id: pendingHospitalId,
    status: "pending",
  };
  const employee = {
    _id: employeeId,
    role: "receptionist",
    isActive: true,
    hospitalId: linkedHospitalId,
  };
  const supervisorId = new mongoose.Types.ObjectId();
  const supervisor = {
    _id: supervisorId,
    role: "supervisor",
    isActive: true,
    hospitalId: linkedHospitalId,
  };
  const pendingEmployee = {
    _id: pendingEmployeeId,
    role: "doctor",
    isActive: true,
    hospitalId: pendingHospitalId,
  };
  const hospitalAccount = {
    _id: hospitalAccountId,
    role: "hospitalAccount",
    isActive: true,
    isVerified: true,
  };
  const platformAdmin = {
    _id: platformAdminId,
    role: "platformAdmin",
    isActive: true,
    isVerified: true,
  };
  const ownPatient = (id, name, phone, gender) => ({
    _id: id,
    hospitalId: linkedHospitalId,
    name,
    email: `${name.toLowerCase().replace(/\s/g, ".")}@example.org`,
    phone,
    dateOfBirth: new Date("1990-01-02T00:00:00.000Z"),
    gender,
    guardianName: "Guardian",
    guardianPhone: "555-0100",
    guardianIdImage: `private/${name.replace(/\s/g, "-")}.pdf`,
    guardianRelationship: "Parent",
    address: "1 Main Street",
    avatar: "avatar.png",
  });
  const alice = ownPatient(new mongoose.Types.ObjectId(), "Alice Smith", "555-1111", "female");
  const bob = ownPatient(new mongoose.Types.ObjectId(), "Bob Jones", "555-2222", "male");
  const crossHospitalPatient = {
    ...ownPatient(new mongoose.Types.ObjectId(), "Cross Alice", "555-3333", "female"),
    hospitalId: new mongoose.Types.ObjectId(),
  };
  const patients = [alice, bob, crossHospitalPatient];
  const patientFindFilters = [];
  const userById = new Map([
    [hospitalAccountId.toString(), hospitalAccount],
    [platformAdminId.toString(), platformAdmin],
  ]);
  const employeeById = new Map([
    [employeeId.toString(), employee],
    [supervisorId.toString(), supervisor],
    [pendingEmployeeId.toString(), pendingEmployee],
  ]);
  const duplicatePatientError = () => {
    const error = new Error("duplicate patient email");
    error.code = 11000;
    error.keyPattern = { hospitalId: 1, email: 1 };
    throw error;
  };

  stub(t, User, "findById", (id) => queryResult(userById.get(String(id)) || null));
  stub(t, Employee, "findById", (id) => queryResult(employeeById.get(String(id)) || null));
  stub(t, Hospital, "findOne", async (filter) => {
    if (filter.userId) {
      return String(filter.userId) === hospitalAccountId.toString()
        && filter.status === "approved"
        ? linkedHospital
        : null;
    }
    if (filter._id) {
      const found = String(filter._id) === linkedHospitalId.toString()
        ? linkedHospital
        : String(filter._id) === pendingHospitalId.toString()
          ? pendingHospital
          : null;
      return found?.status === filter.status ? found : null;
    }
    return null;
  });
  stub(t, Subscription, "findOne", () => {
    const subscription = {
      _id: new mongoose.Types.ObjectId(),
      status: "active",
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 86_400_000),
      planId: {
        isActive: true,
        features: ["patientManagement"],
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
  stub(t, Patient.prototype, "save", async function () {
    if (this.email === "duplicate@example.org") {
      duplicatePatientError();
    }
    patients.push(this);
    return this;
  });
  stub(t, Patient, "find", (filter) => {
    patientFindFilters.push(filter);
    assert.equal(String(filter.hospitalId), linkedHospitalId.toString());
    const searchMatches = (patient) => {
      if (!filter.$or) {
        return true;
      }
      return filter.$or.some((condition) => {
        const [field, expression] = Object.entries(condition)[0];
        return new RegExp(expression.$regex, expression.$options).test(patient[field]);
      });
    };
    const results = patients.filter((patient) => (
      String(patient.hospitalId) === linkedHospitalId.toString()
      && (!filter.gender || patient.gender === filter.gender)
      && searchMatches(patient)
    ));
    return queryChainResult(results);
  });
  stub(t, Patient, "findOne", (filter) => {
    assert.equal(String(filter.hospitalId), linkedHospitalId.toString());
    const patient = patients.find((candidate) => (
      String(candidate._id) === String(filter._id)
      && String(candidate.hospitalId) === linkedHospitalId.toString()
    ));
    return queryResult(patient || null);
  });
  stub(t, Patient, "findOneAndUpdate", async (filter, update) => {
    assert.equal(String(filter.hospitalId), linkedHospitalId.toString());
    const patient = patients.find((candidate) => (
      String(candidate._id) === String(filter._id)
      && String(candidate.hospitalId) === linkedHospitalId.toString()
    ));
    if (!patient) {
      return null;
    }
    if (update.$set.email === "duplicate@example.org") {
      duplicatePatientError();
    }
    Object.assign(patient, update.$set);
    if (update.$unset?.email) {
      delete patient.email;
    }
    return patient;
  });

  assert.ok(createPatientSchema.validate({}).error);
  assert.ok(updatePatientSchema.validate({}).error);
  assert.ok(patientIdSchema.validate("not-an-id").error);
  assert.ok(patientListQuerySchema.validate({ hospitalId: linkedHospitalId }).error);
  assert.ok(createPatientSchema.validate({
    name: "Patient",
    phone: "555-0000",
    guardianName: "Guardian",
    guardianPhone: "555-0001",
    guardianIdImage: "private/id.pdf",
    guardianRelationship: "Parent",
    hospitalId: linkedHospitalId,
  }).error);

  const employeeToken = signToken({
    _id: employeeId.toString(),
    role: "receptionist",
    hospitalId: linkedHospitalId.toString(),
    accountType: "employee",
  });
  const supervisorToken = signToken({
    _id: supervisorId.toString(),
    role: "supervisor",
    hospitalId: linkedHospitalId.toString(),
    accountType: "employee",
  });
  const pendingEmployeeToken = signToken({
    _id: pendingEmployeeId.toString(),
    role: "doctor",
    hospitalId: pendingHospitalId.toString(),
    accountType: "employee",
  });
  const hospitalAccountToken = signToken({
    _id: hospitalAccountId.toString(),
    role: "hospitalAccount",
    accountType: "platform",
  });
  const platformAdminToken = signToken({
    _id: platformAdminId.toString(),
    role: "platformAdmin",
    accountType: "platform",
  });

  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const send = (path, method, body, token = employeeToken) => fetch(
    `${baseUrl}/api/patients${path}`,
    {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }
  );

  const publicDenied = await send("/", "GET", undefined, null);
  assert.equal(publicDenied.status, 401);
  const hospitalAccountDenied = await send("/", "GET", undefined, hospitalAccountToken);
  assert.equal(hospitalAccountDenied.status, 403);
  const platformAdminDenied = await send("/", "GET", undefined, platformAdminToken);
  assert.equal(platformAdminDenied.status, 403);
  const pendingEmployeeDenied = await send("/", "GET", undefined, pendingEmployeeToken);
  assert.equal(pendingEmployeeDenied.status, 401);

  const createPayload = {
    name: "New Patient",
    email: "  NEW.Patient@Example.org ",
    phone: "555-4444",
    dateOfBirth: "1992-03-04",
    gender: "female",
    guardianName: "New Guardian",
    guardianPhone: "555-4445",
    guardianRelationship: "Parent",
    address: "2 Main Street",
  };
  const createResponse = await send("/", "POST", createPayload);
  assert.equal(createResponse.status, 201);
  const createBody = await createResponse.json();
  const createdPatient = patients[patients.length - 1];
  assert.equal(String(createdPatient.hospitalId), linkedHospitalId.toString());
  assert.equal(createdPatient.email, "new.patient@example.org");
  assert.equal(createdPatient.guardianIdImage, undefined);
  assert.equal("guardianIdImage" in createBody.data.patient, false);
  assert.equal("hospitalId" in createBody.data.patient, false);

  const arbitraryGuardianReference = await send("/", "POST", {
    ...createPayload,
    guardianIdImage: "https://external.example/guardian.pdf",
  });
  assert.equal(arbitraryGuardianReference.status, 400);

  const injectedHospitalId = await send("/", "POST", {
    ...createPayload,
    hospitalId: new mongoose.Types.ObjectId().toString(),
  });
  assert.equal(injectedHospitalId.status, 400);
  const missingRequired = await send("/", "POST", { name: "Incomplete" });
  assert.equal(missingRequired.status, 400);
  const duplicateCreate = await send("/", "POST", {
    ...createPayload,
    email: "duplicate@example.org",
  });
  assert.equal(duplicateCreate.status, 409);

  const fullListResponse = await send("/", "GET");
  assert.equal(fullListResponse.status, 200);
  const fullListBody = await fullListResponse.json();
  assert.equal(fullListBody.data.patients.some(
    (patient) => patient.name === "Cross Alice"
  ), false);
  assert.equal("guardianIdImage" in fullListBody.data.patients[0], false);
  assert.equal(JSON.stringify(fullListBody).includes("private/"), false);

  const nameSearchResponse = await send("/?search=Alice", "GET");
  assert.deepEqual((await nameSearchResponse.json()).data.patients.map(
    (patient) => patient.name
  ), ["Alice Smith"]);
  const phoneSearchResponse = await send("/?search=2222", "GET");
  assert.deepEqual((await phoneSearchResponse.json()).data.patients.map(
    (patient) => patient.name
  ), ["Bob Jones"]);
  const genderFilterResponse = await send("/?gender=male", "GET");
  assert.deepEqual((await genderFilterResponse.json()).data.patients.map(
    (patient) => patient.name
  ), ["Bob Jones"]);
  const regexSearchResponse = await send("/?search=.*", "GET");
  assert.equal((await regexSearchResponse.json()).data.patients.length, 0);
  assert.equal(patientFindFilters.at(-1).$or[0].name.$regex, "\\.\\*");
  const invalidQuery = await send(`/?hospitalId=${linkedHospitalId}`, "GET");
  assert.equal(invalidQuery.status, 400);

  const detailResponse = await send(`/${alice._id}`, "GET");
  assert.equal(detailResponse.status, 200);
  assert.equal(
    "guardianIdImage" in (await detailResponse.json()).data.patient,
    false
  );
  const supervisorDetailResponse = await send(
    `/${alice._id}`,
    "GET",
    undefined,
    supervisorToken
  );
  assert.equal(supervisorDetailResponse.status, 200);
  assert.equal(
    (await supervisorDetailResponse.json()).data.patient.guardianIdImage,
    "private/Alice-Smith.pdf"
  );
  const crossHospitalDetail = await send(`/${crossHospitalPatient._id}`, "GET");
  assert.equal(crossHospitalDetail.status, 404);
  const unknownDetail = await send(`/${new mongoose.Types.ObjectId()}`, "GET");
  assert.equal(unknownDetail.status, 404);
  const invalidId = await send("/invalid-id", "GET");
  assert.equal(invalidId.status, 400);

  const updateResponse = await send(`/${alice._id}`, "PATCH", {
    name: "Alice Updated",
    email: " ALICE.UPDATED@Example.org ",
    guardianPhone: "555-0999",
  });
  assert.equal(updateResponse.status, 200);
  assert.equal(alice.name, "Alice Updated");
  assert.equal(alice.email, "alice.updated@example.org");
  assert.equal(alice.guardianPhone, "555-0999");
  const protectedUpdate = await send(`/${alice._id}`, "PATCH", {
    hospitalId: new mongoose.Types.ObjectId().toString(),
  });
  assert.equal(protectedUpdate.status, 400);
  const emptyUpdate = await send(`/${alice._id}`, "PATCH", {});
  assert.equal(emptyUpdate.status, 400);
  const crossHospitalUpdate = await send(`/${crossHospitalPatient._id}`, "PATCH", {
    name: "Changed Cross Tenant",
  });
  assert.equal(crossHospitalUpdate.status, 404);
  const duplicateUpdate = await send(`/${alice._id}`, "PATCH", {
    email: "duplicate@example.org",
  });
  assert.equal(duplicateUpdate.status, 409);
});

test("direct updatePatient calls reject protected fields before database access", async (t) => {
  const patientId = new mongoose.Types.ObjectId();
  const hospitalId = new mongoose.Types.ObjectId();
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    role: "doctor",
    isActive: true,
    hospitalId,
  };
  let updateCalls = 0;
  stub(t, Patient, "findOneAndUpdate", async () => {
    updateCalls += 1;
    return { _id: patientId };
  });

  for (const updates of [
    { hospitalId: new mongoose.Types.ObjectId() },
    { _id: new mongoose.Types.ObjectId() },
    { tokens: ["secret"] },
    {},
  ]) {
    await assert.rejects(
      updatePatient(patientId, employee, updates),
      { statusCode: 400 }
    );
  }
  assert.equal(updateCalls, 0);
});

test("Patient services derive tenant scope from authenticated Employee context", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const employee = {
    _id: new mongoose.Types.ObjectId(),
    role: "doctor",
    isActive: true,
    hospitalId,
  };
  const patientId = new mongoose.Types.ObjectId();
  const patientRecord = { _id: patientId, hospitalId, name: "Trusted Patient" };
  const patientData = {
    name: "Trusted Patient",
    phone: "555-0101",
    guardianName: "Guardian",
    guardianPhone: "555-0102",
    guardianRelationship: "Parent",
  };
  let createdPatient;
  const findFilters = [];
  let findOneFilter;
  let updateFilter;
  let saveCalls = 0;

  stub(t, Patient.prototype, "save", async function () {
    saveCalls += 1;
    createdPatient = this;
    return this;
  });
  stub(t, Patient, "find", (filter) => {
    findFilters.push(filter);
    return queryChainResult([patientRecord]);
  });
  stub(t, Patient, "findOne", (filter) => {
    findOneFilter = filter;
    return queryResult(patientRecord);
  });
  stub(t, Patient, "findOneAndUpdate", async (filter) => {
    updateFilter = filter;
    return patientRecord;
  });

  const created = await createPatient(employee, patientData);
  const listed = await listPatients(employee, { search: "Trusted" });
  const found = await getPatient(patientId, employee);
  const updated = await updatePatient(patientId, employee, { name: "Updated" });

  assert.equal(String(createdPatient.hospitalId), hospitalId.toString());
  assert.equal(created, createdPatient);
  assert.equal(listed[0], patientRecord);
  assert.equal(found, patientRecord);
  assert.equal(updated, patientRecord);
  assert.equal(String(findFilters[0].hospitalId), hospitalId.toString());
  assert.equal(String(findOneFilter.hospitalId), hospitalId.toString());
  assert.equal(String(updateFilter.hospitalId), hospitalId.toString());
  assert.equal(saveCalls, 1);
});

test("Patient services reject missing or arbitrary tenant context before Patient database calls", async (t) => {
  let patientDatabaseCalls = 0;
  const patientId = new mongoose.Types.ObjectId();
  const arbitraryHospitalId = new mongoose.Types.ObjectId();
  stub(t, Patient.prototype, "save", async () => {
    patientDatabaseCalls += 1;
  });
  stub(t, Patient, "find", () => {
    patientDatabaseCalls += 1;
    return queryChainResult([]);
  });
  stub(t, Patient, "findOne", () => {
    patientDatabaseCalls += 1;
    return queryResult(null);
  });
  stub(t, Patient, "findOneAndUpdate", async () => {
    patientDatabaseCalls += 1;
    return null;
  });

  const validPatientData = {
    name: "Patient",
    phone: "555-0101",
    guardianName: "Guardian",
    guardianPhone: "555-0102",
    guardianRelationship: "Parent",
  };
  const invalidContexts = [
    null,
    {},
    { _id: new mongoose.Types.ObjectId(), role: "doctor", isActive: true },
    {
      _id: new mongoose.Types.ObjectId(),
      role: "doctor",
      isActive: false,
      hospitalId: arbitraryHospitalId,
    },
    {
      _id: new mongoose.Types.ObjectId(),
      role: "platformAdmin",
      isActive: true,
      hospitalId: arbitraryHospitalId,
    },
    arbitraryHospitalId.toString(),
  ];

  for (const context of invalidContexts) {
    await assert.rejects(createPatient(context, validPatientData), { statusCode: 403 });
    await assert.rejects(listPatients(context), { statusCode: 403 });
    await assert.rejects(getPatient(patientId, context), { statusCode: 403 });
    await assert.rejects(
      updatePatient(patientId, context, { name: "Should not update" }),
      { statusCode: 403 }
    );
  }
  assert.equal(patientDatabaseCalls, 0);
});
