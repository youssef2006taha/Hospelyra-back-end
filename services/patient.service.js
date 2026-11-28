import Patient from "../models/Patient.model.js";
import AppError from "../utils/AppError.js";
import { EMPLOYEE_ROLES } from "../middleware/authorization.js";

const patientListFields = "_id name email phone dateOfBirth gender address avatar createdAt updatedAt";
const patientDetailFields = `${patientListFields} guardianName guardianPhone guardianIdImage guardianRelationship`;
const editablePatientFields = new Set([
  "name",
  "email",
  "phone",
  "dateOfBirth",
  "gender",
  "guardianName",
  "guardianPhone",
  "guardianRelationship",
  "address",
]);

const isDuplicatePatientEmail = (error) => {
  if (error?.code !== 11000) {
    return false;
  }

  const keyPattern = error.keyPattern || {};
  const keyValue = error.keyValue || {};
  return (
    (keyPattern.hospitalId === 1 && keyPattern.email === 1)
    || (
      Object.hasOwn(keyValue, "hospitalId")
      && Object.hasOwn(keyValue, "email")
    )
  );
};

const duplicatePatientEmailError = () => (
  new AppError(409, "A patient with this email already exists in this hospital")
);

const authenticatedHospitalId = (employee) => {
  if (
    !employee?._id
    || !EMPLOYEE_ROLES.includes(employee.role)
    || employee.isActive !== true
    || !employee.hospitalId
  ) {
    throw new AppError(403, "A verified employee context is required");
  }
  return employee.hospitalId;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validatePatientUpdates = (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new AppError(400, "Invalid patient update");
  }

  const fields = Reflect.ownKeys(data);
  if (fields.length === 0) {
    throw new AppError(400, "At least one patient field must be provided");
  }

  if (fields.some((field) => (
    typeof field !== "string" || !editablePatientFields.has(field)
  ))) {
    throw new AppError(400, "Patient update contains unsupported or protected fields");
  }

  const updates = {};
  for (const field of fields) {
    updates[field] = data[field];
  }
  if (typeof updates.email === "string") {
    updates.email = updates.email.trim().toLowerCase();
  }

  return updates;
};

export const createPatient = async (employee, data) => {
  const hospitalId = authenticatedHospitalId(employee);
  const patient = new Patient({
    name: data.name,
    email: data.email?.trim().toLowerCase() || undefined,
    phone: data.phone,
    dateOfBirth: data.dateOfBirth,
    gender: data.gender,
    guardianName: data.guardianName,
    guardianPhone: data.guardianPhone,
    guardianRelationship: data.guardianRelationship,
    address: data.address,
    hospitalId,
  });

  try {
    await patient.save();
    return patient;
  } catch (error) {
    if (isDuplicatePatientEmail(error)) {
      throw duplicatePatientEmailError();
    }
    throw error;
  }
};

export const listPatients = async (employee, { search, gender } = {}) => {
  const hospitalId = authenticatedHospitalId(employee);
  const filter = { hospitalId };
  if (gender) {
    filter.gender = gender;
  }
  if (search) {
    const literalSearch = escapeRegex(search);
    filter.$or = [
      { name: { $regex: literalSearch, $options: "i" } },
      { phone: { $regex: literalSearch, $options: "i" } },
    ];
  }

  return Patient.find(filter)
    .select(patientListFields)
    .sort({ name: 1 });
};

export const getPatient = async (patientId, employee) => {
  const hospitalId = authenticatedHospitalId(employee);
  const patient = await Patient.findOne({ _id: patientId, hospitalId })
    .select(patientDetailFields);
  if (!patient) {
    throw new AppError(404, "Patient not found");
  }
  return patient;
};

export const updatePatient = async (patientId, employee, data) => {
  const hospitalId = authenticatedHospitalId(employee);
  const updates = validatePatientUpdates(data);
  const updateOperation = { $set: updates };

  if (updates.email === "") {
    delete updateOperation.$set.email;
    updateOperation.$unset = { email: 1 };
  }

  try {
    const patient = await Patient.findOneAndUpdate(
      { _id: patientId, hospitalId },
      updateOperation,
      { new: true, runValidators: true }
    );
    if (!patient) {
      throw new AppError(404, "Patient not found");
    }
    return patient;
  } catch (error) {
    if (isDuplicatePatientEmail(error)) {
      throw duplicatePatientEmailError();
    }
    throw error;
  }
};
