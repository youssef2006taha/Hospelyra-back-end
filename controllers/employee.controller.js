import {
  createEmployee,
  getEmployee,
  listEmployees,
  setEmployeeStatus,
  updateEmployee,
} from "../services/employee.service.js";
import AppError from "../utils/AppError.js";

const safeEmployee = (employee) => ({
  _id: employee._id,
  name: employee.name,
  email: employee.email,
  phone: employee.phone,
  role: employee.role,
  isActive: employee.isActive,
  hospitalId: employee.hospitalId,
  createdAt: employee.createdAt,
  updatedAt: employee.updatedAt,
});

const authenticatedHospitalId = (request) => {
  const hospitalId = request.authenticatedHospital?._id;
  if (!hospitalId) {
    throw new AppError(403, "An approved hospital account is required");
  }
  return hospitalId;
};

export const createEmployeeController = async (request, response, next) => {
  try {
    const employee = await createEmployee(
      authenticatedHospitalId(request),
      request.validatedBody
    );
    return response.status(201).json({
      success: true,
      data: { employee: safeEmployee(employee) },
    });
  } catch (error) {
    return next(error);
  }
};

export const listEmployeesController = async (request, response, next) => {
  try {
    const employees = await listEmployees(authenticatedHospitalId(request));
    return response.status(200).json({
      success: true,
      data: { employees: employees.map(safeEmployee) },
    });
  } catch (error) {
    return next(error);
  }
};

export const getEmployeeController = async (request, response, next) => {
  try {
    const employee = await getEmployee(
      request.params.id,
      authenticatedHospitalId(request)
    );
    return response.status(200).json({
      success: true,
      data: { employee: safeEmployee(employee) },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateEmployeeController = async (request, response, next) => {
  try {
    const employee = await updateEmployee(
      request.params.id,
      authenticatedHospitalId(request),
      request.validatedBody
    );
    return response.status(200).json({
      success: true,
      data: { employee: safeEmployee(employee) },
    });
  } catch (error) {
    return next(error);
  }
};

export const setEmployeeStatusController = async (request, response, next) => {
  try {
    const employee = await setEmployeeStatus(
      request.params.id,
      authenticatedHospitalId(request),
      request.validatedBody.isActive
    );
    return response.status(200).json({
      success: true,
      data: { employee: safeEmployee(employee) },
    });
  } catch (error) {
    return next(error);
  }
};
