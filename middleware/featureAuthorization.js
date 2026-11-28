import { canHospitalUseFeature } from "../services/feature.service.js";

export const requireFeature = (featureKey) => async (request, response, next) => {
  try {
    const hospitalId = request.authenticatedHospital?._id
      || request.user?.hospitalId
      || null;
    const result = await canHospitalUseFeature(hospitalId, featureKey);

    if (!result.allowed) {
      if (result.code === "FEATURE_NOT_INCLUDED") {
        return response.status(result.statusCode).json({
          success: false,
          code: result.code,
          message: `${result.feature.displayName} is not included in your current plan. Upgrade your subscription to access this feature.`,
        });
      }

      const messages = {
        UNKNOWN_FEATURE: "The requested feature is not registered.",
        HOSPITAL_CONTEXT_REQUIRED: "An approved hospital context is required.",
        SUBSCRIPTION_REQUIRED: "An active subscription is required.",
        SUBSCRIPTION_EXPIRED: "Your subscription has expired.",
        SUBSCRIPTION_INVALID_DATES: "Subscription dates are invalid.",
        SUBSCRIPTION_NOT_STARTED: "Your subscription has not started.",
        PLAN_INACTIVE: "The subscription plan is inactive.",
      };

      return response.status(result.statusCode).json({
        success: false,
        code: result.code,
        message: messages[result.code] || "Feature access is unavailable.",
      });
    }

    request.featureAccess = {
      featureKey,
      subscription: result.subscription,
    };
    return next();
  } catch (error) {
    return next(error);
  }
};
