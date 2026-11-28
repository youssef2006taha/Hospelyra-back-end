import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },

    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: true,
    },

    status: {
      type: String,
      enum: ["pending", "active", "expired", "cancelled"],
      default: "pending",
      required: true,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
    },

  },
  { timestamps: true }
);

subscriptionSchema.index(
  { hospitalId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" },
  }
)

subscriptionSchema.pre('validate', function () {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate("endDate", "endDate must be on or after startDate")
  }
})

const Subscription = mongoose.model("Subscription", subscriptionSchema);
export default Subscription;
