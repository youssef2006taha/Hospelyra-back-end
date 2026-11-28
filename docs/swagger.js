import swaggerJsdoc from "swagger-jsdoc";

const idParameter = (name, description) => ({
  name,
  in: "path",
  required: true,
  description,
  schema: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
  example: "507f1f77bcf86cd799439011",
});

const jsonBody = (schema, required = true) => ({
  required,
  content: {
    "application/json": { schema },
  },
});

const successResponse = (status, data, description, message) => ({
  [status]: {
    description,
    content: {
      "application/json": {
        schema: { type: "object" },
        example: message ? { success: true, message } : { success: true, data },
      },
    },
  },
});

const errorResponse = (status, description, message) => ({
  [status]: {
    description,
    ...(status === 429
      ? {
        headers: {
          "Retry-After": {
            description: "Seconds to wait before retrying login.",
            schema: { type: "string", pattern: "^[1-9][0-9]*$" },
          },
        },
      }
      : {}),
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/ErrorResponse" },
        example: { success: false, message },
      },
    },
  },
});

const operation = ({
  tag,
  summary,
  description,
  successStatus = 200,
  successData,
  successMessage,
  body,
  parameters = [],
  security = false,
  errors = [400, 401, 403, 404, 409, 500],
}) => ({
  tags: [tag],
  summary,
  description,
  ...(security ? { security: [{ BearerAuth: [] }] } : {}),
  ...(parameters.length ? { parameters } : {}),
  ...(body ? { requestBody: body } : {}),
  responses: {
    ...successResponse(successStatus, successData, "Successful response", successMessage),
    ...Object.fromEntries(errors.map((status) => {
      const descriptions = {
        400: ["Invalid request or identifier", "Invalid request"],
        401: ["Missing or invalid authentication", "Authentication required"],
        403: ["Role, tenant, feature, or document permission denied", "Insufficient permissions"],
        404: ["Resource not found", "Resource not found"],
        409: ["Conflicting state or duplicate resource", "Request conflicts with current state"],
        413: ["Request or uploaded file exceeds the size limit", "Request too large"],
        429: ["Login rate limit reached", "Too many login attempts"],
        500: ["Unexpected server error", "Internal server error"],
        502: ["Cloudinary upload or link-generation failure", "Document storage failed"],
        503: ["Document storage is not configured", "Document storage is not configured"],
      };
      const [descriptionText, message] = descriptions[status];
      return [status, errorResponse(status, descriptionText, message)[status]];
    })),
  },
});

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const emptyObject = { type: "object", additionalProperties: false };
const multipartFile = (field, multiple = false) => ({
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        type: "object",
        required: [field],
        properties: {
          [field]: multiple
            ? { type: "array", items: { type: "string", format: "binary" }, maxItems: 5 }
            : { type: "string", format: "binary" },
        },
      },
      ...(multiple ? { encoding: { [field]: { style: "form", explode: true } } } : {}),
    },
  },
});

const paths = {
  "/auth/platform/login": {
    post: operation({
      tag: "Authentication",
      summary: "Platform or hospital-account login",
      description: "Public, rate-limited login. Only active and verified platform accounts can log in; hospital accounts also need an approved hospital.",
      successData: {
        token: "eyJ...JWT",
        account: { _id: "507f1f77bcf86cd799439011", username: "Hospital", email: "office@example.org", role: "hospitalAccount", isVerified: true, isActive: true },
        hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "approved", country: "Example", city: "Example City" },
      },
      successStatus: 200,
      body: jsonBody(ref("PlatformLogin")),
      errors: [400, 401, 429, 500],
    }),
  },
  "/auth/platform/me": {
    get: operation({
      tag: "Authentication",
      summary: "Get current platform account",
      description: "Bearer JWT; platform roles are superAdmin, platformAdmin, and approved hospitalAccount.",
      security: true,
      successData: { account: { _id: "507f1f77bcf86cd799439011", username: "Platform user", email: "user@example.org", role: "platformAdmin", isVerified: true, isActive: true }, hospital: null },
    }),
  },
  "/auth/employee/login": {
    post: operation({
      tag: "Authentication",
      summary: "Employee login",
      description: "Public, rate-limited login for an active employee of an approved hospital.",
      successStatus: 200,
      successData: {
        token: "eyJ...JWT",
        account: { _id: "507f1f77bcf86cd799439011", name: "Example employee", email: "employee@example.org", phone: "555-0100", role: "doctor", hospitalId: "507f1f77bcf86cd799439012", isActive: true },
        hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "approved", country: "Example", city: "Example City" },
      },
      body: jsonBody(ref("EmployeeLogin")),
      errors: [400, 401, 429, 500],
    }),
  },
  "/auth/employee/me": {
    get: operation({
      tag: "Authentication",
      summary: "Get current employee",
      description: "Bearer JWT for an active employee at an approved hospital.",
      security: true,
      successData: { employee: { _id: "507f1f77bcf86cd799439011", name: "Example employee", email: "employee@example.org", phone: "555-0100", role: "doctor", hospitalId: "507f1f77bcf86cd799439012", isActive: true }, hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "approved", country: "Example", city: "Example City" } },
      errors: [401, 403, 500],
    }),
  },
  "/hospitals/signup": {
    post: operation({
      tag: "Hospital Onboarding",
      summary: "Register a pending hospital application",
      description: "Public signup. Does not accept document references. The returned documentUploadToken is a one-hour token restricted to that application's document routes.",
      successStatus: 201,
      successData: {
        account: { _id: "507f1f77bcf86cd799439011", username: "Example Hospital", email: "office@example.org", role: "hospitalAccount", isVerified: false, isActive: false },
        hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "pending", country: "Example", city: "Example City" },
        documentUploadToken: "eyJ...one-hour-document-token",
      },
      body: jsonBody(ref("HospitalSignup")),
      errors: [400, 409, 500],
    }),
  },
  "/hospitals/pending": {
    get: operation({
      tag: "Hospital Onboarding",
      summary: "List pending hospital applications",
      description: "Bearer JWT; superAdmin or platformAdmin. Includes embedded manager details and document references for review.",
      security: true,
      successData: { hospitals: [{ _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "pending", accountEmail: "office@example.org", manager: { name: "Manager", email: "manager@example.org", phone: "555-0100", nationalId: "ID-123", identityDocument: "cld:v1:image:png:...", ownershipDocuments: [] }, createdAt: "2026-01-01T12:00:00.000Z" }] },
      errors: [401, 403, 500],
    }),
  },
  "/hospitals/{id}/approve": {
    patch: operation({
      tag: "Hospital Onboarding",
      summary: "Approve a pending hospital",
      description: "Bearer JWT; superAdmin or platformAdmin. A private-format manager identity reference is required before approval.",
      security: true,
      parameters: [idParameter("id", "Hospital ID")],
      successData: { hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "approved", country: "Example", city: "Example City" } },
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/hospitals/{id}/reject": {
    patch: operation({
      tag: "Hospital Onboarding",
      summary: "Reject a pending hospital",
      description: "Bearer JWT; superAdmin or platformAdmin.",
      security: true,
      parameters: [idParameter("id", "Hospital ID")],
      successData: { hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "rejected", country: "Example", city: "Example City" } },
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/hospitals": {
    post: operation({
      tag: "Hospital Onboarding",
      summary: "Create a hospital for an existing account",
      description: "Bearer JWT; superAdmin or platformAdmin. Manager identity must match the private-reference format. This route does not upload documents.",
      security: true,
      successStatus: 201,
      successData: { hospital: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "pending", country: "Example", city: "Example City" } },
      body: jsonBody(ref("HospitalAdminCreate")),
      errors: [400, 401, 403, 409, 500, 503],
    }),
  },
  "/employees": {
    post: operation({
      tag: "Employee Management",
      summary: "Create an employee",
      description: "Bearer JWT; owning approved hospitalAccount with employeeManagement feature.",
      security: true,
      successStatus: 201,
      successData: { employee: { _id: "507f1f77bcf86cd799439013", name: "Employee", email: "employee@example.org", phone: "555-0100", role: "doctor", isActive: true, hospitalId: "507f1f77bcf86cd799439012", createdAt: "2026-01-01T12:00:00.000Z", updatedAt: "2026-01-01T12:00:00.000Z" } },
      body: jsonBody(ref("EmployeeCreate")),
      errors: [400, 401, 403, 409, 500],
    }),
    get: operation({
      tag: "Employee Management",
      summary: "List hospital employees",
      description: "Bearer JWT; owning approved hospitalAccount with employeeManagement feature.",
      security: true,
      successData: { employees: [{ _id: "507f1f77bcf86cd799439013", name: "Employee", email: "employee@example.org", phone: "555-0100", role: "doctor", isActive: true, hospitalId: "507f1f77bcf86cd799439012" }] },
      errors: [401, 403, 500],
    }),
  },
  "/employees/{id}": {
    get: operation({
      tag: "Employee Management",
      summary: "Get an employee",
      description: "Bearer JWT; owning approved hospitalAccount with employeeManagement feature. Tenant-scoped.",
      security: true,
      parameters: [idParameter("id", "Employee ID")],
      successData: { employee: { _id: "507f1f77bcf86cd799439013", name: "Employee", email: "employee@example.org", phone: "555-0100", role: "doctor", isActive: true, hospitalId: "507f1f77bcf86cd799439012" } },
    }),
    patch: operation({
      tag: "Employee Management",
      summary: "Update employee profile",
      description: "Bearer JWT; owning approved hospitalAccount with employeeManagement feature. At least one editable field is required.",
      security: true,
      parameters: [idParameter("id", "Employee ID")],
      successData: { employee: { _id: "507f1f77bcf86cd799439013", name: "Updated employee", email: "employee@example.org", role: "doctor", isActive: true, hospitalId: "507f1f77bcf86cd799439012" } },
      body: jsonBody(ref("EmployeeUpdate")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/employees/{id}/status": {
    patch: operation({
      tag: "Employee Management",
      summary: "Activate or deactivate employee",
      description: "Bearer JWT; owning approved hospitalAccount with employeeManagement feature.",
      security: true,
      parameters: [idParameter("id", "Employee ID")],
      successData: { employee: { _id: "507f1f77bcf86cd799439013", name: "Employee", email: "employee@example.org", role: "doctor", isActive: false, hospitalId: "507f1f77bcf86cd799439012" } },
      body: jsonBody(ref("EmployeeStatus")),
    }),
  },
  "/patients": {
    post: operation({
      tag: "Patient Management",
      summary: "Create a patient",
      description: "Bearer JWT; any active employee role with patientManagement feature. Guardian identity is uploaded separately; guardian details are embedded, not accounts.",
      security: true,
      successStatus: 201,
      successData: { patient: { _id: "507f1f77bcf86cd799439014", name: "Patient", email: "patient@example.org", phone: "555-0101", guardianName: "Guardian", guardianPhone: "555-0102", guardianRelationship: "Parent", createdAt: "2026-01-01T12:00:00.000Z" } },
      body: jsonBody(ref("PatientCreate")),
      errors: [400, 401, 403, 409, 500],
    }),
    get: operation({
      tag: "Patient Management",
      summary: "List patients",
      description: "Bearer JWT; any active employee role with patientManagement feature. Results are hospital-scoped.",
      security: true,
      parameters: [
        { name: "search", in: "query", schema: { type: "string", maxLength: 256 }, description: "Search name or phone." },
        { name: "gender", in: "query", schema: { type: "string", enum: ["male", "female"] } },
      ],
      successData: { patients: [{ _id: "507f1f77bcf86cd799439014", name: "Patient", email: "patient@example.org", phone: "555-0101", gender: "female", address: "Street", avatar: "avatar-url", createdAt: "2026-01-01T12:00:00.000Z", updatedAt: "2026-01-01T12:00:00.000Z" }] },
      errors: [400, 401, 403, 500],
    }),
  },
  "/patients/{id}": {
    get: operation({
      tag: "Patient Management",
      summary: "Get patient details",
      description: "Bearer JWT; any active employee role with patientManagement feature. Guardian identity reference is included only for admin and supervisor when present.",
      security: true,
      parameters: [idParameter("id", "Patient ID")],
      successData: { patient: { _id: "507f1f77bcf86cd799439014", name: "Patient", email: "patient@example.org", phone: "555-0101", guardianName: "Guardian", guardianPhone: "555-0102", guardianRelationship: "Parent", address: "Street", createdAt: "2026-01-01T12:00:00.000Z", updatedAt: "2026-01-01T12:00:00.000Z" } },
    }),
    patch: operation({
      tag: "Patient Management",
      summary: "Update patient fields",
      description: "Bearer JWT; any active employee role with patientManagement feature. guardianIdImage and hospitalId are not editable here.",
      security: true,
      parameters: [idParameter("id", "Patient ID")],
      successData: { patient: { _id: "507f1f77bcf86cd799439014", name: "Updated patient", phone: "555-0101", guardianName: "Guardian", guardianPhone: "555-0102", guardianRelationship: "Parent" } },
      body: jsonBody(ref("PatientUpdate")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/sessions": {
    post: operation({
      tag: "Sessions",
      summary: "Create a requested session",
      description: "Bearer JWT; active employee with sessionManagement feature. Patient must belong to the hospital. Doctors can only assign themselves; medicalNotes is restricted.",
      security: true,
      successStatus: 201,
      successData: { session: { _id: "507f1f77bcf86cd799439015", patient: { _id: "507f1f77bcf86cd799439014", name: "Patient", phone: "555-0101" }, doctor: null, createdBy: { _id: "507f1f77bcf86cd799439013", name: "Employee", role: "admin" }, reviewedBy: null, date: "2026-01-05T10:00:00.000Z", type: "offline", serviceType: "consultation", status: "requested", meetingLink: null, notes: "", medicalNotes: "" } },
      body: jsonBody(ref("SessionCreate")),
      errors: [400, 401, 403, 404, 500],
    }),
    get: operation({
      tag: "Sessions",
      summary: "List hospital sessions",
      description: "Bearer JWT; active employee with sessionManagement feature. Doctors see assigned sessions only. List responses omit medicalNotes.",
      security: true,
      parameters: [
        { name: "status", in: "query", schema: { type: "string", enum: ["requested", "approved", "rejected", "completed", "cancelled"] } },
        { name: "type", in: "query", schema: { type: "string", enum: ["online", "offline"] } },
        { name: "serviceType", in: "query", schema: { type: "string", enum: ["consultation", "treatment", "followUp"] } },
        { name: "patientId", in: "query", schema: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } },
        { name: "doctorId", in: "query", schema: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } },
        { name: "from", in: "query", schema: { type: "string", format: "date-time" } },
        { name: "to", in: "query", schema: { type: "string", format: "date-time" } },
      ],
      successData: { sessions: [{ _id: "507f1f77bcf86cd799439015", patient: { _id: "507f1f77bcf86cd799439014", name: "Patient", phone: "555-0101" }, doctor: null, status: "requested", type: "offline", serviceType: "consultation", date: "2026-01-05T10:00:00.000Z" }] },
      errors: [400, 401, 403, 500],
    }),
  },
  "/sessions/{id}": {
    get: operation({
      tag: "Sessions",
      summary: "Get session details",
      description: "Bearer JWT; active employee with sessionManagement feature. Doctor access is limited to assigned sessions. Medical notes are not exposed to receptionists.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", patient: { _id: "507f1f77bcf86cd799439014", name: "Patient", phone: "555-0101" }, doctor: { _id: "507f1f77bcf86cd799439013", name: "Doctor", role: "doctor" }, createdBy: null, reviewedBy: null, status: "approved", type: "offline", serviceType: "consultation", date: "2026-01-05T10:00:00.000Z", notes: "", medicalNotes: "" } },
    }),
    patch: operation({
      tag: "Sessions",
      summary: "Update a requested session",
      description: "Bearer JWT; active employee with sessionManagement feature. Only requested sessions can be edited. medicalNotes is role-restricted.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", status: "requested", type: "online", serviceType: "consultation", notes: "" } },
      body: jsonBody(ref("SessionUpdate")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/sessions/{id}/approve": {
    patch: operation({
      tag: "Sessions",
      summary: "Approve and assign a requested session",
      description: "Bearer JWT; hospital admin or supervisor. Requires an active doctor in the same hospital.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", doctor: { _id: "507f1f77bcf86cd799439013", name: "Doctor", role: "doctor" }, status: "approved", type: "offline", date: "2026-01-05T10:00:00.000Z" } },
      body: jsonBody(ref("SessionApprove")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/sessions/{id}/reject": {
    patch: operation({
      tag: "Sessions",
      summary: "Reject a requested session",
      description: "Bearer JWT; hospital admin or supervisor. Request body must be an empty JSON object.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", status: "rejected" } },
      body: jsonBody(ref("EmptyObject")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/sessions/{id}/complete": {
    patch: operation({
      tag: "Sessions",
      summary: "Complete an approved session",
      description: "Bearer JWT; assigned doctor, hospital admin, or supervisor. Request body must be an empty JSON object.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", status: "completed" } },
      body: jsonBody(ref("EmptyObject")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/sessions/{id}/cancel": {
    patch: operation({
      tag: "Sessions",
      summary: "Cancel a requested or approved session",
      description: "Bearer JWT; session creator, assigned doctor, hospital admin, or supervisor. Request body must be an empty JSON object.",
      security: true,
      parameters: [idParameter("id", "Session ID")],
      successData: { session: { _id: "507f1f77bcf86cd799439015", status: "cancelled" } },
      body: jsonBody(ref("EmptyObject")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/plans": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "List active plans",
      description: "Public endpoint.",
      successData: { plans: [{ _id: "507f1f77bcf86cd799439016", name: "Basic", description: "", price: 10, duration: 1, durationUnit: "month", isFree: false, features: ["patientManagement"], isActive: true }] },
      errors: [500],
    }),
    post: operation({
      tag: "Plans & Subscriptions",
      summary: "Create a plan",
      description: "Bearer JWT; superAdmin or platformAdmin. Free plans must cost zero; paid plans must have a positive price.",
      security: true,
      successStatus: 201,
      successData: { plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", description: "", price: 10, duration: 1, durationUnit: "month", isFree: false, features: ["patientManagement"], isActive: true } },
      body: jsonBody(ref("PlanCreate")),
      errors: [400, 401, 403, 409, 500],
    }),
  },
  "/plans/{id}": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "Get an active plan",
      description: "Public endpoint; inactive plans are not returned.",
      parameters: [idParameter("id", "Plan ID")],
      successData: { plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", description: "", price: 10, duration: 1, durationUnit: "month", isFree: false, features: ["patientManagement"], isActive: true } },
      errors: [400, 404, 500],
    }),
    patch: operation({
      tag: "Plans & Subscriptions",
      summary: "Update plan fields",
      description: "Bearer JWT; superAdmin or platformAdmin. At least one plan field is required; pricing and feature rules are enforced.",
      security: true,
      parameters: [idParameter("id", "Plan ID")],
      successData: { plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", description: "", price: 10, duration: 1, durationUnit: "month", isFree: false, features: ["patientManagement"], isActive: true } },
      body: jsonBody(ref("PlanUpdate")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
    delete: operation({
      tag: "Plans & Subscriptions",
      summary: "Delete a plan",
      description: "Bearer JWT; superAdmin or platformAdmin. Plans referenced by subscription history cannot be deleted.",
      security: true,
      parameters: [idParameter("id", "Plan ID")],
      successMessage: "Plan deleted",
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/plans/admin": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "List all plans",
      description: "Bearer JWT; superAdmin or platformAdmin. Includes inactive plans.",
      security: true,
      successData: { plans: [{ _id: "507f1f77bcf86cd799439016", name: "Basic", price: 10, duration: 1, durationUnit: "month", isFree: false, features: [], isActive: false }] },
      errors: [401, 403, 500],
    }),
  },
  "/plans/admin/{id}": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "Get any plan",
      description: "Bearer JWT; superAdmin or platformAdmin. Includes inactive plans.",
      security: true,
      parameters: [idParameter("id", "Plan ID")],
      successData: { plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", price: 10, duration: 1, durationUnit: "month", isFree: false, features: [], isActive: false } },
    }),
  },
  "/plans/{id}/status": {
    patch: operation({
      tag: "Plans & Subscriptions",
      summary: "Set plan active status",
      description: "Bearer JWT; superAdmin or platformAdmin.",
      security: true,
      parameters: [idParameter("id", "Plan ID")],
      successData: { plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", isActive: true } },
      body: jsonBody(ref("PlanStatus")),
      errors: [400, 401, 403, 404, 500],
    }),
  },
  "/features": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "List registered plan features",
      description: "Public endpoint.",
      successData: { features: [{ key: "employeeManagement", displayName: "Employee Management", description: "Create and manage hospital employees." }] },
      errors: [500],
    }),
  },
  "/subscriptions": {
    post: operation({
      tag: "Plans & Subscriptions",
      summary: "Subscribe hospital to a plan",
      description: "Bearer JWT; approved hospitalAccount. Starts the subscription immediately; no payment-provider checkout is implemented here.",
      security: true,
      successStatus: 201,
      successData: { subscription: { _id: "507f1f77bcf86cd799439017", hospitalId: "507f1f77bcf86cd799439012", planId: "507f1f77bcf86cd799439016", status: "active", startDate: "2026-01-01T12:00:00.000Z", endDate: "2026-02-01T12:00:00.000Z" } },
      body: jsonBody(ref("SubscriptionCreate")),
      errors: [400, 401, 403, 404, 409, 500],
    }),
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "List subscriptions",
      description: "Bearer JWT; superAdmin or platformAdmin.",
      security: true,
      successData: { subscriptions: [{ _id: "507f1f77bcf86cd799439017", hospitalId: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital", hospitalCode: "HSP-A7F29C81D4B6", status: "approved" }, planId: { _id: "507f1f77bcf86cd799439016", name: "Basic" }, status: "active", startDate: "2026-01-01T12:00:00.000Z", endDate: "2026-02-01T12:00:00.000Z" }] },
      errors: [401, 403, 500],
    }),
  },
  "/subscriptions/me": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "Get current hospital subscription",
      description: "Bearer JWT; approved hospitalAccount.",
      security: true,
      successData: { subscription: { _id: "507f1f77bcf86cd799439017", hospitalId: "507f1f77bcf86cd799439012", planId: { _id: "507f1f77bcf86cd799439016", name: "Basic", isActive: true, features: ["patientManagement"] }, status: "active", startDate: "2026-01-01T12:00:00.000Z", endDate: "2026-02-01T12:00:00.000Z" } },
      errors: [401, 403, 404, 500],
    }),
  },
  "/subscriptions/{id}": {
    get: operation({
      tag: "Plans & Subscriptions",
      summary: "Get subscription",
      description: "Bearer JWT; superAdmin or platformAdmin.",
      security: true,
      parameters: [idParameter("id", "Subscription ID")],
      successData: { subscription: { _id: "507f1f77bcf86cd799439017", hospitalId: { _id: "507f1f77bcf86cd799439012", name: "Example Hospital" }, planId: { _id: "507f1f77bcf86cd799439016", name: "Basic" }, status: "active", startDate: "2026-01-01T12:00:00.000Z", endDate: "2026-02-01T12:00:00.000Z" } },
    }),
  },
  "/subscriptions/{id}/activate": {
    patch: operation({
      tag: "Plans & Subscriptions",
      summary: "Activate pending subscription",
      description: "Bearer JWT; superAdmin or platformAdmin. No request body. Subscription dates must be valid, current, and not expired; its plan must be active.",
      security: true,
      parameters: [idParameter("id", "Subscription ID")],
      successData: { subscription: { _id: "507f1f77bcf86cd799439017", status: "active", startDate: "2026-01-01T12:00:00.000Z", endDate: "2026-02-01T12:00:00.000Z" } },
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/subscriptions/{id}/cancel": {
    patch: operation({
      tag: "Plans & Subscriptions",
      summary: "Cancel subscription",
      description: "Bearer JWT; superAdmin or platformAdmin. No request body. Only pending or active subscriptions can be cancelled.",
      security: true,
      parameters: [idParameter("id", "Subscription ID")],
      successData: { subscription: { _id: "507f1f77bcf86cd799439017", status: "cancelled" } },
      errors: [400, 401, 403, 404, 409, 500],
    }),
  },
  "/documents/applications/me/manager-identity": {
    post: operation({
      tag: "Documents",
      summary: "Upload applicant manager identity",
      description: "Bearer documentUploadToken from hospital signup; pending application only. One file, multipart field `file`.",
      security: true,
      successData: { documentUploaded: true },
      body: multipartFile("file"),
      errors: [400, 401, 403, 413, 500, 502, 503],
    }),
    get: operation({
      tag: "Documents",
      summary: "Get applicant manager identity link",
      description: "Bearer documentUploadToken from hospital signup; returns a short-lived private download URL.",
      security: true,
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/applications/me/ownership": {
    post: operation({
      tag: "Documents",
      summary: "Upload applicant ownership documents",
      description: "Bearer documentUploadToken from hospital signup; pending application only. Repeat multipart field `files`, up to five files per request and ten total.",
      security: true,
      successData: { documentUploaded: true },
      body: multipartFile("files", true),
      errors: [400, 401, 403, 413, 500, 502, 503],
    }),
  },
  "/documents/applications/me/ownership/{index}": {
    get: operation({
      tag: "Documents",
      summary: "Get applicant ownership document link",
      description: "Bearer documentUploadToken from signup. Index is zero-based; returns a short-lived private download URL.",
      security: true,
      parameters: [{ name: "index", in: "path", required: true, schema: { type: "integer", minimum: 0 }, example: 0 }],
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [400, 401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/hospitals/me/manager-identity": {
    post: operation({
      tag: "Documents",
      summary: "Upload or replace hospital manager identity",
      description: "Bearer JWT; owning approved hospitalAccount. One multipart file in field `file`.",
      security: true,
      successData: { documentReference: "cld:v1:image:png:..." },
      body: multipartFile("file"),
      errors: [400, 401, 403, 413, 500, 502, 503],
    }),
    get: operation({
      tag: "Documents",
      summary: "Get hospital manager identity link",
      description: "Bearer JWT; owning approved hospitalAccount. Returns a short-lived private download URL.",
      security: true,
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/hospitals/me/ownership": {
    post: operation({
      tag: "Documents",
      summary: "Append hospital ownership documents",
      description: "Bearer JWT; owning approved hospitalAccount. Repeat multipart field `files`; max five per request and ten total.",
      security: true,
      successData: { documentReferences: ["cld:v1:raw:pdf:..."] },
      body: multipartFile("files", true),
      errors: [400, 401, 403, 413, 500, 502, 503],
    }),
  },
  "/documents/hospitals/me/ownership/{index}": {
    get: operation({
      tag: "Documents",
      summary: "Get hospital ownership document link",
      description: "Bearer JWT; owning approved hospitalAccount. Index is zero-based.",
      security: true,
      parameters: [{ name: "index", in: "path", required: true, schema: { type: "integer", minimum: 0 }, example: 0 }],
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [400, 401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/hospitals/{id}/manager-identity": {
    get: operation({
      tag: "Documents",
      summary: "Get pending hospital manager identity link",
      description: "Bearer JWT; superAdmin or platformAdmin. Hospital must still be pending.",
      security: true,
      parameters: [idParameter("id", "Hospital ID")],
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [400, 401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/hospitals/{id}/ownership/{index}": {
    get: operation({
      tag: "Documents",
      summary: "Get pending hospital ownership document link",
      description: "Bearer JWT; superAdmin or platformAdmin. Hospital must still be pending; index is zero-based.",
      security: true,
      parameters: [
        idParameter("id", "Hospital ID"),
        { name: "index", in: "path", required: true, schema: { type: "integer", minimum: 0 }, example: 0 },
      ],
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [400, 401, 403, 404, 500, 502, 503],
    }),
  },
  "/documents/patients/{id}/guardian-identity": {
    post: operation({
      tag: "Documents",
      summary: "Upload or replace patient guardian identity",
      description: "Bearer JWT; active hospital admin or supervisor with patientManagement feature. Tenant-scoped to employee's hospital. One multipart file in field `file`.",
      security: true,
      parameters: [idParameter("id", "Patient ID")],
      successData: { documentReference: "cld:v1:raw:pdf:..." },
      body: multipartFile("file"),
      errors: [400, 401, 403, 404, 413, 500, 502, 503],
    }),
    get: operation({
      tag: "Documents",
      summary: "Get patient guardian identity link",
      description: "Bearer JWT; active hospital admin or supervisor with patientManagement feature. Tenant-scoped; returns a short-lived private download URL.",
      security: true,
      parameters: [idParameter("id", "Patient ID")],
      successData: { url: "https://private.example.test/expiring-document-link" },
      errors: [400, 401, 403, 404, 500, 502, 503],
    }),
  },
  "/dashboard/hospital": {
    get: operation({
      tag: "Dashboards",
      summary: "Get hospital dashboard",
      description: "Bearer JWT; approved hospitalAccount, or employee admin/supervisor in that hospital. Dashboard sections depend on active subscription features.",
      security: true,
      successData: { featureAccess: { employeeManagement: true, patientManagement: true, sessionManagement: true }, employees: { total: 3, active: 3, doctors: 1 }, patients: { total: 10, recent: [] }, sessions: { byStatus: { requested: 1, approved: 2, rejected: 0, completed: 3, cancelled: 0 }, byType: { online: 1, offline: 2 }, byServiceType: { consultation: 3, treatment: 1, followUp: 0 }, upcomingApproved: [], recent: [] }, subscription: { status: "active", plan: { _id: "507f1f77bcf86cd799439016", name: "Basic", features: ["patientManagement"], isActive: true }, endDate: "2026-02-01T12:00:00.000Z" } },
      errors: [401, 403, 500],
    }),
  },
  "/dashboard/platform": {
    get: operation({
      tag: "Dashboards",
      summary: "Get platform dashboard",
      description: "Bearer JWT; superAdmin or platformAdmin.",
      security: true,
      successData: { hospitals: { total: 10, byStatus: { pending: 2, approved: 7, rejected: 1 }, pendingApplications: { total: 2, items: [] } }, subscriptions: { byStatus: { pending: 0, active: 5, expired: 1, cancelled: 2 } }, plans: { active: 3 }, patients: { total: 50 }, employees: { total: 20 }, sessions: { byStatus: { requested: 2, approved: 3, rejected: 0, completed: 10, cancelled: 1 } } },
      errors: [401, 403, 500],
    }),
  },
};

const definition = {
  openapi: "3.0.3",
  info: {
    title: "Hospelyra Backend API",
    version: "1.0.0",
    description: "API documentation generated from the current Hospelyra backend routes and validators. Document-upload operations require configured Cloudinary credentials.",
  },
  servers: [
    { url: "/api", description: "Current host" },
    { url: "http://localhost:3000/api", description: "Local backend (default port)" },
  ],
  tags: [
    { name: "Authentication" },
    { name: "Hospital Onboarding" },
    { name: "Employee Management" },
    { name: "Patient Management" },
    { name: "Sessions" },
    { name: "Plans & Subscriptions" },
    { name: "Documents" },
    { name: "Dashboards" },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Use `Bearer <JWT>`. Applicant document-upload tokens are also sent as Bearer tokens but are restricted to applicant document endpoints.",
      },
    },
    schemas: {
      ErrorResponse: {
        type: "object",
        required: ["success", "message"],
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string", example: "Invalid request" },
          code: {
            type: "string",
            description: "Present on feature-access denials, such as FEATURE_NOT_INCLUDED or SUBSCRIPTION_REQUIRED.",
          },
          errors: {
            type: "array",
            items: {
              type: "object",
              properties: {
                field: { type: "string", example: "email" },
                message: { type: "string", example: "\"email\" must be a valid email" },
              },
            },
          },
        },
      },
      PlatformLogin: {
        type: "object",
        additionalProperties: false,
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 1, maxLength: 128 },
        },
      },
      EmployeeLogin: {
        type: "object",
        additionalProperties: false,
        required: ["hospitalCode", "email", "password"],
        properties: {
          hospitalCode: { type: "string", pattern: "^HSP-[A-F0-9]{12}$" },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 1, maxLength: 128 },
        },
      },
      HospitalSignup: {
        type: "object",
        additionalProperties: false,
        required: ["account", "hospital", "manager"],
        properties: {
          account: {
            type: "object",
            additionalProperties: false,
            required: ["username", "email", "password"],
            properties: {
              username: { type: "string", minLength: 1, maxLength: 120 },
              email: { type: "string", format: "email" },
              password: { type: "string", minLength: 8, maxLength: 128, description: "Must include uppercase, lowercase, a digit, and one of !@#$%^&*." },
            },
          },
          hospital: {
            type: "object",
            additionalProperties: false,
            required: ["name", "country", "city", "street", "phone"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 160 },
              country: { type: "string", minLength: 1, maxLength: 120 },
              city: { type: "string", minLength: 1, maxLength: 120 },
              street: { type: "string", minLength: 1, maxLength: 200 },
              phone: { type: "string", minLength: 1, maxLength: 40 },
              email: { type: "string", format: "email", maxLength: 254 },
            },
          },
          manager: {
            type: "object",
            additionalProperties: false,
            required: ["name", "email", "phone", "nationalId"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 120 },
              email: { type: "string", format: "email", maxLength: 254 },
              phone: { type: "string", minLength: 1, maxLength: 40 },
              nationalId: { type: "string", minLength: 1, maxLength: 100 },
            },
          },
        },
      },
      HospitalAdminCreate: {
        type: "object",
        additionalProperties: false,
        required: ["name", "userId", "manager"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 160 },
          userId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          country: { type: "string", maxLength: 120 },
          city: { type: "string", maxLength: 120 },
          street: { type: "string", maxLength: 200 },
          phone: { type: "string", maxLength: 40 },
          email: { type: "string", format: "email", maxLength: 254 },
          manager: {
            type: "object",
            required: ["name", "email", "phone", "nationalId", "identityDocument"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 120 },
              email: { type: "string", format: "email", maxLength: 254 },
              phone: { type: "string", minLength: 1, maxLength: 40 },
              nationalId: { type: "string", minLength: 1, maxLength: 100 },
              identityDocument: { type: "string", pattern: "^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+" },
              ownershipDocuments: { type: "array", items: { type: "string", pattern: "^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+" } },
            },
            additionalProperties: false,
          },
        },
      },
      EmployeeCreate: {
        type: "object",
        additionalProperties: false,
        required: ["name", "email", "password", "role"],
        properties: {
          name: { type: "string", minLength: 1 },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 8, maxLength: 128, description: "Must include uppercase, lowercase, a digit, and a special character." },
          phone: { type: "string" },
          role: { type: "string", enum: ["admin", "supervisor", "receptionist", "doctor"] },
        },
      },
      EmployeeUpdate: {
        type: "object",
        minProperties: 1,
        additionalProperties: false,
        properties: {
          name: { type: "string", minLength: 1 },
          email: { type: "string", format: "email" },
          phone: { type: "string" },
          role: { type: "string", enum: ["admin", "supervisor", "receptionist", "doctor"] },
        },
      },
      EmployeeStatus: {
        type: "object",
        additionalProperties: false,
        required: ["isActive"],
        properties: { isActive: { type: "boolean" } },
      },
      PatientCreate: {
        type: "object",
        additionalProperties: false,
        required: ["name", "phone", "guardianName", "guardianPhone", "guardianRelationship"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 120 },
          email: { type: "string", format: "email", description: "May be an empty string." },
          phone: { type: "string", minLength: 1 },
          dateOfBirth: { type: "string", description: "Date accepted by Joi date validation; typically sent as an ISO date string." },
          gender: { type: "string", enum: ["male", "female"] },
          guardianName: { type: "string", minLength: 1 },
          guardianPhone: { type: "string", minLength: 1 },
          guardianRelationship: { type: "string", minLength: 1, maxLength: 80 },
          address: { type: "string" },
        },
      },
      PatientUpdate: {
        type: "object",
        minProperties: 1,
        additionalProperties: false,
        properties: {
          name: { type: "string", minLength: 1, maxLength: 120 },
          email: { type: "string", format: "email" },
          phone: { type: "string", minLength: 1 },
          dateOfBirth: { type: "string", description: "Date accepted by Joi date validation; typically sent as an ISO date string." },
          gender: { type: "string", enum: ["male", "female"] },
          guardianName: { type: "string", minLength: 1 },
          guardianPhone: { type: "string", minLength: 1 },
          guardianRelationship: { type: "string", minLength: 1, maxLength: 80 },
          address: { type: "string" },
        },
      },
      SessionCreate: {
        type: "object",
        additionalProperties: false,
        required: ["patientId"],
        properties: {
          patientId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          doctorId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          date: { type: "string", format: "date-time" },
          type: { type: "string", enum: ["online", "offline"] },
          serviceType: { type: "string", enum: ["consultation", "treatment", "followUp"], default: "consultation" },
          meetingLink: { type: "string", format: "uri" },
          notes: { type: "string", maxLength: 5000 },
          medicalNotes: { type: "string", maxLength: 20000 },
        },
      },
      SessionUpdate: {
        type: "object",
        minProperties: 1,
        additionalProperties: false,
        properties: {
          patientId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          doctorId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          date: { type: "string", format: "date-time" },
          type: { type: "string", enum: ["online", "offline"] },
          serviceType: { type: "string", enum: ["consultation", "treatment", "followUp"] },
          meetingLink: { type: "string", format: "uri", description: "An empty string is also allowed." },
          notes: { type: "string", maxLength: 5000 },
          medicalNotes: { type: "string", maxLength: 20000 },
        },
      },
      SessionApprove: {
        type: "object",
        additionalProperties: false,
        required: ["doctorId", "date", "type"],
        properties: {
          doctorId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          date: { type: "string", format: "date-time" },
          type: { type: "string", enum: ["online", "offline"] },
        },
      },
      EmptyObject: emptyObject,
      PlanCreate: {
        type: "object",
        additionalProperties: false,
        required: ["name", "price", "duration", "durationUnit"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 160 },
          description: { type: "string", maxLength: 2000, default: "" },
          price: { type: "number", minimum: 0 },
          duration: { type: "integer", minimum: 1 },
          durationUnit: { type: "string", enum: ["day", "month", "year"] },
          isFree: { type: "boolean", default: false },
          features: { type: "array", uniqueItems: true, items: { type: "string", enum: ["employeeManagement", "patientManagement", "sessionManagement"] }, default: [] },
          isActive: { type: "boolean", default: true },
        },
      },
      PlanUpdate: {
        type: "object",
        minProperties: 1,
        additionalProperties: false,
        properties: {
          name: { type: "string", minLength: 1, maxLength: 160 },
          description: { type: "string", maxLength: 2000 },
          price: { type: "number", minimum: 0 },
          duration: { type: "integer", minimum: 1 },
          durationUnit: { type: "string", enum: ["day", "month", "year"] },
          isFree: { type: "boolean" },
          features: { type: "array", uniqueItems: true, items: { type: "string", enum: ["employeeManagement", "patientManagement", "sessionManagement"] } },
          isActive: { type: "boolean" },
        },
      },
      PlanStatus: {
        type: "object",
        additionalProperties: false,
        required: ["isActive"],
        properties: { isActive: { type: "boolean" } },
      },
      SubscriptionCreate: {
        type: "object",
        additionalProperties: false,
        required: ["planId"],
        properties: { planId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } },
      },
    },
  },
  paths,
};

export default swaggerJsdoc({
  definition,
  apis: [],
  failOnErrors: true,
});
