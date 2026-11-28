export const PLATFORM_ROLES = ["superAdmin", "platformAdmin", "hospitalAccount"];
export const EMPLOYEE_ROLES = ["admin", "supervisor", "receptionist", "doctor"];

export const authorize = (...allowedRoles) => {
  return (request, response, next) => {
    if (!request.user) {
      return response.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      return response.status(403).json({
        success: false,
        message: "Insufficient permissions",
      });
    }

    return next();
  };
};
