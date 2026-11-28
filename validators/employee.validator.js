import Joi from "joi";

const employeeRoles = ["admin", "supervisor", "receptionist", "doctor"];
const emailSchema = Joi.string().trim().lowercase().email().required();
const passwordSchema = Joi.string()
  .trim()
  .min(8)
  .max(128)
  .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*]).+$/)
  .custom((value, helpers) => {
    if (/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value)) {
      return helpers.error("employee.password.prehashed");
    }
    return value;
  })
  .messages({
    "string.pattern.base": "Password must include uppercase, lowercase, numbers, and special characters",
    "employee.password.prehashed": "Password must be provided in plain text",
  })
  .required();

export const createEmployeeSchema = Joi.object({
  name: Joi.string().trim().min(1).required(),
  email: emailSchema,
  password: passwordSchema,
  phone: Joi.string().trim().allow(""),
  role: Joi.string().valid(...employeeRoles).required(),
}).unknown(false);

export const updateEmployeeSchema = Joi.object({
  name: Joi.string().trim().min(1),
  email: Joi.string().trim().lowercase().email(),
  phone: Joi.string().trim().allow(""),
  role: Joi.string().valid(...employeeRoles),
}).min(1).unknown(false);

export const employeeIdSchema = Joi.string().hex().length(24).required();

export const employeeStatusSchema = Joi.object({
  isActive: Joi.boolean().strict().required(),
}).unknown(false);
