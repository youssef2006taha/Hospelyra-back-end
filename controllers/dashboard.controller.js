import {
  getHospitalDashboard,
  getPlatformDashboard,
} from "../services/dashboard.service.js";

export const hospitalDashboardController = async (request, response, next) => {
  try {
    const dashboard = await getHospitalDashboard(
      request.authenticatedAccount,
      request.authenticatedHospital
    );
    return response.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    return next(error);
  }
};

export const platformDashboardController = async (_request, response, next) => {
  try {
    const dashboard = await getPlatformDashboard();
    return response.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (error) {
    return next(error);
  }
};
