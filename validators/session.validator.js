import Joi from "joi";

const sessionStatuses = ["requested", "approved", "rejected", "completed", "cancelled"];
const sessionTypes = ["online", "offline"];
const serviceTypes = ["consultation", "treatment", "followUp"];
const objectIdSchema = Joi.string().hex().length(24);
const dateSchema = Joi.date().iso();

export const createSessionSchema = Joi.object({
  patientId: objectIdSchema.required(),
  doctorId: objectIdSchema,
  date: dateSchema,
  type: Joi.string().valid(...sessionTypes),
  serviceType: Joi.string().valid(...serviceTypes).default("consultation"),
  meetingLink: Joi.string().trim().uri(),
  notes: Joi.string().trim().max(5000).allow(""),
  medicalNotes: Joi.string().trim().max(20000).allow(""),
}).unknown(false);

export const updateSessionSchema = Joi.object({
  patientId: objectIdSchema,
  doctorId: objectIdSchema,
  date: dateSchema,
  type: Joi.string().valid(...sessionTypes),
  serviceType: Joi.string().valid(...serviceTypes),
  meetingLink: Joi.string().trim().uri().allow(""),
  notes: Joi.string().trim().max(5000).allow(""),
  medicalNotes: Joi.string().trim().max(20000).allow(""),
}).min(1).unknown(false);

export const approveSessionSchema = Joi.object({
  doctorId: objectIdSchema.required(),
  date: dateSchema.required(),
  type: Joi.string().valid(...sessionTypes).required(),
}).unknown(false);

export const emptySessionBodySchema = Joi.object({}).unknown(false);

export const sessionIdSchema = objectIdSchema.required();

export const sessionListQuerySchema = Joi.object({
  status: Joi.string().valid(...sessionStatuses),
  type: Joi.string().valid(...sessionTypes),
  serviceType: Joi.string().valid(...serviceTypes),
  patientId: objectIdSchema,
  doctorId: objectIdSchema,
  from: dateSchema,
  to: dateSchema,
}).custom((query, helpers) => {
  if (query.from && query.to && query.from > query.to) {
    return helpers.error("any.invalid");
  }
  return query;
}).messages({
  "any.invalid": '"from" must be earlier than or equal to "to"',
}).unknown(false);