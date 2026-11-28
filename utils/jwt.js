import jwt from "jsonwebtoken";

export const signToken = (payload, expiresIn = process.env.TOKEN_EXPIRED || "7d") => jwt.sign(
  payload,
  process.env.TOKEN_SECRET,
  {
    expiresIn,
    algorithm: "HS256",
  }
);

export const verifyToken = (token) => jwt.verify(
  token,
  process.env.TOKEN_SECRET,
  { algorithms: ["HS256"] }
);
