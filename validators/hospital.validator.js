import Joi from "joi";

const managerSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required(),
  email: Joi.string().trim().lowercase().email().max(254).required(),
  phone: Joi.string().trim().min(1).max(40).required(),
  nationalId: Joi.string().trim().min(1).max(100).required(),
}).required().unknown(false);

const createManagerSchema = managerSchema.keys({
  identityDocument: Joi.string()
    .pattern(/^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/)
    .required(),
  ownershipDocuments: Joi.array()
    .items(Joi.string().pattern(/^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/))
    .default([]),
});

const hospitalAccountSignupSchema = Joi.object({
  username: Joi.string().trim().min(1).max(120).required(),
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string()
    .trim()
    .min(8)
    .max(128)
    .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*]).+$/)
    .custom((value, helpers) => {
      if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value)) {
        return helpers.error("hospital.password.prehashed");
      }
      return value;
    })
    .messages({
      "hospital.password.prehashed": "Password must be provided in plain text",
    })
    .required(),
}).required().unknown(false);

const hospitalSignupDetailsSchema = Joi.object({
  name: Joi.string().trim().min(1).max(160).required(),
  country: Joi.string().trim().min(1).max(120).required(),
  city: Joi.string().trim().min(1).max(120).required(),
  street: Joi.string().trim().min(1).max(200).required(),
  phone: Joi.string().trim().min(1).max(40).required(),
  email: Joi.string().trim().lowercase().email().max(254),
}).required().unknown(false);

export const hospitalSignupSchema = Joi.object({
  account: hospitalAccountSignupSchema,
  hospital: hospitalSignupDetailsSchema,
  manager: managerSchema,
}).unknown(false);

export const hospitalIdSchema = Joi.string().hex().length(24).required();

export const createHospitalSchema = Joi.object({
  name: Joi.string().trim().min(1).max(160).required(),
  userId: Joi.string().hex().length(24).required(),
  country: Joi.string().trim().max(120),
  city: Joi.string().trim().max(120),
  street: Joi.string().trim().max(200),
  phone: Joi.string().trim().max(40),
  email: Joi.string().trim().lowercase().email().max(254),
  manager: createManagerSchema,
}).unknown(false);
