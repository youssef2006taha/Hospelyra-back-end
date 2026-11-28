import mongoose from "mongoose";
import dotenv from "dotenv"
import { hashPassword } from "../utils/password.js";
dotenv.config()

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      trim: true,
      minlength: 1,
      maxlength: 120
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/, 'Please fill a valid email address']
    },

    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
      minlength: 8,
      trim: true,
      match: [/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*]).+$/, "Password must include uppercase , lowercase , numbers , speacial characters"]
    },

    phone: {
      type: String,
      trim: true,
    },

    role: {
      type: String,
      enum: ["superAdmin", "platformAdmin", "hospitalAccount"],
      required: true,
    },

    avatar: {
        type: String,
        default: 'https://api.dicebear.com/9.x/initials/svg?seed=Hospelyra'
    },

    isVerified: {
        type: Boolean,
        default: false
    },

    isActive: {
        type: Boolean,
        default: true,
    },

    addresses: [{
        street: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        postalCode: { type: String, trim: true },
        country: { type: String, trim: true },
        isDefault: { type: Boolean, default: false }
    }],

    tokens : [
      {
        type: String,
        trim: true
      }
    ],

    resetPasswordToken: String,
    resetPasswordExpire: Date
  },
  { timestamps: true }
);

// virtual
userSchema.virtual('hospital', {
  ref: "Hospital",
  localField: "_id",
  foreignField: "userId",
  justOne: true,
})

// pre
userSchema.pre('save', async function () {
  if (this.isModified("password")) {
    this.password = await hashPassword(this.password)
  }
})

// hide private data
userSchema.methods.toJSON = function () {
  const user = this.toObject()

  delete user.password
  delete user.tokens
  delete user.resetPasswordToken
  delete user.resetPasswordExpire

  return user
}

const User = mongoose.model("User", userSchema);
export default User;


