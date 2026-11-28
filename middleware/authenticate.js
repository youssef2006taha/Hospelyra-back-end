import jwt from "jsonwebtoken";
import User from "../models/User.model.js";
import Employee from "../models/Employee.model.js";
import Hospital from "../models/Hospital.model.js";
import { verifyToken } from "../utils/jwt.js";
import { EMPLOYEE_ROLES, PLATFORM_ROLES } from "./authorization.js";

const rejectAuthentication = (response) => response.status(401).json({
  success: false,
  message: "Authentication required",
});

export const authenticate = async (request, response, next) => {
  const authorizationHeader = request.get("authorization") || "";
  const bearerToken = /^Bearer\s+(\S+)$/i.exec(authorizationHeader)?.[1];

  if (!bearerToken) {
    return rejectAuthentication(response);
  }

  let payload;
  try {
    payload = verifyToken(bearerToken);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return rejectAuthentication(response);
    }
    return next(error);
  }

  if (!payload || typeof payload !== "object" || typeof payload._id !== "string") {
    return rejectAuthentication(response);
  }

  if (payload.accountType === "platform" && PLATFORM_ROLES.includes(payload.role)) {
    const user = await User.findById(payload._id);
    if (
      !user
      || !PLATFORM_ROLES.includes(user.role)
      || user.role !== payload.role
      || user.isActive !== true
      || user.isVerified !== true
    ) {
      return rejectAuthentication(response);
    }

    let hospital = null;
    if (user.role === "hospitalAccount") {
      hospital = await Hospital.findOne({
        userId: user._id,
        status: "approved",
      });
      if (!hospital || hospital.status !== "approved") {
        return rejectAuthentication(response);
      }
    }

    request.user = {
      _id: user._id.toString(),
      role: user.role,
      accountType: "platform",
      hospitalId: hospital?._id.toString() || null,
    };
    request.authenticatedAccount = user;
    request.authenticatedHospital = hospital;
    return next();
  }

  if (
    payload.accountType === "employee"
    && EMPLOYEE_ROLES.includes(payload.role)
    && typeof payload.hospitalId === "string"
  ) {
    const employee = await Employee.findById(payload._id);
    if (
      !employee
      || employee.isActive !== true
      || !EMPLOYEE_ROLES.includes(employee.role)
      || employee.role !== payload.role
      || !employee.hospitalId
      || employee.hospitalId.toString() !== payload.hospitalId
    ) {
      return rejectAuthentication(response);
    }

    const hospital = await Hospital.findOne({
      _id: employee.hospitalId,
      status: "approved",
    });
    if (!hospital || hospital.status !== "approved") {
      return rejectAuthentication(response);
    }

    request.user = {
      _id: employee._id.toString(),
      role: employee.role,
      accountType: "employee",
      hospitalId: employee.hospitalId.toString(),
    };
    request.authenticatedAccount = employee;
    request.authenticatedHospital = hospital;
    return next();
  }

  return rejectAuthentication(response);
};
