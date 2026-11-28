import Subscription from "../models/Subscription.model.js";
import { getRegisteredFeature } from "../features/featureRegistry.js";

export const getValidActiveSubscription = async (hospitalId) => {
  if (!hospitalId) {
    return { status: "missing_hospital" };
  }

  const now = new Date();
  const query = Subscription.findOne({
    hospitalId,
    status: "active",
  });

  let subscription;
  if (typeof query.populate === "function") {
    subscription = await query.populate({
      path: "planId",
      select: "name isActive features duration durationUnit",
    });
  } else {
    subscription = await query;
  }

  if (!subscription) {
    return { status: "missing" };
  }

  const startDate = subscription.startDate == null ? new Date(NaN) : new Date(subscription.startDate);
  const endDate = subscription.endDate == null ? new Date(NaN) : new Date(subscription.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { status: "invalid_dates" };
  }

  if (endDate <= now) {
    await Subscription.findOneAndUpdate(
      { _id: subscription._id, status: "active" },
      { $set: { status: "expired" } }
    );
    return { status: "expired" };
  }

  if (startDate > now) {
    return { status: "not_started" };
  }

  if (!subscription.planId) {
    return { status: "inactive_plan" };
  }

  if (subscription.planId.isActive !== true) {
    return { status: "inactive_plan" };
  }

  return { status: "active", subscription };
};

export const canHospitalUseFeature = async (hospitalId, featureKey) => {
  const feature = getRegisteredFeature(featureKey);
  if (!feature) {
    return { allowed: false, code: "UNKNOWN_FEATURE", statusCode: 403 };
  }

  const result = await getValidActiveSubscription(hospitalId);
  if (result.status === "missing_hospital") {
    return { allowed: false, code: "HOSPITAL_CONTEXT_REQUIRED", statusCode: 403 };
  }
  if (result.status === "missing") {
    return { allowed: false, code: "SUBSCRIPTION_REQUIRED", statusCode: 403 };
  }
  if (result.status === "expired") {
    return { allowed: false, code: "SUBSCRIPTION_EXPIRED", statusCode: 403 };
  }
  if (result.status === "invalid_dates") {
    return { allowed: false, code: "SUBSCRIPTION_INVALID_DATES", statusCode: 403 };
  }
  if (result.status === "not_started") {
    return { allowed: false, code: "SUBSCRIPTION_NOT_STARTED", statusCode: 403 };
  }
  if (result.status === "inactive_plan") {
    return { allowed: false, code: "PLAN_INACTIVE", statusCode: 403 };
  }

  const features = result.subscription.planId.features || [];
  if (!features.includes(featureKey)) {
    return {
      allowed: false,
      code: "FEATURE_NOT_INCLUDED",
      statusCode: 403,
      feature,
    };
  }

  return { allowed: true, feature, subscription: result.subscription };
};
