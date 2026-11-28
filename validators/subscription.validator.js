import Joi from "joi";

export const createSubscriptionSchema = Joi.object({
  planId: Joi.string().hex().length(24).required(),
}).unknown(false);

export const subscriptionIdSchema = Joi.string().hex().length(24).required();
