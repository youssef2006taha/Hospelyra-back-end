import mongoose from "mongoose";
import Plan from "../models/Plan.model.js";
import Subscription from "../models/Subscription.model.js";
import AppError from "../utils/AppError.js";
import { withPlanSubscriptionLock } from "../utils/planSubscriptionLock.js";

const validateObjectId = (id, label = "ID") => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
};

const addDuration = (startDate, duration, durationUnit) => {
  const endDate = new Date(startDate);
  if (durationUnit === "day") {
    endDate.setUTCDate(endDate.getUTCDate() + duration);
  } else if (durationUnit === "month") {
    endDate.setUTCMonth(endDate.getUTCMonth() + duration);
  } else if (durationUnit === "year") {
    endDate.setUTCFullYear(endDate.getUTCFullYear() + duration);
  } else {
    throw new AppError(400, "Invalid plan duration unit");
  }
  return endDate;
};

const requireHospitalContext = (authenticatedHospital) => {
  const hospitalId = authenticatedHospital?._id;
  if (!hospitalId || !mongoose.isObjectIdOrHexString(hospitalId)) {
    throw new AppError(403, "An approved hospital account is required");
  }
  return hospitalId;
};

const expirePastSubscriptions = async (hospitalId) => {
  await Subscription.updateMany(
    {
      hospitalId,
      status: "active",
      endDate: { $lte: new Date() },
    },
    { $set: { status: "expired" } }
  );
};

const subscriptionProjection = "_id hospitalId planId status startDate endDate createdAt updatedAt";

export const subscribeHospitalToPlan = async (authenticatedHospital, planId) => {
  const hospitalId = requireHospitalContext(authenticatedHospital);
  validateObjectId(planId, "plan ID");
  return withPlanSubscriptionLock(planId, async () => {
    await expirePastSubscriptions(hospitalId);

    const plan = await Plan.findOne({ _id: planId, isActive: true });
    if (!plan) {
      throw new AppError(404, "Active plan not found");
    }

    const existing = await Subscription.findOne({
      hospitalId,
      status: "active",
    }).select(subscriptionProjection);

    if (existing?.planId?.toString() === plan._id.toString()) {
      throw new AppError(409, "This hospital is already subscribed to the selected plan");
    }

    const startDate = new Date();
    const newSubscription = new Subscription({
      hospitalId,
      planId: plan._id,
      status: "active",
      startDate,
      endDate: addDuration(startDate, plan.duration, plan.durationUnit),
    });

    if (existing) {
      const cancelled = await Subscription.findOneAndUpdate(
        { _id: existing._id, hospitalId, status: "active" },
        { $set: { status: "cancelled" } },
        { new: true }
      );
      if (!cancelled) {
        throw new AppError(409, "The active subscription changed; please retry");
      }

      try {
        await newSubscription.save();
        return newSubscription;
      } catch (error) {
        if (error?.code === 11000) {
          throw new AppError(409, "This hospital already has an active subscription");
        }

        const activeReplacement = await Subscription.findOne({
          hospitalId,
          status: "active",
        }).select("_id");
        if (!activeReplacement) {
          await Subscription.findOneAndUpdate(
            { _id: existing._id, hospitalId, status: "cancelled" },
            { $set: { status: "active" } }
          );
        }
        throw error;
      }
    }

    try {
      await newSubscription.save();
      return newSubscription;
    } catch (error) {
      if (error?.code === 11000) {
        throw new AppError(409, "This hospital already has an active subscription");
      }
      throw error;
    }
  });
};

export const getCurrentSubscription = async (authenticatedHospital) => {
  const hospitalId = requireHospitalContext(authenticatedHospital);
  await expirePastSubscriptions(hospitalId);
  const subscription = await Subscription.findOne({
    hospitalId,
    status: "active",
  })
    .populate({ path: "planId", select: "_id name description price duration durationUnit isFree features isActive" })
    .select(subscriptionProjection);
  if (!subscription) {
    throw new AppError(404, "No active subscription found");
  }
  return subscription;
};

export const listSubscriptions = () => Subscription.find()
  .populate({ path: "hospitalId", select: "name hospitalCode status" })
  .populate({ path: "planId", select: "name description price duration durationUnit isFree features isActive" })
  .select(subscriptionProjection)
  .sort({ createdAt: -1 });

export const getSubscription = async (subscriptionId) => {
  validateObjectId(subscriptionId, "subscription ID");
  const subscription = await Subscription.findById(subscriptionId)
    .populate({ path: "hospitalId", select: "name hospitalCode status" })
    .populate({ path: "planId", select: "name description price duration durationUnit isFree features isActive" })
    .select(subscriptionProjection);
  if (!subscription) {
    throw new AppError(404, "Subscription not found");
  }
  return subscription;
};

export const activateSubscription = async (subscriptionId) => {
  validateObjectId(subscriptionId, "subscription ID");
  const subscription = await Subscription.findById(subscriptionId);
  if (!subscription) {
    throw new AppError(404, "Subscription not found");
  }
  if (subscription.status !== "pending") {
    throw new AppError(409, "Only pending subscriptions can be activated");
  }

  const now = new Date();
  const startDate = subscription.startDate == null ? new Date(NaN) : new Date(subscription.startDate);
  const endDate = subscription.endDate == null ? new Date(NaN) : new Date(subscription.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new AppError(409, "Subscriptions with invalid dates cannot be activated");
  }
  if (startDate > now) {
    throw new AppError(409, "Future-dated subscriptions cannot be activated early");
  }
  if (endDate <= now) {
    await Subscription.findOneAndUpdate(
      { _id: subscription._id, status: "pending" },
      { $set: { status: "expired" } }
    );
    throw new AppError(409, "Expired subscriptions cannot be activated");
  }

  const plan = await Plan.findById(subscription.planId);
  if (!plan || !plan.isActive) {
    throw new AppError(409, "Only subscriptions to active plans can be activated");
  }

  const previousActive = await Subscription.findOne({
    hospitalId: subscription.hospitalId,
    status: "active",
    _id: { $ne: subscription._id },
  }).select("_id");

  await Subscription.updateMany(
    {
      hospitalId: subscription.hospitalId,
      status: "active",
      _id: { $ne: subscription._id },
    },
    { $set: { status: "cancelled" } }
  );

  try {
    const activated = await Subscription.findOneAndUpdate(
      {
        _id: subscription._id,
        status: "pending",
        startDate: { $lte: now },
        endDate: { $gt: now },
      },
      { $set: { status: "active" } },
      { new: true, runValidators: true }
    );
    if (!activated) {
      throw new AppError(409, "Subscription changed before it could be activated");
    }
    return activated;
  } catch (error) {
    if (previousActive) {
      await Subscription.findOneAndUpdate(
        {
          _id: previousActive._id,
          hospitalId: subscription.hospitalId,
          status: "cancelled",
        },
        { $set: { status: "active" } }
      );
    }
    if (error?.code === 11000) {
      throw new AppError(409, "This hospital already has an active subscription");
    }
    throw error;
  }
};

export const cancelSubscription = async (subscriptionId) => {
  validateObjectId(subscriptionId, "subscription ID");
  const subscription = await Subscription.findOneAndUpdate(
    {
      _id: subscriptionId,
      status: { $in: ["pending", "active"] },
    },
    { $set: { status: "cancelled" } },
    { new: true, runValidators: true }
  );
  if (!subscription) {
    throw new AppError(409, "Only pending or active subscriptions can be cancelled");
  }
  return subscription;
};
