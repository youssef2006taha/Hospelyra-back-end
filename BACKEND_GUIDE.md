# Hospelyra Backend Guide

Practical API and local-development reference for the Hospelyra backend. Routes,
fields, permissions, and response shapes below are based on the current backend
implementation.

## 1. Project overview

The backend provides the Hospelyra API for platform administration, hospital
onboarding, hospital employees, patients, sessions, subscriptions, plans,
private documents, and dashboards.

The current architecture uses:

- Node.js with ES modules.
- Express for routing, JSON parsing, CORS, and error responses.
- Mongoose for MongoDB models and persistence.
- Joi schemas for request validation.
- JWT Bearer tokens for platform and employee authentication.
- Multer memory storage and Cloudinary authenticated assets for private
  document uploads.

Routes are mounted in `app.js`; route modules connect middleware, validators,
and controllers. Controllers shape API responses and delegate business rules
to services. Documents for the manager remain embedded in `Hospital.manager`;
guardian information remains embedded in `Patient`. Neither is a separate
account.

## 2. Requirements and installation

### Requirements

- Node.js and npm. The repository does not specify a minimum or tested Node.js
  version.
- MongoDB. The backend connects to the database configured by `MONGO_URL`
  before starting its HTTP listener.
- Cloudinary credentials are needed to use document upload and private-link
  functionality; see [File uploads](#7-file-upload-workflow).

### Install and run

From the backend project root:

```powershell
npm install
Copy-Item .env.example .env
```

Set the required values in `.env`, then start the development server:

```powershell
npm run dev
```

The server uses `PORT`, or port `3000` when it is unset. The default local API
base URL is `http://localhost:3000/api`.

### npm scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run `index.js` using nodemon. |
| `npm test` | Run the Node.js test runner over `tests/*.test.js`. |
| `npm start` | Start the production server with `node index.js`. |
| `npm run check:syntax` | Run `node --check app.js`. This checks the entry point, not every JavaScript file. |

## 3. Environment variables

`.env.example` lists the variables below. Do not commit `.env` or expose its
values in client code.

| Variable | Required? | Purpose and behavior |
| --- | --- | --- |
| `MONGO_URL` | Yes | MongoDB connection string. The application does not start its HTTP listener if the connection fails. |
| `TOKEN_SECRET` | Yes | Secret used to sign and verify JWTs. Use a strong private value. |
| `FRONTEND_URL` | Required in production; otherwise optional | Allowed CORS origin. Defaults to `http://localhost:5173` outside production. It must be an HTTP or HTTPS URL. |
| `PORT` | No | HTTP port; defaults to `3000`. |
| `TOKEN_EXPIRED` | No | Default JWT lifetime; defaults to `7d`. Must be a positive number optionally followed by `ms`, `s`, `m`, `h`, `d`, `w`, or `y`. The applicant-document token has a separate fixed one-hour lifetime. |
| `NODE_ENV` | No | Runtime mode; defaults to `development`. In `production`, `FRONTEND_URL` must be set. |
| `BCRYPTION_STRONG` | No | Password-hashing rounds; defaults to `10`, and must be an integer from `4` through `31`. |
| `CLOUDINARY_CLOUD_NAME` | No for startup; required for document storage | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | No for startup; required for document storage | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | No for startup; required for document storage | Cloudinary API secret. |

Cloudinary is considered configured only when all three Cloudinary values are
present. Without them, the backend starts, but document-storage operations
return a configuration error.

## 4. API configuration

- Local base URL: `http://localhost:3000/api` (unless `PORT` is changed).
- API prefix: `/api`.
- The server accepts JSON request bodies and allows CORS requests from the
  configured `FRONTEND_URL` origin.

Example Axios configuration:

```js
import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api",
  headers: { Accept: "application/json" },
});
```

`VITE_API_BASE_URL` is an example frontend-side setting; this backend does not
read it.

## 5. Authentication and authorization

### Login and signup

- Platform administrators and approved hospital accounts use
  `POST /api/auth/platform/login` with `{ "email", "password" }`.
- Employees use `POST /api/auth/employee/login` with
  `{ "hospitalCode", "email", "password" }`.
- New hospital applicants use `POST /api/hospitals/signup`. This creates an
  inactive, unverified hospital account and a pending hospital application.
  The response also contains a one-hour, document-only token. It is not a
  normal platform login token.
- An administrator must approve a pending hospital before its hospital account
  or employees can log in normally.

Login endpoints return a token in `data.token`. Protected API calls must send
it as:

```http
Authorization: Bearer <JWT>
```

The backend checks the token and re-reads the account. Platform login requires
an active, verified platform account; hospital-account login also requires an
approved linked hospital. Employee login requires an active employee at an
approved hospital. Invalid or inactive credentials return `401`.

Applicant document tokens are checked by a separate middleware and can access
only document routes under `/api/documents/applications/me`. They are bound to
one applicant and pending hospital, expire after one hour, and do not authorize
dashboard or management routes.

### Roles

Platform roles:

- `superAdmin`
- `platformAdmin`
- `hospitalAccount`

Employee roles:

- `admin`
- `supervisor`
- `receptionist`
- `doctor`

Role names are case-sensitive. Route middleware applies role checks; additional
service checks enforce tenant ownership, hospital status, feature access, and
workflow state.

## 6. API endpoints

All paths below include the `/api` prefix. Unless stated otherwise, successful
responses use `{ "success": true, "data": ... }`. Error responses use
`{ "success": false, "message": "..." }`; request-validation errors may also
include an `errors` array. The examples describe the response shape rather
than exhaustive returned database fields.

Common status codes:

- `400`: invalid body, query, ID, or upload.
- `401`: missing/invalid authentication or invalid credentials.
- `403`: role, tenant, feature, or document permission denied.
- `404`: resource not found (some cross-tenant lookups intentionally appear
  not found).
- `409`: duplicate, conflicting, or invalid-state operation.
- `413`: request body or document is too large.
- `429`: login rate limit reached.
- `502` / `503`: document storage failure or missing storage configuration.
- `500`: unexpected server error; the response hides internal details.

Feature-gated endpoints return `403` with a `code` for conditions such as
`SUBSCRIPTION_REQUIRED`, `SUBSCRIPTION_EXPIRED`,
`SUBSCRIPTION_INVALID_DATES`, `SUBSCRIPTION_NOT_STARTED`, `PLAN_INACTIVE`,
`HOSPITAL_CONTEXT_REQUIRED`, or `FEATURE_NOT_INCLUDED`.

### Authentication

| Method and route | Authentication / permission | Request | Success and notable errors |
| --- | --- | --- | --- |
| `POST /api/auth/platform/login` | Public; rate-limited | JSON: `email`, `password`. | `200`: `data.token`, `data.account`, `data.hospital` (null for platform administrators; summary for a hospital account). `400`, `401`, `429`. |
| `GET /api/auth/platform/me` | Bearer JWT; `superAdmin`, `platformAdmin`, or approved `hospitalAccount` | No body. | `200`: `data.account`, `data.hospital`. Manager details are not returned. `401`, `403`. |
| `POST /api/auth/employee/login` | Public; rate-limited | JSON: `hospitalCode` (`HSP-` plus 12 hex characters), `email`, `password`. | `200`: `data.token`, `data.account` (safe employee summary), `data.hospital`. `400`, `401`, `429`. |
| `GET /api/auth/employee/me` | Bearer JWT; any active employee role at an approved hospital | No body. | `200`: `data.employee`, `data.hospital`. `401`, `403`. |

### Hospital onboarding

| Method and route | Authentication / permission | Request | Success and notable errors |
| --- | --- | --- | --- |
| `POST /api/hospitals/signup` | Public | JSON object with `account: { username, email, password }`, `hospital: { name, country, city, street, phone, email? }`, and `manager: { name, email, phone, nationalId }`. Account password is 8–128 characters and must contain upper/lowercase, digit, and one of `!@#$%^&*`. Signup does **not** accept document references. | `201`: `data.account`, `data.hospital` summary, and `data.documentUploadToken` for one-hour applicant document access. `400`, `409`; creation errors may explain that the inactive account was retained for recovery. |
| `GET /api/hospitals/pending` | Bearer JWT; `superAdmin` or `platformAdmin` | No body. | `200`: `data.hospitals`, including pending application fields and embedded manager data/doc references for review. `401`, `403`. |
| `PATCH /api/hospitals/:id/approve` | Bearer JWT; `superAdmin` or `platformAdmin` | Path `id`: 24-character hex hospital ID. No body. | `200`: `data.hospital` summary. The manager identity document must already be a private document reference; account is activated on approval. `400`, `404`, `409`. |
| `PATCH /api/hospitals/:id/reject` | Bearer JWT; `superAdmin` or `platformAdmin` | Path `id`: 24-character hex hospital ID. No body. | `200`: `data.hospital` summary. Rejected account remains inactive/unverified. `400`, `404`, `409`. |
| `POST /api/hospitals` | Bearer JWT; `superAdmin` or `platformAdmin` | JSON: `name`, `userId`, optional `country`, `city`, `street`, `phone`, `email`, and `manager: { name, email, phone, nationalId, identityDocument, ownershipDocuments? }`. Manager identity is required here and must match a `cld:v1` private-reference pattern; ownership references default to an empty array. | `201`: `data.hospital` summary. `400`, `409`, `503`. This is an administrator-only creation route, not the public applicant signup flow. |

Hospital signup manager fields are stored embedded in the Hospital document.
The manager is not a separate user or employee.

### Employee management

All routes in this module require a Bearer token for the hospital account that
owns the approved hospital, plus an active subscription with the
`employeeManagement` feature. Pending applicants cannot use these endpoints.

| Method and route | Request | Success and notable errors |
| --- | --- | --- |
| `POST /api/employees` | JSON: required `name`, `email`, `password`, `role`; optional `phone`. Roles: `admin`, `supervisor`, `receptionist`, `doctor`. New password must be 8–128 characters with upper/lowercase, digit, and special character. | `201`: `data.employee`. `400`, `403`, `409` (duplicate email in hospital), `feature` errors. |
| `GET /api/employees` | No body. | `200`: `data.employees`. `401`, `403`, feature errors. |
| `GET /api/employees/:id` | Path `id`: employee ID (24-character hex). | `200`: `data.employee`. `400`, `404`, `403`. |
| `PATCH /api/employees/:id` | JSON with at least one of `name`, `email`, `phone`, `role`. Protected/unknown fields are rejected. | `200`: `data.employee`. `400`, `404`, `409` (duplicate email), `403`. |
| `PATCH /api/employees/:id/status` | JSON: `isActive` (strict boolean). | `200`: `data.employee`. `400`, `404`, `403`. |

Employee records are always scoped to the authenticated hospital. The hospital
account role is required for employee management; employees cannot manage
employees through these routes.

### Patient management

All patient routes require an active employee Bearer token and an active
subscription with `patientManagement`. All employee roles may use these
routes, but records are scoped to that employee's hospital.

| Method and route | Request | Success and notable errors |
| --- | --- | --- |
| `POST /api/patients` | JSON: required `name`, `phone`, `guardianName`, `guardianPhone`, `guardianRelationship`; optional `email`, `dateOfBirth`, `gender` (`male`/`female`), `address`. Guardian document is not accepted in this body. | `201`: `data.patient`. `400`, `403`, `409` (duplicate email within hospital). |
| `GET /api/patients` | Optional query: `search` (up to 256 characters), `gender` (`male`/`female`). | `200`: `data.patients` summaries. `400`, `401`, `403`, feature errors. |
| `GET /api/patients/:id` | Path `id`: patient ID. | `200`: `data.patient` details. Guardian identity reference is included for `admin`/`supervisor` when present. `400`, `404`, `403`. |
| `PATCH /api/patients/:id` | JSON with at least one editable field: `name`, `email`, `phone`, `dateOfBirth`, `gender`, `guardianName`, `guardianPhone`, `guardianRelationship`, `address`. `guardianIdImage` and tenant fields are not editable here. | `200`: `data.patient`. `400`, `404`, `409`, `403`. |

Guardian identity images are attached separately using the document upload
route below. Guardian details do not create a user or employee account.

### Sessions

All session routes require an active employee Bearer token and an active
subscription with `sessionManagement`. Hospital tenancy is derived from the
authenticated employee. Doctors see and act only on their assigned sessions
where applicable; session review is restricted to hospital `admin` and
`supervisor`.

Session enums:

- `status`: `requested`, `approved`, `rejected`, `completed`, `cancelled`.
- `type`: `online`, `offline`.
- `serviceType`: `consultation`, `treatment`, `followUp`.

| Method and route | Request | Success and notable errors |
| --- | --- | --- |
| `POST /api/sessions` | JSON: required `patientId`; optional `doctorId`, ISO `date`, `type`, `serviceType` (defaults to `consultation`), `meetingLink` (URI), `notes` (max 5,000 chars), `medicalNotes` (max 20,000 chars). | `201`: `data.session`, status initially `requested`. `400`, `403`, `404`, feature errors. |
| `GET /api/sessions` | Optional query: `status`, `type`, `serviceType`, `patientId`, `doctorId`, ISO `from`, ISO `to`; `from` must not be later than `to`. | `200`: `data.sessions`. List output omits `medicalNotes`. `400`, `403`, feature errors. |
| `GET /api/sessions/:id` | Path `id`: session ID. | `200`: `data.session`. Medical notes are only exposed to authorized roles and assigned doctors. `400`, `403`, `404`. |
| `PATCH /api/sessions/:id` | JSON with at least one editable field: `patientId`, `doctorId`, `date`, `type`, `serviceType`, `meetingLink`, `notes`, `medicalNotes`. | `200`: `data.session`. Only requested sessions can be updated; medical-note edits are restricted. `400`, `403`, `404`, `409`. |
| `PATCH /api/sessions/:id/approve` | `admin`/`supervisor` only. JSON: required `doctorId`, ISO `date`, `type` (`online`/`offline`). | `200`: `data.session`, status `approved`. Only requested sessions can be reviewed. `400`, `403`, `404`, `409`. |
| `PATCH /api/sessions/:id/reject` | `admin`/`supervisor` only. Empty JSON object `{}`. | `200`: `data.session`, status `rejected`. `400`, `403`, `404`, `409`. |
| `PATCH /api/sessions/:id/complete` | Assigned doctor or `admin`/`supervisor`; empty JSON object `{}`. | `200`: `data.session`, status `completed`. Only approved sessions can be completed. `400`, `403`, `404`, `409`. |
| `PATCH /api/sessions/:id/cancel` | Session creator, assigned doctor, or `admin`/`supervisor`; empty JSON object `{}`. | `200`: `data.session`, status `cancelled`. Only requested or approved sessions can be cancelled. `400`, `403`, `404`, `409`. |

The session response contains `patient`, `doctor`, `createdBy`, and `reviewedBy`
relation summaries, plus date/type/service/status, meeting link, notes, and
timestamps. Medical notes are conditionally included as described above.

### Plans, features, and subscriptions

Public plan/feature reads do not require authentication. Plan management and
subscription administration require a platform administrator. Hospital
subscription actions require an approved `hospitalAccount`.

Registered plan feature keys are `employeeManagement`, `patientManagement`,
and `sessionManagement`.

| Method and route | Authentication / request | Success and notable errors |
| --- | --- | --- |
| `GET /api/features` | Public; no body. | `200`: `data.features` registry entries. |
| `GET /api/plans` | Public; no body. | `200`: `data.plans` containing active plans. |
| `GET /api/plans/:id` | Public; path `id` is a plan ID. | `200`: `data.plan` if active. `400`, `404`. |
| `GET /api/plans/admin` | Bearer; `superAdmin`/`platformAdmin`. | `200`: `data.plans` including inactive plans. `401`, `403`. |
| `GET /api/plans/admin/:id` | Bearer; `superAdmin`/`platformAdmin`; path `id`. | `200`: `data.plan`, active or inactive. `400`, `404`, `403`. |
| `POST /api/plans` | Bearer; `superAdmin`/`platformAdmin`. JSON: required `name`, `price`, positive integer `duration`, `durationUnit` (`day`/`month`/`year`); optional `description` (defaults empty), `isFree` (defaults false), `features` (defaults empty), `isActive` (defaults true). Free plans require price `0`; paid plans require price greater than `0`. | `201`: `data.plan`. `400`, `409` (duplicate plan name), `403`. |
| `PATCH /api/plans/:id` | Bearer; `superAdmin`/`platformAdmin`; path `id`. JSON: one or more plan fields accepted by creation, except `isActive` is optional and `features` must be registered. | `200`: `data.plan`. `400`, `404`, `409`, `403`. |
| `PATCH /api/plans/:id/status` | Bearer; `superAdmin`/`platformAdmin`; JSON `{ "isActive": boolean }`. | `200`: `data.plan`. `400`, `404`, `403`. |
| `DELETE /api/plans/:id` | Bearer; `superAdmin`/`platformAdmin`; path `id`; no body. | `200`: `{ "success": true, "message": "Plan deleted" }`. A plan with subscription history cannot be deleted (`409`); invalid/missing plan returns `400`/`404`. |
| `POST /api/subscriptions` | Bearer; approved `hospitalAccount`. JSON `{ "planId": "<id>" }`. | `201`: `data.subscription`. The service starts the subscription immediately and replaces an existing active plan as applicable. `400`, `403`, `404`, `409`. |
| `GET /api/subscriptions/me` | Bearer; approved `hospitalAccount`; no body. | `200`: `data.subscription` for the current active subscription. `404` if no active subscription. |
| `GET /api/subscriptions` | Bearer; `superAdmin`/`platformAdmin`. | `200`: `data.subscriptions`. `401`, `403`. |
| `GET /api/subscriptions/:id` | Bearer; `superAdmin`/`platformAdmin`; path `id`. | `200`: `data.subscription`. `400`, `404`, `403`. |
| `PATCH /api/subscriptions/:id/activate` | Bearer; `superAdmin`/`platformAdmin`; path `id`; no request body is used. | `200`: `data.subscription`. Only valid, unexpired pending subscriptions to active plans can be activated; future or invalid dates are rejected. `400`, `404`, `409`, `403`. |
| `PATCH /api/subscriptions/:id/cancel` | Bearer; `superAdmin`/`platformAdmin`; path `id`; no request body is used. | `200`: `data.subscription`. Only pending or active subscriptions can be cancelled. `400`, `409`, `403`. |

The subscription API does not itself document or implement a payment-provider
checkout flow.

### Documents and file uploads

All routes use `multipart/form-data` for upload requests. See
[File upload workflow](#7-file-upload-workflow) for file fields, limits, and
private-link behavior.

| Method and route | Authentication / permission | Request | Success and notable errors |
| --- | --- | --- | --- |
| `POST /api/documents/applications/me/manager-identity` | One-hour hospital applicant document token | Multipart file field `file` (one document). | `200`: `data.documentUploaded: true`. `400`, `401`, `403`, `413`, `502`, `503`. |
| `POST /api/documents/applications/me/ownership` | One-hour hospital applicant document token | Multipart repeated file field `files` (up to five). | `200`: `data.documentUploaded: true`. `400`, `401`, `403`, `413`, `502`, `503`; total limit is ten ownership documents. |
| `GET /api/documents/applications/me/manager-identity` | One-hour token, pending application only | No body. | `200`: `data.url` is a short-lived private download link. `401`, `403`, `404`, `502`, `503`. |
| `GET /api/documents/applications/me/ownership/:index` | One-hour token, pending application only | Path `index`: zero-based non-negative integer. | `200`: `data.url` private link. `400`, `401`, `403`, `404`, `502`, `503`. |
| `POST /api/documents/hospitals/me/manager-identity` | Bearer; owning approved `hospitalAccount` | Multipart file field `file`. | `200`: `data.documentReference` (private reference). Replaces the prior manager identity document. `400`, `401`, `403`, `413`, `502`, `503`. |
| `POST /api/documents/hospitals/me/ownership` | Bearer; owning approved `hospitalAccount` | Multipart repeated file field `files`; up to five files per request and ten total. | `200`: `data.documentReferences`. Appends without removing current documents. `400`, `401`, `403`, `413`, `502`, `503`. |
| `GET /api/documents/hospitals/me/manager-identity` | Bearer; owning approved `hospitalAccount` | No body. | `200`: `data.url` private link. `401`, `403`, `404`, `502`, `503`. |
| `GET /api/documents/hospitals/me/ownership/:index` | Bearer; owning approved `hospitalAccount` | Path `index`: zero-based non-negative integer. | `200`: `data.url` private link. `400`, `401`, `403`, `404`, `502`, `503`. |
| `GET /api/documents/hospitals/:id/manager-identity` | Bearer; `superAdmin`/`platformAdmin`; hospital must still be pending | Path `id`: hospital ID. | `200`: `data.url` private link. `400`, `401`, `403`, `404`, `502`, `503`. |
| `GET /api/documents/hospitals/:id/ownership/:index` | Bearer; `superAdmin`/`platformAdmin`; hospital must still be pending | Path `id`; zero-based `index`. | `200`: `data.url` private link. `400`, `401`, `403`, `404`, `502`, `503`. |
| `POST /api/documents/patients/:id/guardian-identity` | Active employee Bearer; `admin`/`supervisor`; patient-management feature enabled | Path `id`: patient ID. Multipart file field `file`. | `200`: `data.documentReference` private reference. `400`, `401`, `403`, `404`, `413`, `502`, `503`. |
| `GET /api/documents/patients/:id/guardian-identity` | Active employee Bearer; `admin`/`supervisor`; patient-management feature enabled | Path `id`: patient ID. | `200`: `data.url` private link. `400`, `401`, `403`, `404`, `502`, `503`. |

Platform administrators can retrieve hospital documents only while the
application is pending. Hospital accounts can retrieve only their own
hospital's documents. Patient documents are scoped to the employee's hospital.

### Dashboards

| Method and route | Authentication / permission | Request | Success and notable errors |
| --- | --- | --- | --- |
| `GET /api/dashboard/hospital` | Bearer; hospital account, hospital `admin`, or `supervisor`; approved hospital context required | No body. | `200`: `data` contains `featureAccess`, feature-gated employee/patient/session summaries, and subscription status. `401`, `403`, `500`. |
| `GET /api/dashboard/platform` | Bearer; `superAdmin`/`platformAdmin` | No body. | `200`: `data` with hospital totals/statuses/pending applications, subscription totals by status, active-plan count, patient and employee totals, and sessions by status. `401`, `403`, `500`. |

Hospital dashboard data for employees, patients, and sessions is omitted or
`null` when the associated feature is unavailable. The dashboard does not
return medical notes.

## 7. File upload workflow

### Supported files and limits

- JPEG, PNG, WebP, and PDF are supported. The backend checks the file
  signature and verifies that the declared MIME type matches the detected
  format.
- Maximum size: 5 MiB per file.
- Ownership requests accept at most five files per request and ten ownership
  documents per hospital in total.
- Files are received into Multer memory storage and uploaded as Cloudinary
  `authenticated` assets. Do not submit a public URL as a document reference.
- Cloudinary credentials must be configured for uploads and signed-link
  retrieval. Incomplete/missing configuration makes document operations
  unavailable.

### Multipart requests

Send a browser `FormData` body. Do not manually set the `Content-Type` header;
the browser must add the multipart boundary.

```js
const form = new FormData();
form.append("file", selectedFile);

await api.post("/documents/patients/PATIENT_ID/guardian-identity", form, {
  headers: { Authorization: `Bearer ${token}` },
});
```

For ownership documents, append every file using the same `files` field:

```js
const form = new FormData();
for (const file of selectedFiles) form.append("files", file);

await api.post("/documents/hospitals/me/ownership", form, {
  headers: { Authorization: `Bearer ${token}` },
});
```

### Applicant documents

1. Submit hospital signup without identity-document or ownership-document
   reference fields.
2. Read `data.documentUploadToken` from the signup response.
3. Use it as `Authorization: Bearer <documentUploadToken>` for the
   `/documents/applications/me/...` upload routes.
4. Upload one manager identity document and, if needed, ownership documents.
   The pending application receives the references directly; applicant upload
   responses return only `{ "documentUploaded": true }`.
5. To retrieve a document before approval, use the matching applicant GET route.
   It returns a short-lived signed URL.

The applicant token is restricted to the application bound into the token,
expires after one hour, and cannot be refreshed by a documented endpoint. It
does not authorize normal hospital dashboard, employee, patient, or session
routes. Platform administrators retain their pending-application review and
approval workflow.

### Approved hospital and patient documents

- An approved hospital account uploads or retrieves its own manager and
  ownership documents using the `/documents/hospitals/me/...` routes.
- Identity uploads replace the existing identity reference. Ownership uploads
  append and do not silently discard existing documents.
- Create a patient first, then attach the guardian identity using
  `POST /documents/patients/:id/guardian-identity`.
- Only active hospital `admin` and `supervisor` employees with the patient
  management feature can upload or retrieve guardian documents.
- GET document routes return a signed download URL, not a public asset URL.
  Links are configured for authenticated Cloudinary assets, attachment
  download, and a five-minute expiry.

## 8. Frontend integration

### Login and protected requests

```js
import { api } from "./api";

const response = await api.post("/auth/platform/login", {
  email,
  password,
});
const { token, account, hospital } = response.data.data;

// Keep tokens in memory where practical. This illustrates session-scoped
// storage; choose storage based on the frontend's security requirements.
sessionStorage.setItem("hospelyraToken", token);

const protectedResponse = await api.get("/auth/platform/me", {
  headers: {
    Authorization: `Bearer ${sessionStorage.getItem("hospelyraToken")}`,
  },
});
```

For employee login, send the approved hospital's code:

```js
const response = await api.post("/auth/employee/login", {
  hospitalCode,
  email,
  password,
});
const { token, account, hospital } = response.data.data;
```

Applicant signup returns a separate `documentUploadToken`. Use that value only
for applicant document endpoints, not as the normal hospital account token.

### Upload using FormData

```js
const form = new FormData();
form.append("file", file);

const response = await api.post(
  `/documents/applications/me/manager-identity`,
  form,
  {
    headers: {
      Authorization: `Bearer ${documentUploadToken}`,
    },
  },
);
// Applicant upload result: response.data.data.documentUploaded === true
```

### Handling errors

The API error envelope normally provides `success: false` and a user-safe
`message`. Body validation errors may include `errors: [{ field, message }]`.
Feature-denial responses also include a `code`.

```js
try {
  const response = await api.get("/patients");
  return response.data.data.patients;
} catch (error) {
  const status = error.response?.status;
  const message = error.response?.data?.message || "Request failed";
  const validationErrors = error.response?.data?.errors || [];

  if (status === 401) {
    // Re-authenticate; the token may be invalid, expired, or inactive.
  } else if (status === 403) {
    // Check role, hospital access, or subscription feature access.
  } else if (status === 400) {
    // Present the validation message and any field errors.
  }

  console.error(message, validationErrors);
  throw error;
}
```

## 9. Important business rules

- Hospital applicants are pending, inactive, and unverified until approved.
  They cannot use normal hospital-account login or management endpoints.
- A pending applicant's document token can only access its bound application
  document routes and expires in one hour.
- The hospital manager is embedded in the hospital record; no manager account
  is created. The guardian is embedded patient information; no guardian login
  is created.
- Patient and employee CRUD, and session operations, are tenant-scoped to the
  authenticated hospital.
- `employeeManagement`, `patientManagement`, and `sessionManagement` depend on
  the hospital's valid active subscription and included plan features.
- Hospital accounts manage employees; `admin` and `supervisor` employees can
  upload/retrieve guardian identity documents. Session review is restricted
  to hospital admins and supervisors.
- Doctors are restricted to assigned sessions for session access and may only
  assign sessions to themselves. Completion is limited to the assigned doctor
  or a supervisor; cancellation is limited to the creator, assigned doctor,
  or a supervisor.
- Session medical notes are more restricted than ordinary session fields.
  They are omitted from session list responses and are not accessible to
  receptionists.
- A hospital may store at most ten ownership documents; each append request
  may contain at most five. The total check is part of the database update so
  concurrent appends cannot exceed the limit. Rejected uploaded assets are
  cleaned up.
- Private document references use the backend's `cld:v1` format. Upload
  endpoints generate these references; public signup and patient creation do
  not accept caller-supplied document references.
- Subscription endpoints do not implement a payment provider. Subscription
  activation and date/status checks are backend workflows.

## 10. Testing and verification

Run the test suite:

```powershell
npm test
```

Run the configured entry-point syntax check:

```powershell
npm run check:syntax
```

That script checks only `app.js`. To run a read-only syntax check over all
project JavaScript files outside `node_modules` in PowerShell:

```powershell
Get-ChildItem -Recurse -File -Filter *.js |
  Where-Object { $_.FullName -notmatch '[\\/]node_modules[\\/]' } |
  ForEach-Object { node --check $_.FullName }
```

Document tests use mocked Cloudinary methods. This guide and the tests do not
assert that production MongoDB or Cloudinary credentials, networking, or live
integrations have been verified.

## Verification notes

The route list was checked against the route modules mounted by `app.js`.
Request fields were checked against Joi validators and route-specific parsing;
permissions and feature restrictions were checked against route middleware
and service checks; successful response shapes were checked against
controllers.

The repository does not specify a supported Node.js version. It also does not
include a production Cloudinary integration result in the codebase. Configure
MongoDB, `TOKEN_SECRET`, the allowed `FRONTEND_URL`, and Cloudinary before
using the corresponding runtime features.

The administrator hospital-creation route and approval workflow check the
private-reference format, but the code does not verify that a syntactically
valid reference corresponds to an existing Cloudinary asset.
