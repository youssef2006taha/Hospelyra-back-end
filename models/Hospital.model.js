import mongoose from "mongoose";

const emailPattern = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

const managerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [emailPattern, "Please fill a valid email address"],
    },

    phone: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 40,
    },

    nationalId: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },

    identityDocument: {
      type: String,
      trim: true,
      validate: {
        validator: (value) => value === undefined
          || /^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/.test(value),
        message: "Manager identity document must be a private document reference",
      },
    },

    ownershipDocuments: [{
      type: String,
      trim: true,
      validate: {
        validator: (value) => /^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/.test(value),
        message: "Ownership document must be a private document reference",
      },
    }],
  },
  { _id: false }
);

const hospitalSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },

    hospitalCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      immutable: true,
      match: [/^HSP-[A-F0-9]{12}$/, "Hospital code must use the HSP-XXXXXXXXXXXX format"],
    },

    country: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    street: {
      type: String,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [emailPattern, "Please fill a valid email address"],
    },

    manager: {
      type: managerSchema,
      required: true,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true
    }

  },
  { timestamps: true }
);

hospitalSchema.virtual('patients', {
  ref: "Patient",
  localField: "_id",
  foreignField: "hospitalId"
})

hospitalSchema.virtual('employees', {
  ref: "Employee",
  localField: "_id",
  foreignField: "hospitalId"
})

hospitalSchema.virtual('sessions', {
  ref: "Session",
  localField: "_id",
  foreignField: "hospitalId"
})

hospitalSchema.virtual('subscriptions', {
  ref: "Subscription",
  localField: "_id",
  foreignField: "hospitalId"
})

const Hospital = mongoose.model("Hospital", hospitalSchema);
export default Hospital;
