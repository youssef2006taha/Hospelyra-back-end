import bcrypt from "bcryptjs";

const bcryptHashPattern = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
let dummyPasswordHash;

export const hashPassword = async (password) => {
  if (bcryptHashPattern.test(password)) {
    return password;
  }

  return bcrypt.hash(
    password,
    Number(process.env.BCRYPTION_STRONG || 10)
  );
};

export const comparePassword = async (password, hashedPassword) => {
  if (!hashedPassword) {
    if (!dummyPasswordHash) {
      dummyPasswordHash = bcrypt.hash(
        "invalid-login-password",
        Number(process.env.BCRYPTION_STRONG || 10)
      );
    }
    hashedPassword = await dummyPasswordHash;
  }

  return bcrypt.compare(password, hashedPassword);
};
