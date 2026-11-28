import crypto from "node:crypto";
import mongoose from "mongoose";
import User from "../models/User.model.js";
import Hospital from "../models/Hospital.model.js";
import AppError from "../utils/AppError.js";
import { signToken } from "../utils/jwt.js";

const MAX_HOSPITAL_CODE_ATTEMPTS = 5;

export const generateHospitalCode = () => (
  `HSP-${crypto.randomBytes(6).toString("hex").toUpperCase()}`
);

const isDuplicateHospitalCode = (error) => (
  error?.code === 11000
  && (
    error.keyPattern?.hospitalCode === 1
    || Object.hasOwn(error.keyValue || {}, "hospitalCode")
  )
);

const isDuplicateHospitalAccount = (error) => (
  error?.code === 11000
  && (
    error.keyPattern?.userId === 1
    || Object.hasOwn(error.keyValue || {}, "userId")
  )
);

const isDuplicateUserEmail = (error) => (
  error?.code === 11000
  && (
    error.keyPattern?.email === 1
    || Object.hasOwn(error.keyValue || {}, "email")
  )
);

export const createHospital = async (data) => {
  const user = await User.findById(data.userId).select("_id role");

  if (!user || user.role !== "hospitalAccount") {
    throw new AppError(400, "A valid hospitalAccount user is required");
  }

  if (await Hospital.exists({ userId: user._id })) {
    throw new AppError(409, "This hospital account is already linked to a hospital");
  }

  const hospitalData = {
    name: data.name,
    userId: user._id,
    country: data.country,
    city: data.city,
    street: data.street,
    phone: data.phone,
    email: data.email,
    manager: data.manager,
  };

  for (let attempt = 0; attempt < MAX_HOSPITAL_CODE_ATTEMPTS; attempt += 1) {
    const hospital = new Hospital({
      ...hospitalData,
      hospitalCode: generateHospitalCode(),
    });

    try {
      await hospital.save();
      return hospital;
    } catch (error) {
      if (isDuplicateHospitalAccount(error)) {
        throw new AppError(409, "This hospital account is already linked to a hospital");
      }

      if (!isDuplicateHospitalCode(error)) {
        throw error;
      }
    }
  }

  throw new AppError(503, "Could not allocate a unique hospital code; please retry");
};

export const signupHospital = async ({ account, hospital: hospitalDetails, manager }) => {
  // For hospitalAccount users, isVerified represents platform approval, not email verification.
  const officialEmail = account.email.trim().toLowerCase();
  if (await User.exists({ email: officialEmail })) {
    throw new AppError(409, "An account with this official email already exists");
  }

  const user = new User({
    username: account.username,
    email: officialEmail,
    password: account.password,
    role: "hospitalAccount",
    isVerified: false,
    isActive: false,
  });

  try {
    await user.save();
  } catch (error) {
    if (isDuplicateUserEmail(error)) {
      throw new AppError(409, "An account with this official email already exists");
    }
    throw error;
  }

  try {
    const hospital = await createHospital({
      ...hospitalDetails,
      manager,
      userId: user._id,
    });
    return {
      account: user,
      hospital,
      documentUploadToken: signToken({
        _id: user._id.toString(),
        hospitalId: hospital._id.toString(),
        role: "hospitalAccount",
        purpose: "hospitalApplicationDocuments",
      }, "1h"),
    };
  } catch (error) {
    const statusCode = error.statusCode
      || (error.name === "ValidationError" ? 400 : error.code === 11000 ? 409 : 500);
    const reason = error.isOperational ? error.message : "Hospital creation failed";
    const retainedAccountError = new AppError(
      statusCode,
      `${reason}. The inactive signup account was retained for safe recovery; contact support before retrying.`
    );
    retainedAccountError.cause = error;
    throw retainedAccountError;
  }
};

export const listPendingHospitals = async () => Hospital.find({ status: "pending" })
  .select("name hospitalCode country city street phone email manager userId status createdAt")
  .populate({ path: "userId", select: "email" })
  .sort({ createdAt: 1 });

const requirePendingHospital = async (hospitalId) => {
  if (!mongoose.isObjectIdOrHexString(hospitalId)) {
    throw new AppError(400, "Invalid hospital ID");
  }

  const hospital = await Hospital.findById(hospitalId);
  if (!hospital) {
    throw new AppError(404, "Hospital not found");
  }

  if (hospital.status !== "pending") {
    throw new AppError(409, "Only pending hospitals can be processed");
  }

  return hospital;
};

export const approveHospital = async (hospitalId) => {
  const hospital = await requirePendingHospital(hospitalId);
  if (!/^cld:v1:(image:(jpg|png|webp)|raw:pdf):.+$/.test(hospital.manager?.identityDocument || "")) {
    throw new AppError(409, "A private manager identity document is required before approval");
  }
  const user = await User.findById(hospital.userId).select("_id role");

  if (!user || user.role !== "hospitalAccount") {
    throw new AppError(409, "Hospital is not linked to a valid hospital account");
  }

  const approvedHospital = await Hospital.findOneAndUpdate(
    {
      _id: hospital._id,
      userId: user._id,
      status: "pending",
    },
    { $set: { status: "approved" } },
    { new: true, runValidators: true }
  );

  if (!approvedHospital) {
    throw new AppError(409, "Only pending hospitals can be processed");
  }

  try {
    const activatedUser = await User.findOneAndUpdate(
      { _id: user._id, role: "hospitalAccount" },
      { $set: { isActive: true, isVerified: true } },
      { new: true }
    );

    if (!activatedUser) {
      throw new AppError(409, "Hospital account could not be activated");
    }
  } catch (error) {
    try {
      const restoredHospital = await Hospital.findOneAndUpdate(
        { _id: hospital._id, status: "approved" },
        { $set: { status: "pending" } },
        { new: true, runValidators: true }
      );
      if (!restoredHospital) {
        throw new Error("Hospital status was not restored");
      }
    } catch (rollbackError) {
      console.error("Hospital approval rollback failed:", rollbackError.name || "Error");
      throw new AppError(500, "Hospital approval failed and its status could not be restored");
    }
    throw error;
  }

  return approvedHospital;
};

export const rejectHospital = async (hospitalId) => {
  const hospital = await requirePendingHospital(hospitalId);
  const rejectedHospital = await Hospital.findOneAndUpdate(
    { _id: hospital._id, status: "pending" },
    { $set: { status: "rejected" } },
    { new: true, runValidators: true }
  );

  if (!rejectedHospital) {
    throw new AppError(409, "Only pending hospitals can be processed");
  }

  await User.updateOne(
    { _id: hospital.userId, role: "hospitalAccount" },
    { $set: { isActive: false, isVerified: false } }
  );

  return rejectedHospital;
};
