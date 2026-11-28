import {
  approveSession,
  cancelSession,
  completeSession,
  createSession,
  getSession,
  listSessions,
  rejectSession,
  updateSession,
} from "../services/session.service.js";

const relationSummary = (value, fields) => {
  if (!value) return null;
  if (typeof value !== "object" || value._id === undefined) return value;
  const result = { _id: value._id };
  for (const field of fields) {
    if (value[field] !== undefined) result[field] = value[field];
  }
  return result;
};

const serializeSession = (session, { includeMedicalNotes = false } = {}) => {
  const result = {
    _id: session._id,
    patient: relationSummary(session.patientId, ["name", "phone"]),
    doctor: relationSummary(session.doctorId, ["name", "role"]),
    createdBy: relationSummary(session.createdBy, ["name", "role"]),
    reviewedBy: relationSummary(session.reviewedBy, ["name", "role"]),
    date: session.date,
    type: session.type,
    serviceType: session.serviceType,
    status: session.status,
    meetingLink: session.meetingLink,
    notes: session.notes,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
  if (includeMedicalNotes) result.medicalNotes = session.medicalNotes;
  return result;
};

const canReadMedicalNotes = (request) => (
  ["admin", "supervisor", "doctor"].includes(request.authenticatedAccount?.role)
);

const sendSession = (response, session, statusCode, request) => (
  response.status(statusCode).json({
    success: true,
    data: {
      session: serializeSession(session, {
        includeMedicalNotes: canReadMedicalNotes(request),
      }),
    },
  })
);

export const createSessionController = async (request, response, next) => {
  try {
    const session = await createSession(
      request.authenticatedAccount,
      request.validatedBody
    );
    return sendSession(response, session, 201, request);
  } catch (error) {
    return next(error);
  }
};

export const listSessionsController = async (request, response, next) => {
  try {
    const sessions = await listSessions(
      request.authenticatedAccount,
      request.validatedQuery
    );
    return response.status(200).json({
      success: true,
      data: { sessions: sessions.map((session) => serializeSession(session)) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getSessionController = async (request, response, next) => {
  try {
    const session = await getSession(
      request.params.id,
      request.authenticatedAccount
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};

export const updateSessionController = async (request, response, next) => {
  try {
    const session = await updateSession(
      request.params.id,
      request.authenticatedAccount,
      request.validatedBody
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};

export const approveSessionController = async (request, response, next) => {
  try {
    const session = await approveSession(
      request.params.id,
      request.authenticatedAccount,
      request.validatedBody
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};

export const rejectSessionController = async (request, response, next) => {
  try {
    const session = await rejectSession(
      request.params.id,
      request.authenticatedAccount
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};

export const completeSessionController = async (request, response, next) => {
  try {
    const session = await completeSession(
      request.params.id,
      request.authenticatedAccount
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};

export const cancelSessionController = async (request, response, next) => {
  try {
    const session = await cancelSession(
      request.params.id,
      request.authenticatedAccount
    );
    return sendSession(response, session, 200, request);
  } catch (error) {
    return next(error);
  }
};