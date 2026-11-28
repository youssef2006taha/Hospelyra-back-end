import jwt from "jsonwebtoken";
import User from "../models/User.model.js";
import Hospital from "../models/Hospital.model.js";
import { verifyToken } from "../utils/jwt.js";

const rejectApplicant = (response) => response.status(403).json({
  success: false,
  message: "Hospital application document access is not permitted",
});

export const authenticateHospitalApplicant = async (request, response, next) => {
  const authorizationHeader = request.get("authorization") || "";
  const bearerToken = /^Bearer\s+(\S+)$/i.exec(authorizationHeader)?.[1];
  if (!bearerToken) {
    return response.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  let payload;
  try {
    payload = verifyToken(bearerToken);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return rejectApplicant(response);
    }
    return next(error);
  }

  if (
    !payload
    || payload.purpose !== "hospitalApplicationDocuments"
    || payload.role !== "hospitalAccount"
    || typeof payload._id !== "string"
    || typeof payload.hospitalId !== "string"
  ) {
    return rejectApplicant(response);
  }

  const account = await User.findById(payload._id);
  if (!account || account.role !== "hospitalAccount") {
    return rejectApplicant(response);
  }

  const hospital = await Hospital.findOne({
    _id: payload.hospitalId,
    userId: account._id,
    status: "pending",
  });
  if (!hospital) {
    return rejectApplicant(response);
  }

  request.authenticatedAccount = account;
  request.authenticatedHospital = hospital;
  request.user = {
    _id: account._id.toString(),
    role: "hospitalAccount",
    accountType: "hospitalApplication",
    hospitalId: hospital._id.toString(),
  };
  return next();
};
