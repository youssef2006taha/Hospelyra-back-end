import Joi from "joi";
import { registeredFeatureKeys } from "../features/featureRegistry.js";

const featureArraySchema = Joi.array()
  .items(Joi.string().valid(...registeredFeatureKeys))
  .unique();

const durationUnitSchema = Joi.string().valid("day", "month", "year");

const planFields = {
  name: Joi.string().trim().min(1).max(160),
  description: Joi.string().trim().max(2000).allow(""),
  price: Joi.number().min(0),
  duration: Joi.number().integer().min(1),
  durationUnit: durationUnitSchema,
  isFree: Joi.boolean(),
  features: featureArraySchema.default([]),
};

export const createPlanSchema = Joi.object({
  name: planFields.name.required(),
  description: planFields.description.default(""),
  price: planFields.price.required(),
  duration: planFields.duration.required(),
  durationUnit: planFields.durationUnit.required(),
  isFree: planFields.isFree.default(false),
  features: planFields.features,
  isActive: Joi.boolean().default(true),
}).custom((plan, helpers) => {
  if (plan.isFree && plan.price !== 0) {
    return helpers.error("plan.freePrice");
  }
  if (!plan.isFree && plan.price <= 0) {
    return helpers.error("plan.paidPrice");
  }
  return plan;
}).messages({
  "plan.freePrice": "A free plan must have a price of zero",
  "plan.paidPrice": "A paid plan must have a price greater than zero",
}).unknown(false);

export const updatePlanSchema = Joi.object({
  name: planFields.name,
  description: planFields.description,
  price: planFields.price,
  duration: planFields.duration,
  durationUnit: planFields.durationUnit,
  isFree: planFields.isFree,
  features: featureArraySchema,
  isActive: Joi.boolean(),
}).min(1).unknown(false);

export const planStatusSchema = Joi.object({
  isActive: Joi.boolean().strict().required(),
}).unknown(false);

export const planIdSchema = Joi.string().hex().length(24).required();
