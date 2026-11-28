import Hospital from "../models/Hospital.model.js";
import Employee from "../models/Employee.model.js";
import { comparePassword } from "../utils/password.js";
import { signToken } from "../utils/jwt.js";
import AppError from "../utils/AppError.js";

export const loginEmployee = async ({ hospitalCode, email, password }) => {
  const hospital = await Hospital.findOne({
    hospitalCode: hospitalCode.trim().toUpperCase(),
    status: "approved",
  });

  if (!hospital || hospital.status !== "approved") {
    await comparePassword(password, undefined);
    throw new AppError(401, "Invalid credentials");
  }

  const employee = await Employee.findOne({
    email: email.trim().toLowerCase(),
    hospitalId: hospital._id,
  }).select("+password");
  const passwordMatches = await comparePassword(password, employee?.password);

  if (!employee || employee.isActive !== true || !passwordMatches) {
    throw new AppError(401, "Invalid credentials");
  }

  return {
    account: employee,
    hospital,
    token: signToken({
      _id: employee._id.toString(),
      role: employee.role,
      hospitalId: hospital._id.toString(),
      accountType: "employee",
    }),
  };
};
