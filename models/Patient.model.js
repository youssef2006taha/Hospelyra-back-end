import mongoose from "mongoose";

const patientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 1,
      maxlength: 120
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/, 'Please fill a valid email address'],
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    guardianName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
    },

    guardianPhone: {
      type: String,
      required: true,
      trim: true,
    },

    guardianIdImage: {
      type: String,
      trim: true,
      validate: {
        validator: (value) => value === undefined
          || /^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/.test(value),
        message: "Guardian identity document must be a private document reference",
      },
    },

    guardianRelationship: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },

    dateOfBirth: {
      type: Date,
    },

    gender: {
      type: String,
      enum: ["male", "female"],
    },

    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },

    address: {
      type: String,
      trim: true,
    },

    avatar: {
        type: String,
        default: 'https://api.dicebear.com/9.x/initials/svg?seed=Hospelyra'
    },
  },
  { timestamps: true }
);

patientSchema.pre('validate', function () {
  if (typeof this.email === "string" && this.email.trim() === "") {
    this.email = undefined
  }
})

patientSchema.index(
  { hospitalId: 1, email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
  }
)

patientSchema.virtual('sessions', {
  ref: "Session",
  localField: "_id",
  foreignField: "patientId"
})

const Patient = mongoose.model("Patient", patientSchema);
export default Patient;
