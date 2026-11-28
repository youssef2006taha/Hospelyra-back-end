import { loginEmployee } from "../services/employeeAuth.service.js";

const safeEmployee = (employee) => ({
  _id: employee._id,
  name: employee.name,
  email: employee.email,
  phone: employee.phone,
  role: employee.role,
  hospitalId: employee.hospitalId,
  isActive: employee.isActive,
});

const hospitalSummary = (hospital) => ({
  _id: hospital._id,
  name: hospital.name,
  hospitalCode: hospital.hospitalCode,
  status: hospital.status,
  country: hospital.country,
  city: hospital.city,
});

export const login = async (request, response, next) => {
  try {
    const result = await loginEmployee(request.validatedBody);
    return response.status(200).json({
      success: true,
      data: {
        token: result.token,
        account: safeEmployee(result.account),
        hospital: hospitalSummary(result.hospital),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const currentEmployee = (request, response) => {
  return response.status(200).json({
    success: true,
    data: {
      employee: safeEmployee(request.authenticatedAccount),
      hospital: hospitalSummary(request.authenticatedHospital),
    },
  });
};
