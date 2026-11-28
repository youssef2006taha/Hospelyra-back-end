import {
  createPlan,
  deletePlan,
  getActivePlan,
  getPlan,
  listActivePlans,
  listPlans,
  setPlanStatus,
  updatePlan,
} from "../services/plan.service.js";
import { FEATURE_REGISTRY } from "../features/featureRegistry.js";

const safePlan = (plan) => ({
  _id: plan._id,
  name: plan.name,
  description: plan.description,
  price: plan.price,
  duration: plan.duration,
  durationUnit: plan.durationUnit,
  isFree: plan.isFree,
  features: plan.features,
  isActive: plan.isActive,
  createdAt: plan.createdAt,
  updatedAt: plan.updatedAt,
});

export const listActivePlansController = async (_request, response, next) => {
  try {
    const plans = await listActivePlans();
    return response.status(200).json({
      success: true,
      data: { plans: plans.map(safePlan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const listPlansController = async (_request, response, next) => {
  try {
    const plans = await listPlans();
    return response.status(200).json({
      success: true,
      data: { plans: plans.map(safePlan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getActivePlanController = async (request, response, next) => {
  try {
    const plan = await getActivePlan(request.params.id);
    return response.status(200).json({
      success: true,
      data: { plan: safePlan(plan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getPlanController = async (request, response, next) => {
  try {
    const plan = await getPlan(request.params.id);
    return response.status(200).json({
      success: true,
      data: { plan: safePlan(plan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const createPlanController = async (request, response, next) => {
  try {
    const plan = await createPlan(request.validatedBody);
    return response.status(201).json({
      success: true,
      data: { plan: safePlan(plan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const updatePlanController = async (request, response, next) => {
  try {
    const plan = await updatePlan(request.params.id, request.validatedBody);
    return response.status(200).json({
      success: true,
      data: { plan: safePlan(plan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const setPlanStatusController = async (request, response, next) => {
  try {
    const plan = await setPlanStatus(request.params.id, request.validatedBody.isActive);
    return response.status(200).json({
      success: true,
      data: { plan: safePlan(plan) },
    });
  } catch (error) {
    return next(error);
  }
};

export const deletePlanController = async (request, response, next) => {
  try {
    await deletePlan(request.params.id);
    return response.status(200).json({
      success: true,
      message: "Plan deleted",
    });
  } catch (error) {
    return next(error);
  }
};

export const listFeaturesController = (_request, response) => {
  return response.status(200).json({
    success: true,
    data: {
      features: Object.values(FEATURE_REGISTRY),
    },
  });
};
