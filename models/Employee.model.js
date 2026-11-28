import mongoose from "mongoose";
import { hashPassword } from "../utils/password.js";

const employeeSchema = new mongoose.Schema(
  {
    name: {
    type: String,
    trim: true,
    required: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      match: [/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/, 'Please fill a valid email address'],
    },

    password: {
      type: String,
      required: true,
      trim: true,
      minlength: 8,
      select: false,
      match: [/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*]).+$/, "Password must include uppercase, lowercase, numbers, and special characters"],
    },

    phone: {
      type: String,
      trim: true,
    },

    role: {
      type: String,
      enum: ["admin", "supervisor", "receptionist", "doctor"],
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
    },

  },
  { timestamps: true }
);

employeeSchema.index({ email: 1, hospitalId: 1 }, { unique: true });

employeeSchema.virtual('sessions', {
  ref: "Session",
  localField: "_id",
  foreignField: "doctorId"
})

employeeSchema.pre('save', async function () {
  if (this.isModified("password")) {
    this.password = await hashPassword(this.password)
  }
})

employeeSchema.methods.toJSON = function () {
  const employee = this.toObject()
  delete employee.password
  return employee
}

const Employee = mongoose.model("Employee", employeeSchema);
export default Employee;
