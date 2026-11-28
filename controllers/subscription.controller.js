import {
  activateSubscription,
  cancelSubscription,
  getCurrentSubscription,
  getSubscription,
  listSubscriptions,
  subscribeHospitalToPlan,
} from "../services/subscription.service.js";

const safeSubscription = (subscription) => ({
  _id: subscription._id,
  hospitalId: subscription.hospitalId,
  planId: subscription.planId,
  status: subscription.status,
  startDate: subscription.startDate,
  endDate: subscription.endDate,
  createdAt: subscription.createdAt,
  updatedAt: subscription.updatedAt,
});

export const subscribeController = async (request, response, next) => {
  try {
    const subscription = await subscribeHospitalToPlan(
      request.authenticatedHospital,
      request.validatedBody.planId
    );
    return response.status(201).json({
      success: true,
      data: { subscription: safeSubscription(subscription) },
    });
  } catch (error) {
    return next(error);
  }
};

export const currentSubscriptionController = async (request, response, next) => {
  try {
    const subscription = await getCurrentSubscription(request.authenticatedHospital);
    return response.status(200).json({
      success: true,
      data: { subscription: safeSubscription(subscription) },
    });
  } catch (error) {
    return next(error);
  }
};

export const listSubscriptionsController = async (_request, response, next) => {
  try {
    const subscriptions = await listSubscriptions();
    return response.status(200).json({
      success: true,
      data: { subscriptions: subscriptions.map(safeSubscription) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getSubscriptionController = async (request, response, next) => {
  try {
    const subscription = await getSubscription(request.params.id);
    return response.status(200).json({
      success: true,
      data: { subscription: safeSubscription(subscription) },
    });
  } catch (error) {
    return next(error);
  }
};

export const activateSubscriptionController = async (request, response, next) => {
  try {
    const subscription = await activateSubscription(request.params.id);
    return response.status(200).json({
      success: true,
      data: { subscription: safeSubscription(subscription) },
    });
  } catch (error) {
    return next(error);
  }
};

export const cancelSubscriptionController = async (request, response, next) => {
  try {
    const subscription = await cancelSubscription(request.params.id);
    return response.status(200).json({
      success: true,
      data: { subscription: safeSubscription(subscription) },
    });
  } catch (error) {
    return next(error);
  }
};
