import Joi from "joi";

const emailSchema = Joi.string().trim().lowercase().email().allow("");
const phoneSchema = Joi.string().trim().min(1);
const genderSchema = Joi.string().valid("male", "female");

export const createPatientSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required(),
  email: emailSchema,
  phone: phoneSchema.required(),
  dateOfBirth: Joi.date(),
  gender: genderSchema,
  guardianName: Joi.string().trim().min(1).required(),
  guardianPhone: phoneSchema.required(),
  guardianRelationship: Joi.string().trim().min(1).max(80).required(),
  address: Joi.string().trim().allow(""),
}).unknown(false);

export const updatePatientSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120),
  email: emailSchema,
  phone: phoneSchema,
  dateOfBirth: Joi.date(),
  gender: genderSchema,
  guardianName: Joi.string().trim().min(1),
  guardianPhone: phoneSchema,
  guardianRelationship: Joi.string().trim().min(1).max(80),
  address: Joi.string().trim().allow(""),
}).min(1).unknown(false);

export const patientIdSchema = Joi.string().hex().length(24).required();

export const patientListQuerySchema = Joi.object({
  search: Joi.string().trim().max(256).allow(""),
  gender: genderSchema,
}).unknown(false);
