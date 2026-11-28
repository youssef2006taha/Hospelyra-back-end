import Joi from "joi";

const passwordSchema = Joi.string().min(1).max(128).required();

export const platformLoginSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: passwordSchema,
}).unknown(false);

export const employeeLoginSchema = Joi.object({
  hospitalCode: Joi.string().trim().uppercase().pattern(/^HSP-[A-F0-9]{12}$/i).required(),
  email: Joi.string().trim().lowercase().email().required(),
  password: passwordSchema,
}).unknown(false);
