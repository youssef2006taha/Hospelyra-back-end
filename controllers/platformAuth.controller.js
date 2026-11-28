import { loginPlatform } from "../services/platformAuth.service.js";

const safeAccount = (user) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  phone: user.phone,
  role: user.role,
  avatar: user.avatar,
  isVerified: user.isVerified,
  isActive: user.isActive,
});

const hospitalSummary = (hospital) => hospital && ({
  _id: hospital._id,
  name: hospital.name,
  hospitalCode: hospital.hospitalCode,
  status: hospital.status,
  country: hospital.country,
  city: hospital.city,
});

export const login = async (request, response, next) => {
  try {
    const result = await loginPlatform(request.validatedBody);
    return response.status(200).json({
      success: true,
      data: {
        token: result.token,
        account: safeAccount(result.account),
        hospital: hospitalSummary(result.hospital),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const currentAccount = (request, response) => {
  return response.status(200).json({
    success: true,
    data: {
      account: safeAccount(request.authenticatedAccount),
      hospital: hospitalSummary(request.authenticatedHospital),
    },
  });
};
