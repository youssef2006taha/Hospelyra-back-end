import User from "../models/User.model.js";
import Hospital from "../models/Hospital.model.js";
import { comparePassword } from "../utils/password.js";
import { signToken } from "../utils/jwt.js";
import AppError from "../utils/AppError.js";
import { PLATFORM_ROLES } from "../middleware/authorization.js";

export const loginPlatform = async ({ email, password }) => {
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+password");
  const passwordMatches = await comparePassword(password, user?.password);

  if (
    !user
    || !PLATFORM_ROLES.includes(user.role)
    || user.isActive !== true
    || user.isVerified !== true
    || !passwordMatches
  ) {
    throw new AppError(401, "Invalid credentials");
  }

  let hospital = null;
  if (user.role === "hospitalAccount") {
    hospital = await Hospital.findOne({
      userId: user._id,
      status: "approved",
    });

    if (!hospital || hospital.status !== "approved") {
      throw new AppError(401, "Invalid credentials");
    }
  }

  return {
    account: user,
    hospital,
    token: signToken({
      _id: user._id.toString(),
      role: user.role,
      accountType: "platform",
    }),
  };
};
