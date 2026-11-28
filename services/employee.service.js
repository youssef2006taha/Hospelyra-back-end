import Employee from "../models/Employee.model.js";
import AppError from "../utils/AppError.js";

const employeeFields = "_id name email phone role isActive hospitalId createdAt updatedAt";
const editableEmployeeFields = new Set(["name", "email", "phone", "role"]);

const isDuplicateEmployeeEmail = (error) => {
  if (error?.code !== 11000) {
    return false;
  }

  const keyPattern = error.keyPattern || {};
  const keyValue = error.keyValue || {};
  return (
    (keyPattern.email === 1 && keyPattern.hospitalId === 1)
    || (
      Object.hasOwn(keyValue, "email")
      && Object.hasOwn(keyValue, "hospitalId")
    )
  );
};

const duplicateEmployeeEmailError = () => (
  new AppError(409, "An employee with this email already exists in this hospital")
);

const findEmployeeForHospital = (employeeId, hospitalId) => (
  Employee.findOne({ _id: employeeId, hospitalId }).select(employeeFields)
);

const validateEmployeeUpdates = (data) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new AppError(400, "Invalid employee update");
  }

  const fields = Reflect.ownKeys(data);
  if (fields.length === 0) {
    throw new AppError(400, "At least one employee field must be provided");
  }

  if (fields.some((field) => (
    typeof field !== "string" || !editableEmployeeFields.has(field)
  ))) {
    throw new AppError(400, "Employee update contains unsupported or protected fields");
  }

  const updates = {};
  for (const field of fields) {
    updates[field] = data[field];
  }
  if (updates.email) {
    updates.email = updates.email.trim().toLowerCase();
  }

  return updates;
};

export const createEmployee = async (hospitalId, data) => {
  const employee = new Employee({
    name: data.name,
    email: data.email.trim().toLowerCase(),
    password: data.password,
    phone: data.phone,
    role: data.role,
    hospitalId,
  });

  try {
    await employee.save();
    return employee;
  } catch (error) {
    if (isDuplicateEmployeeEmail(error)) {
      throw duplicateEmployeeEmailError();
    }
    throw error;
  }
};

export const listEmployees = async (hospitalId) => (
  Employee.find({ hospitalId })
    .select(employeeFields)
);

export const getEmployee = async (employeeId, hospitalId) => {
  const employee = await findEmployeeForHospital(employeeId, hospitalId);
  if (!employee) {
    throw new AppError(404, "Employee not found");
  }
  return employee;
};

export const updateEmployee = async (employeeId, hospitalId, data) => {
  const updates = validateEmployeeUpdates(data);

  try {
    const employee = await Employee.findOneAndUpdate(
      { _id: employeeId, hospitalId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!employee) {
      throw new AppError(404, "Employee not found");
    }
    return employee;
  } catch (error) {
    if (isDuplicateEmployeeEmail(error)) {
      throw duplicateEmployeeEmailError();
    }
    throw error;
  }
};

export const setEmployeeStatus = async (employeeId, hospitalId, isActive) => {
  const employee = await Employee.findOneAndUpdate(
    { _id: employeeId, hospitalId },
    { $set: { isActive } },
    { new: true, runValidators: true }
  );
  if (!employee) {
    throw new AppError(404, "Employee not found");
  }
  return employee;
};
