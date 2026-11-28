import mongoose from "mongoose";
import Plan from "../models/Plan.model.js";
import Subscription from "../models/Subscription.model.js";
import AppError from "../utils/AppError.js";
import { withPlanSubscriptionLock } from "../utils/planSubscriptionLock.js";
import { registeredFeatureKeys } from "../features/featureRegistry.js";

const validateObjectId = (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError(400, "Invalid plan ID");
  }
};

const validatePlanBusinessRules = (plan) => {
  if (plan.isFree === true && plan.price !== 0) {
    throw new AppError(400, "A free plan must have a price of zero");
  }
  if (plan.isFree !== true && plan.price <= 0) {
    throw new AppError(400, "A paid plan must have a price greater than zero");
  }
  if (!Number.isInteger(plan.duration) || plan.duration <= 0) {
    throw new AppError(400, "Duration must be a positive integer");
  }
  if (plan.features?.some((feature) => !registeredFeatureKeys.includes(feature))) {
    throw new AppError(400, "Unknown plan feature key");
  }
};

export const listActivePlans = () => Plan.find({ isActive: true })
  .select("_id name description price duration durationUnit isFree features isActive createdAt")
  .sort({ price: 1, createdAt: 1 });

export const listPlans = () => Plan.find()
  .select("_id name description price duration durationUnit isFree features isActive createdAt updatedAt")
  .sort({ createdAt: -1 });

export const getActivePlan = async (planId) => {
  validateObjectId(planId);
  const plan = await Plan.findOne({ _id: planId, isActive: true })
    .select("_id name description price duration durationUnit isFree features isActive createdAt");
  if (!plan) {
    throw new AppError(404, "Active plan not found");
  }
  return plan;
};

export const getPlan = async (planId) => {
  validateObjectId(planId);
  const plan = await Plan.findById(planId)
    .select("_id name description price duration durationUnit isFree features isActive createdAt updatedAt");
  if (!plan) {
    throw new AppError(404, "Plan not found");
  }
  return plan;
};

export const createPlan = async (data) => {
  validatePlanBusinessRules(data);
  const plan = new Plan(data);
  try {
    await plan.save();
    return plan;
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(409, "A plan with this name already exists");
    }
    throw error;
  }
};

export const updatePlan = async (planId, data) => {
  validateObjectId(planId);
  const current = await Plan.findById(planId);
  if (!current) {
    throw new AppError(404, "Plan not found");
  }

  const merged = {
    name: data.name ?? current.name,
    description: data.description ?? current.description,
    price: data.price ?? current.price,
    duration: data.duration ?? current.duration,
    durationUnit: data.durationUnit ?? current.durationUnit,
    isFree: data.isFree ?? current.isFree,
    features: data.features ?? current.features,
  };
  validatePlanBusinessRules(merged);

  try {
    const plan = await Plan.findOneAndUpdate(
      { _id: planId },
      { $set: { ...merged, ...(data.isActive !== undefined ? { isActive: data.isActive } : {}) } },
      { new: true, runValidators: true }
    );
    if (!plan) {
      throw new AppError(404, "Plan not found");
    }
    return plan;
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(409, "A plan with this name already exists");
    }
    throw error;
  }
};

export const setPlanStatus = async (planId, isActive) => {
  validateObjectId(planId);
  const plan = await Plan.findOneAndUpdate(
    { _id: planId },
    { $set: { isActive } },
    { new: true, runValidators: true }
  );
  if (!plan) {
    throw new AppError(404, "Plan not found");
  }
  return plan;
};

export const deletePlan = async (planId) => {
  validateObjectId(planId);
  // The lock closes the service-level race in one process; cross-process writers still need a transaction or DB-level constraint.
  return withPlanSubscriptionLock(planId, async () => {
    if (await Subscription.exists({ planId })) {
      throw new AppError(
        409,
        "Plan cannot be deleted because subscription history references it"
      );
    }
    const plan = await Plan.findOneAndDelete({ _id: planId });
    if (!plan) {
      throw new AppError(404, "Plan not found");
    }
    return plan;
  });
};
