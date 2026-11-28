import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },

    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
    },

    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: function () {
        return ["approved", "completed"].includes(this.status)
      },
    },

    date: {
      type: Date,
      required: function () {
        return ["approved", "completed"].includes(this.status)
      },
    },

    type: {
      type: String,
      enum: ["online", "offline"],
      required: function () {
        return ["approved", "completed"].includes(this.status)
      },
    },

    serviceType: {
      type: String,
      enum: ["consultation", "treatment", "followUp"],
      default: "consultation",
      required: true,
    },

    status: {
      type: String,
      enum: ["requested", "approved", "rejected", "completed", "cancelled"],
      default: "requested",
      required: true,
    },

    meetingLink: {
      type: String,
      trim: true,
    },

    notes: {
      type: String,
      trim: true,
    },

    medicalNotes: {
      type: String,
      trim: true,
    },

  },
  { timestamps: true }
);

const Session = mongoose.model("Session", sessionSchema);

export default Session;
