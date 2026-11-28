import {
  createPatient,
  getPatient,
  listPatients,
  updatePatient,
} from "../services/patient.service.js";

const patientSummary = (patient) => ({
  _id: patient._id,
  name: patient.name,
  email: patient.email,
  phone: patient.phone,
  dateOfBirth: patient.dateOfBirth,
  gender: patient.gender,
  address: patient.address,
  avatar: patient.avatar,
  createdAt: patient.createdAt,
  updatedAt: patient.updatedAt,
});

const patientDetails = (patient, employee) => {
  const details = {
    ...patientSummary(patient),
    guardianName: patient.guardianName,
    guardianPhone: patient.guardianPhone,
    guardianRelationship: patient.guardianRelationship,
  };
  if (["admin", "supervisor"].includes(employee?.role)) {
    details.guardianIdImage = patient.guardianIdImage;
  }
  return details;
};

export const createPatientController = async (request, response, next) => {
  try {
    const patient = await createPatient(
      request.authenticatedAccount,
      request.validatedBody
    );
    return response.status(201).json({
      success: true,
      data: { patient: patientDetails(patient, request.authenticatedAccount) },
    });
  } catch (error) {
    return next(error);
  }
};

export const listPatientsController = async (request, response, next) => {
  try {
    const patients = await listPatients(
      request.authenticatedAccount,
      request.validatedQuery
    );
    return response.status(200).json({
      success: true,
      data: { patients: patients.map(patientSummary) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getPatientController = async (request, response, next) => {
  try {
    const patient = await getPatient(
      request.params.id,
      request.authenticatedAccount
    );
    return response.status(200).json({
      success: true,
      data: { patient: patientDetails(patient, request.authenticatedAccount) },
    });
  } catch (error) {
    return next(error);
  }
};

export const updatePatientController = async (request, response, next) => {
  try {
    const patient = await updatePatient(
      request.params.id,
      request.authenticatedAccount,
      request.validatedBody
    );
    return response.status(200).json({
      success: true,
      data: { patient: patientDetails(patient, request.authenticatedAccount) },
    });
  } catch (error) {
    return next(error);
  }
};
