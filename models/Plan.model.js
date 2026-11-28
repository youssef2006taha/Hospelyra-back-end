import mongoose from "mongoose";
import { registeredFeatureKeys } from "../features/featureRegistry.js";

const planSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },

    duration: {
      type: Number,
      required: true,
      default: 30,
      min: 1,
    },

    durationUnit: {
      type: String,
      enum: ["day", "month", "year"],
      required: true,
      default: "month",
    },

    isFree: {
      type: Boolean,
      default: false,
    },

    features: [
      {
        type: String,
        trim: true,
      },
    ],

    isActive: {
      type: Boolean,
      default: true,
    },

  },
  { timestamps: true }
);

planSchema.pre("validate", function () {
  if (this.isFree === true && this.price !== 0) {
    this.invalidate("price", "A free plan must have a price of zero");
  }
  if (this.isFree !== true && this.price <= 0) {
    this.invalidate("price", "A paid plan must have a price greater than zero");
  }
  if (!Number.isInteger(this.duration) || this.duration <= 0) {
    this.invalidate("duration", "Duration must be a positive integer");
  }
  if (this.features?.some((feature) => !registeredFeatureKeys.includes(feature))) {
    this.invalidate("features", "Unknown plan feature key");
  }
});

planSchema.virtual('subscriptions', {
  ref: "Subscription",
  localField: "_id",
  foreignField: "planId"
})

const Plan = mongoose.model("Plan", planSchema);
export default Plan;
