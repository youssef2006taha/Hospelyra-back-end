import mongoose from "mongoose";
import Session from "../models/Session.model.js";
import Patient from "../models/Patient.model.js";
import Employee from "../models/Employee.model.js";
import AppError from "../utils/AppError.js";
import { EMPLOYEE_ROLES } from "../middleware/authorization.js";

const sessionFields = [
  "hospitalId", "patientId", "createdBy", "reviewedBy", "doctorId",
  "date", "type", "serviceType", "status", "meetingLink", "notes",
  "medicalNotes", "createdAt", "updatedAt",
].join(" ");
const editableSessionFields = new Set([
  "patientId", "doctorId", "date", "type", "serviceType", "meetingLink",
  "notes", "medicalNotes",
]);
const supervisoryRoles = new Set(["admin", "supervisor"]);
const medicalNotesRoles = new Set(["admin", "supervisor", "doctor"]);
const sessionStatuses = new Set(["requested", "approved", "rejected", "completed", "cancelled"]);
const sessionTypes = new Set(["online", "offline"]);
const serviceTypes = new Set(["consultation", "treatment", "followUp"]);
const sessionFilterFields = new Set([
  "status", "type", "serviceType", "patientId", "doctorId", "from", "to",
]);

const requireEmployee = (employee) => {
  if (
    !employee?._id
    || !EMPLOYEE_ROLES.includes(employee.role)
    || employee.isActive !== true
    || !employee.hospitalId
    || !mongoose.isObjectIdOrHexString(employee.hospitalId)
  ) {
    throw new AppError(403, "A verified employee context is required");
  }
  return {
    employeeId: employee._id,
    hospitalId: employee.hospitalId,
    role: employee.role,
  };
};

const validateObjectId = (id, label) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
};

const validateSessionUpdates = (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new AppError(400, "Invalid session update");
  }
  const fields = Reflect.ownKeys(data);
  if (fields.length === 0) {
    throw new AppError(400, "At least one session field must be provided");
  }
  if (fields.some((field) => (
    typeof field !== "string" || !editableSessionFields.has(field)
  ))) {
    throw new AppError(400, "Session update contains unsupported or protected fields");
  }
  return Object.fromEntries(fields.map((field) => [field, data[field]]));
};

const validateSessionFilters = (filters) => {
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    throw new AppError(400, "Invalid session filters");
  }
  if (Object.keys(filters).some((field) => !sessionFilterFields.has(field))) {
    throw new AppError(400, "Session filters contain unsupported fields");
  }
  if (filters.status && !sessionStatuses.has(filters.status)) {
    throw new AppError(400, "Invalid session status filter");
  }
  if (filters.type && !sessionTypes.has(filters.type)) {
    throw new AppError(400, "Invalid session type filter");
  }
  if (filters.serviceType && !serviceTypes.has(filters.serviceType)) {
    throw new AppError(400, "Invalid service type filter");
  }
  for (const field of ["patientId", "doctorId"]) {
    if (filters[field] !== undefined) validateObjectId(filters[field], field);
  }

  const parsed = { ...filters };
  for (const field of ["from", "to"]) {
    if (parsed[field] !== undefined) {
      parsed[field] = parsed[field] instanceof Date
        ? parsed[field]
        : new Date(parsed[field]);
      if (Number.isNaN(parsed[field].getTime())) {
        throw new AppError(400, `Invalid ${field} date filter`);
      }
    }
  }
  if (parsed.from && parsed.to && parsed.from > parsed.to) {
    throw new AppError(400, '"from" must be earlier than or equal to "to"');
  }
  return parsed;
};

const validatePatientReference = async (patientId, hospitalId) => {
  validateObjectId(patientId, "patient ID");
  const patient = await Patient.findOne({ _id: patientId, hospitalId }).select("_id");
  if (!patient) {
    throw new AppError(404, "Patient not found");
  }
};

const validateDoctorReference = async (doctorId, hospitalId) => {
  validateObjectId(doctorId, "doctor ID");
  const doctor = await Employee.findOne({
    _id: doctorId,
    hospitalId,
    role: "doctor",
    isActive: true,
  }).select("_id");
  if (!doctor) {
    throw new AppError(404, "Active doctor not found in this hospital");
  }
};

const sessionProjection = (includeMedicalNotes) => (
  sessionFields.split(" ").filter((field) => (
    includeMedicalNotes || field !== "medicalNotes"
  )).join(" ")
);

const populateSession = (query) => query
  .populate({ path: "patientId", select: "name phone" })
  .populate({ path: "doctorId", select: "name role" })
  .populate({ path: "createdBy", select: "name role" })
  .populate({ path: "reviewedBy", select: "name role" });

const sessionDetailQuery = (filter, includeMedicalNotes) => populateSession(
  Session.findOne(filter).select(sessionProjection(includeMedicalNotes))
);

const sessionListQuery = (filter) => populateSession(
  Session.find(filter).select(sessionProjection(false))
);

const canAccessSession = (employee, session) => (
  employee.role !== "doctor"
  || String(session.doctorId?._id || session.doctorId) === String(employee._id)
);

const assertSessionAccess = (employee, session) => {
  if (!canAccessSession(employee, session)) {
    throw new AppError(404, "Session not found");
  }
};

const assertMedicalNotesPermission = (employee, session) => {
  if (!medicalNotesRoles.has(employee.role)) {
    throw new AppError(403, "Insufficient permissions to access medical notes");
  }
  if (
    employee.role === "doctor"
    && String(session.doctorId?._id || session.doctorId) !== String(employee._id)
  ) {
    throw new AppError(403, "Medical notes are available only for assigned sessions");
  }
};

const validateReferences = async (updates, hospitalId) => {
  if (updates.patientId !== undefined) {
    await validatePatientReference(updates.patientId, hospitalId);
  }
  if (updates.doctorId !== undefined) {
    await validateDoctorReference(updates.doctorId, hospitalId);
  }
};

const requireRequestedSession = async (sessionId, hospitalId) => {
  validateObjectId(sessionId, "session ID");
  const session = await Session.findOne({
    _id: sessionId,
    hospitalId,
  }).select(sessionFields);
  if (!session) {
    throw new AppError(404, "Session not found");
  }
  if (session.status !== "requested") {
    throw new AppError(409, "Only requested sessions can be reviewed");
  }
  return session;
};

export const createSession = async (employee, data) => {
  const context = requireEmployee(employee);
  await validatePatientReference(data.patientId, context.hospitalId);
  if (data.doctorId) {
    await validateDoctorReference(data.doctorId, context.hospitalId);
  }
  if (
    context.role === "doctor"
    && data.doctorId
    && String(data.doctorId) !== String(context.employeeId)
  ) {
    throw new AppError(403, "Doctors may only assign sessions to themselves");
  }
  if (
    Object.hasOwn(data, "medicalNotes")
    && (
      !medicalNotesRoles.has(context.role)
      || (
        context.role === "doctor"
        && String(data.doctorId) !== String(context.employeeId)
      )
    )
  ) {
    throw new AppError(403, "Insufficient permissions to set medical notes");
  }

  const session = new Session({
    hospitalId: context.hospitalId,
    patientId: data.patientId,
    createdBy: context.employeeId,
    doctorId: data.doctorId,
    date: data.date,
    type: data.type,
    serviceType: data.serviceType,
    meetingLink: data.meetingLink,
    notes: data.notes,
    medicalNotes: data.medicalNotes,
    status: "requested",
  });
  await session.save();
  return session;
};

export const listSessions = async (employee, filters = {}) => {
  const context = requireEmployee(employee);
  filters = validateSessionFilters(filters);
  const query = { hospitalId: context.hospitalId };
  for (const field of ["status", "type", "serviceType", "patientId", "doctorId"]) {
    if (filters[field]) query[field] = filters[field];
  }
  if (filters.from || filters.to) {
    query.date = {};
    if (filters.from) query.date.$gte = filters.from;
    if (filters.to) query.date.$lte = filters.to;
  }
  if (context.role === "doctor") {
    query.doctorId = context.employeeId;
  }
  return sessionListQuery(query).sort({ date: 1, createdAt: -1 });
};

export const getSession = async (sessionId, employee) => {
  const context = requireEmployee(employee);
  validateObjectId(sessionId, "session ID");
  const session = await sessionDetailQuery(
    { _id: sessionId, hospitalId: context.hospitalId },
    medicalNotesRoles.has(context.role)
  );
  if (!session) throw new AppError(404, "Session not found");
  assertSessionAccess(employee, session);
  if (context.role === "doctor") assertMedicalNotesPermission(employee, session);
  return session;
};

export const updateSession = async (sessionId, employee, data) => {
  const context = requireEmployee(employee);
  validateObjectId(sessionId, "session ID");
  const updates = validateSessionUpdates(data);
  if (
    Object.hasOwn(updates, "medicalNotes")
    && !medicalNotesRoles.has(context.role)
  ) {
    throw new AppError(403, "Insufficient permissions to update medical notes");
  }
  await validateReferences(updates, context.hospitalId);

  const current = await Session.findOne({
    _id: sessionId,
    hospitalId: context.hospitalId,
  }).select(sessionFields);
  if (!current) throw new AppError(404, "Session not found");
  assertSessionAccess(employee, current);
  if (current.status !== "requested") {
    throw new AppError(409, "Only requested sessions can be updated");
  }
  if (
    context.role === "doctor"
    && Object.hasOwn(updates, "doctorId")
    && String(updates.doctorId) !== String(context.employeeId)
  ) {
    throw new AppError(403, "Doctors may only assign sessions to themselves");
  }

  const updateFilter = {
    _id: sessionId,
    hospitalId: context.hospitalId,
    status: "requested",
  };
  if (context.role === "doctor") {
    updateFilter.doctorId = context.employeeId;
  }

  const session = await Session.findOneAndUpdate(
    updateFilter,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!session) throw new AppError(409, "Only requested sessions can be updated");
  return session;
};

export const approveSession = async (sessionId, employee, data) => {
  const context = requireEmployee(employee);
  if (!supervisoryRoles.has(context.role)) {
    throw new AppError(403, "Only hospital administrators or supervisors may review sessions");
  }
  const current = await requireRequestedSession(sessionId, context.hospitalId);
  await validateDoctorReference(data.doctorId, context.hospitalId);
  if (!data.date || !data.type) {
    throw new AppError(400, "Doctor, date, and session type are required for approval");
  }

  const session = await Session.findOneAndUpdate(
    { _id: current._id, hospitalId: context.hospitalId, status: "requested" },
    {
      $set: {
        doctorId: data.doctorId,
        date: data.date,
        type: data.type,
        status: "approved",
        reviewedBy: context.employeeId,
      },
    },
    { new: true, runValidators: true }
  );
  if (!session) throw new AppError(409, "Only requested sessions can be reviewed");
  return session;
};

export const rejectSession = async (sessionId, employee) => {
  const context = requireEmployee(employee);
  if (!supervisoryRoles.has(context.role)) {
    throw new AppError(403, "Only hospital administrators or supervisors may review sessions");
  }
  const current = await requireRequestedSession(sessionId, context.hospitalId);
  const session = await Session.findOneAndUpdate(
    { _id: current._id, hospitalId: context.hospitalId, status: "requested" },
    { $set: { status: "rejected", reviewedBy: context.employeeId } },
    { new: true, runValidators: true }
  );
  if (!session) throw new AppError(409, "Only requested sessions can be reviewed");
  return session;
};

export const completeSession = async (sessionId, employee) => {
  const context = requireEmployee(employee);
  validateObjectId(sessionId, "session ID");
  const current = await Session.findOne({
    _id: sessionId,
    hospitalId: context.hospitalId,
  }).select(sessionFields);
  if (!current) throw new AppError(404, "Session not found");
  const isAssignedDoctor = (
    context.role === "doctor"
    && String(current.doctorId) === String(context.employeeId)
  );
  if (!supervisoryRoles.has(context.role) && !isAssignedDoctor) {
    throw new AppError(403, "Only the assigned doctor or a supervisor may complete this session");
  }
  if (current.status !== "approved") {
    throw new AppError(409, "Only approved sessions can be completed");
  }
  const completionFilter = {
    _id: sessionId,
    hospitalId: context.hospitalId,
    status: "approved",
  };
  if (context.role === "doctor") {
    completionFilter.doctorId = context.employeeId;
  }
  const session = await Session.findOneAndUpdate(
    completionFilter,
    { $set: { status: "completed" } },
    { new: true, runValidators: true }
  );
  if (!session) throw new AppError(409, "Only approved sessions can be completed");
  return session;
};

export const cancelSession = async (sessionId, employee) => {
  const context = requireEmployee(employee);
  validateObjectId(sessionId, "session ID");
  const current = await Session.findOne({
    _id: sessionId,
    hospitalId: context.hospitalId,
  }).select(sessionFields);
  if (!current) throw new AppError(404, "Session not found");
  const isCreator = String(current.createdBy) === String(context.employeeId);
  const isAssignedDoctor = (
    context.role === "doctor"
    && String(current.doctorId) === String(context.employeeId)
  );
  if (!supervisoryRoles.has(context.role) && !isCreator && !isAssignedDoctor) {
    throw new AppError(403, "Only the creator, assigned doctor, or a supervisor may cancel this session");
  }
  if (!["requested", "approved"].includes(current.status)) {
    throw new AppError(409, "Only requested or approved sessions can be cancelled");
  }
  const session = await Session.findOneAndUpdate(
    {
      _id: sessionId,
      hospitalId: context.hospitalId,
      status: { $in: ["requested", "approved"] },
      ...(supervisoryRoles.has(context.role)
        ? {}
        : isCreator
          ? { createdBy: context.employeeId }
          : { doctorId: context.employeeId }),
    },
    { $set: { status: "cancelled" } },
    { new: true, runValidators: true }
  );
  if (!session) throw new AppError(409, "Only requested or approved sessions can be cancelled");
  return session;
};