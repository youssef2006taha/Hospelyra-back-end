import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";

process.env.TOKEN_SECRET = crypto.randomBytes(32).toString("hex");
process.env.TOKEN_EXPIRED = "1h";
process.env.BCRYPTION_STRONG = "4";
process.env.NODE_ENV = "test";
process.env.MONGO_URL ||= "mongodb://127.0.0.1:27017/hospelyra_test";
process.env.FRONTEND_URL = "http://localhost:5173";

const [
  { default: Plan },
  { default: Subscription },
  {
    createPlan,
    updatePlan,
    setPlanStatus,
    deletePlan,
  },
  {
    subscribeHospitalToPlan,
    getCurrentSubscription,
    activateSubscription,
    cancelSubscription,
  },
  { canHospitalUseFeature },
  { createPlanSchema, updatePlanSchema, planStatusSchema },
  { createSubscriptionSchema },
] = await Promise.all([
  import("../models/Plan.model.js"),
  import("../models/Subscription.model.js"),
  import("../services/plan.service.js"),
  import("../services/subscription.service.js"),
  import("../services/feature.service.js"),
  import("../validators/plan.validator.js"),
  import("../validators/subscription.validator.js"),
]);

const stub = (context, object, name, replacement) => {
  const original = object[name];
  object[name] = replacement;
  context.after(() => {
    object[name] = original;
  });
};

const queryResult = (value) => ({
  select() { return this; },
  populate() { return this; },
  sort() { return this; },
  then(resolve, reject) {
    return Promise.resolve(value).then(resolve, reject);
  },
});

test("plan validation accepts registered features and rejects invalid plans", () => {
  const validFree = {
    name: "Starter",
    description: "Starter plan",
    price: 0,
    duration: 1,
    durationUnit: "month",
    isFree: true,
    features: ["employeeManagement", "patientManagement"],
  };
  assert.equal(createPlanSchema.validate(validFree).error, undefined);

  const invalidCases = [
    { ...validFree, price: -1 },
    { ...validFree, price: 10 },
    { ...validFree, duration: 0 },
    { ...validFree, features: ["unknownFeature"] },
  ];
  for (const plan of invalidCases) {
    assert.ok(createPlanSchema.validate(plan).error);
  }
  assert.ok(createPlanSchema.validate({ ...validFree, isFree: false, price: 0 }).error);
  assert.equal(updatePlanSchema.validate({ name: "Updated" }).error, undefined);
  assert.ok(updatePlanSchema.validate({}).error);
  assert.equal(planStatusSchema.validate({ isActive: false }).error, undefined);
  assert.ok(planStatusSchema.validate({ isActive: "false" }).error);
});

test("plan services create, update, deactivate, and safely delete plans", async (t) => {
  let storedPlan = {
    _id: new mongoose.Types.ObjectId(),
    name: "Starter",
    description: "",
    price: 0,
    duration: 1,
    durationUnit: "month",
    isFree: true,
    features: ["employeeManagement"],
    isActive: true,
  };

  stub(t, Plan.prototype, "save", async function () {
    storedPlan = this;
    return this;
  });
  stub(t, Plan, "findById", (id) => queryResult(
    String(id) === String(storedPlan._id) ? storedPlan : null
  ));
  stub(t, Plan, "findOneAndUpdate", async (filter, update) => {
    if (String(filter._id) !== String(storedPlan._id)) return null;
    Object.assign(storedPlan, update.$set);
    return storedPlan;
  });
  stub(t, Subscription, "exists", async () => false);
  stub(t, Plan, "findOneAndDelete", async (filter) => (
    String(filter._id) === String(storedPlan._id) ? storedPlan : null
  ));

  const created = await createPlan({
    name: "Starter",
    description: "",
    price: 0,
    duration: 1,
    durationUnit: "month",
    isFree: true,
    features: ["employeeManagement"],
  });
  assert.equal(created.name, "Starter");

  const updated = await updatePlan(storedPlan._id, {
    name: "Updated",
    isActive: false,
  });
  assert.equal(updated.name, "Updated");
  assert.equal(updated.isActive, false);

  const inactive = await setPlanStatus(storedPlan._id, false);
  assert.equal(inactive.isActive, false);

  await assert.rejects(updatePlan(storedPlan._id, {
    price: -1,
  }), { statusCode: 400 });

  const deleted = await deletePlan(storedPlan._id);
  assert.equal(deleted, storedPlan);

  let deleteCalls = 1;
  stub(t, Plan, "findOneAndDelete", async (filter) => {
    deleteCalls += 1;
    return String(filter._id) === String(storedPlan._id) ? storedPlan : null;
  });
  stub(t, Subscription, "exists", async () => ({ _id: new mongoose.Types.ObjectId() }));
  await assert.rejects(deletePlan(storedPlan._id), {
    statusCode: 409,
  });
  assert.equal(deleteCalls, 1);
});

test("subscription service activates paid and free plans and preserves plan history on switch", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const hospital = { _id: hospitalId };
  const firstPlanId = new mongoose.Types.ObjectId();
  const secondPlanId = new mongoose.Types.ObjectId();
  let activeSubscription = null;
  const historical = [];

  const plans = new Map([
    [firstPlanId.toString(), {
      _id: firstPlanId,
      name: "Free",
      price: 0,
      isFree: true,
      isActive: true,
      duration: 30,
      durationUnit: "day",
    }],
    [secondPlanId.toString(), {
      _id: secondPlanId,
      name: "Paid",
      price: 100,
      isFree: false,
      isActive: true,
      duration: 1,
      durationUnit: "month",
    }],
  ]);

  stub(t, Subscription, "updateMany", async () => ({ modifiedCount: 0 }));
  stub(t, Plan, "findOne", (filter) => queryResult(
    plans.get(filter._id.toString()) || null
  ));
  stub(t, Subscription, "findOne", (filter) => {
    if (filter.hospitalId && filter.status === "active") {
      return queryResult(activeSubscription);
    }
    return queryResult(null);
  });
  stub(t, Subscription, "findOneAndUpdate", async (filter, update) => {
    if (activeSubscription && String(filter._id) === String(activeSubscription._id)) {
      if (update.$set.status === "cancelled") {
        activeSubscription.status = "cancelled";
        historical.push(activeSubscription);
        activeSubscription = null;
        return historical.at(-1);
      }
    }
    return null;
  });
  stub(t, Subscription.prototype, "save", async function () {
    activeSubscription = this;
    return this;
  });

  const freeSubscription = await subscribeHospitalToPlan(hospital, firstPlanId);
  assert.equal(freeSubscription.status, "active");
  assert.equal(freeSubscription.planId.toString(), firstPlanId.toString());

  await assert.rejects(subscribeHospitalToPlan(hospital, firstPlanId), {
    statusCode: 409,
  });

  const paidSubscription = await subscribeHospitalToPlan(hospital, secondPlanId);
  assert.equal(paidSubscription.status, "active");
  assert.equal(paidSubscription.planId.toString(), secondPlanId.toString());
  assert.equal(historical.length, 1);
  assert.equal(historical[0].status, "cancelled");

  stub(t, Plan, "findOne", () => queryResult(null));
  await assert.rejects(subscribeHospitalToPlan(hospital, new mongoose.Types.ObjectId()), {
    statusCode: 404,
  });

  assert.equal(createSubscriptionSchema.validate({
    planId: firstPlanId.toString(),
  }).error, undefined);
  assert.ok(createSubscriptionSchema.validate({ planId: "invalid" }).error);
});

test("feature authorization allows included features and denies missing or expired access", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  let subscription;

  stub(t, Subscription, "findOne", () => {
    const query = {
      populate() { return this; },
      then(resolve, reject) {
        return Promise.resolve(subscription).then(resolve, reject);
      },
    };
    return query;
  });
  stub(t, Subscription, "findOneAndUpdate", async () => ({ _id: new mongoose.Types.ObjectId() }));

  subscription = {
    _id: new mongoose.Types.ObjectId(),
    status: "active",
    startDate: new Date(Date.now() - 86_400_000),
    endDate: new Date(Date.now() + 86_400_000),
    planId: {
      isActive: true,
      features: ["patientManagement"],
    },
  };
  assert.equal((await canHospitalUseFeature(hospitalId, "patientManagement")).allowed, true);
  assert.equal((await canHospitalUseFeature(hospitalId, "sessionManagement")).code, "FEATURE_NOT_INCLUDED");

  subscription.endDate = new Date(Date.now() - 1000);
  assert.equal((await canHospitalUseFeature(hospitalId, "patientManagement")).code, "SUBSCRIPTION_EXPIRED");

  subscription = null;
  assert.equal((await canHospitalUseFeature(hospitalId, "patientManagement")).code, "SUBSCRIPTION_REQUIRED");
  assert.equal((await canHospitalUseFeature(null, "patientManagement")).code, "HOSPITAL_CONTEXT_REQUIRED");
});

test("admin activation rejects cancelled and expired subscriptions", async (t) => {
  let subscription = {
    _id: new mongoose.Types.ObjectId(),
    status: "cancelled",
    startDate: new Date(Date.now() - 86_400_000),
    endDate: new Date(Date.now() + 86_400_000),
  };
  let cancelCalls = 0;
  stub(t, Subscription, "findById", async () => subscription);
  stub(t, Subscription, "updateMany", async () => {
    cancelCalls += 1;
  });

  await assert.rejects(activateSubscription(subscription._id), { statusCode: 409 });
  subscription = { ...subscription, status: "expired" };
  await assert.rejects(activateSubscription(subscription._id), { statusCode: 409 });
  assert.equal(cancelCalls, 0);
});

test("admin activation rejects a future-dated subscription before cancelling active access", async (t) => {
  const subscription = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId: new mongoose.Types.ObjectId(),
    planId: new mongoose.Types.ObjectId(),
    status: "pending",
    startDate: new Date(Date.now() + 86_400_000),
    endDate: new Date(Date.now() + 172_800_000),
  };
  let cancelCalls = 0;
  stub(t, Subscription, "findById", async () => subscription);
  stub(t, Subscription, "updateMany", async () => {
    cancelCalls += 1;
  });

  await assert.rejects(activateSubscription(subscription._id), { statusCode: 409 });
  assert.equal(cancelCalls, 0);
});

test("failed admin activation restores the hospital's previous active subscription", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  const active = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    status: "active",
  };
  const pending = {
    _id: new mongoose.Types.ObjectId(),
    hospitalId,
    planId: new mongoose.Types.ObjectId(),
    status: "pending",
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 86_400_000),
  };
  stub(t, Subscription, "findById", async () => pending);
  stub(t, Plan, "findById", async () => ({ isActive: true }));
  stub(t, Subscription, "findOne", () => queryResult(active));
  stub(t, Subscription, "updateMany", async () => {
    active.status = "cancelled";
  });
  stub(t, Subscription, "findOneAndUpdate", async (filter, update) => {
    if (String(filter._id) === String(pending._id)) {
      return null;
    }
    if (String(filter._id) === String(active._id) && filter.status === "cancelled") {
      active.status = update.$set.status;
      return active;
    }
    return null;
  });

  await assert.rejects(activateSubscription(pending._id), { statusCode: 409 });
  assert.equal(active.status, "active");
});

test("feature authorization enforces valid start and end date boundaries", async (t) => {
  const hospitalId = new mongoose.Types.ObjectId();
  let subscription = {
    _id: new mongoose.Types.ObjectId(),
    status: "active",
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 86_400_000),
    planId: { isActive: true, features: ["patientManagement"] },
  };
  stub(t, Subscription, "findOne", () => queryResult(subscription));
  stub(t, Subscription, "findOneAndUpdate", async () => ({ _id: subscription._id }));

  subscription.startDate = new Date(Date.now() + 60_000);
  assert.equal(
    (await canHospitalUseFeature(hospitalId, "patientManagement")).code,
    "SUBSCRIPTION_NOT_STARTED"
  );

  subscription.startDate = new Date(Date.now() - 60_000);
  subscription.endDate = new Date(Date.now());
  assert.equal(
    (await canHospitalUseFeature(hospitalId, "patientManagement")).code,
    "SUBSCRIPTION_EXPIRED"
  );

  for (const dates of [
    { startDate: undefined, endDate: new Date(Date.now() + 86_400_000) },
    { startDate: new Date(Date.now() - 60_000), endDate: undefined },
    { startDate: "invalid", endDate: new Date(Date.now() + 86_400_000) },
    { startDate: new Date(Date.now() - 60_000), endDate: "invalid" },
  ]) {
    subscription = { ...subscription, ...dates };
    assert.equal(
      (await canHospitalUseFeature(hospitalId, "patientManagement")).code,
      "SUBSCRIPTION_INVALID_DATES"
    );
  }
});

test("plan deletion waits for concurrent subscription creation and preserves the referenced plan", async (t) => {
  const planId = new mongoose.Types.ObjectId();
  const hospitalId = new mongoose.Types.ObjectId();
  let subscriptionSaved = false;
  let releaseSave;
  let saveStarted;
  const saveStartedPromise = new Promise((resolve) => {
    saveStarted = resolve;
  });
  const saveGate = new Promise((resolve) => {
    releaseSave = resolve;
  });
  let deleteCalls = 0;

  stub(t, Subscription, "updateMany", async () => ({ modifiedCount: 0 }));
  stub(t, Plan, "findOne", () => queryResult({
    _id: planId,
    duration: 1,
    durationUnit: "month",
  }));
  stub(t, Subscription, "findOne", () => queryResult(null));
  stub(t, Subscription.prototype, "save", async function () {
    saveStarted();
    await saveGate;
    subscriptionSaved = true;
    return this;
  });
  stub(t, Subscription, "exists", async () => (
    subscriptionSaved ? { _id: new mongoose.Types.ObjectId() } : null
  ));
  stub(t, Plan, "findOneAndDelete", async () => {
    deleteCalls += 1;
    return null;
  });

  const subscribing = subscribeHospitalToPlan({ _id: hospitalId }, planId);
  await saveStartedPromise;
  const deleting = deletePlan(planId);
  releaseSave();

  await subscribing;
  await assert.rejects(deleting, { statusCode: 409 });
  assert.equal(deleteCalls, 0);
});
