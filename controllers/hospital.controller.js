import {
  approveHospital,
  createHospital,
  listPendingHospitals,
  rejectHospital,
  signupHospital,
} from "../services/hospital.service.js";

const hospitalSummary = (hospital) => ({
  _id: hospital._id,
  name: hospital.name,
  hospitalCode: hospital.hospitalCode,
  status: hospital.status,
  country: hospital.country,
  city: hospital.city,
});

const safeAccount = (user) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  role: user.role,
  isVerified: user.isVerified,
  isActive: user.isActive,
});

const hospitalReview = (hospital) => ({
  _id: hospital._id,
  name: hospital.name,
  hospitalCode: hospital.hospitalCode,
  status: hospital.status,
  country: hospital.country,
  city: hospital.city,
  street: hospital.street,
  phone: hospital.phone,
  email: hospital.email,
  accountEmail: hospital.userId?.email || null,
  manager: hospital.manager ? {
    name: hospital.manager.name,
    email: hospital.manager.email,
    phone: hospital.manager.phone,
    nationalId: hospital.manager.nationalId,
    identityDocument: hospital.manager.identityDocument,
    ownershipDocuments: hospital.manager.ownershipDocuments,
  } : null,
  createdAt: hospital.createdAt,
});

export const signupHospitalController = async (request, response, next) => {
  try {
    const result = await signupHospital(request.validatedBody);
    return response.status(201).json({
      success: true,
      data: {
        account: safeAccount(result.account),
        hospital: hospitalSummary(result.hospital),
        documentUploadToken: result.documentUploadToken,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const createHospitalController = async (request, response, next) => {
  try {
    const hospital = await createHospital(request.validatedBody);
    return response.status(201).json({
      success: true,
      data: { hospital: hospitalSummary(hospital) },
    });
  } catch (error) {
    return next(error);
  }
};

export const listPendingHospitalsController = async (request, response, next) => {
  try {
    const hospitals = await listPendingHospitals();
    return response.status(200).json({
      success: true,
      data: { hospitals: hospitals.map(hospitalReview) },
    });
  } catch (error) {
    return next(error);
  }
};

export const approveHospitalController = async (request, response, next) => {
  try {
    const hospital = await approveHospital(request.params.id);
    return response.status(200).json({
      success: true,
      data: { hospital: hospitalSummary(hospital) },
    });
  } catch (error) {
    return next(error);
  }
};

export const rejectHospitalController = async (request, response, next) => {
  try {
    const hospital = await rejectHospital(request.params.id);
    return response.status(200).json({
      success: true,
      data: { hospital: hospitalSummary(hospital) },
    });
  } catch (error) {
    return next(error);
  }
};
