import dotenv from "dotenv";

dotenv.config();

process.env.NODE_ENV = process.env.NODE_ENV?.trim() || "development";
process.env.TOKEN_EXPIRED = process.env.TOKEN_EXPIRED?.trim() || "7d";
process.env.BCRYPTION_STRONG = process.env.BCRYPTION_STRONG?.trim() || "10";

const requiredVariables = ["MONGO_URL", "TOKEN_SECRET"];
const missingVariables = requiredVariables.filter(
  (name) => !process.env[name]?.trim()
);

const frontendUrl = process.env.FRONTEND_URL?.trim()
  || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");

if (!frontendUrl) {
  missingVariables.push("FRONTEND_URL");
}

if (missingVariables.length > 0) {
  throw new Error(
    `Missing required environment variable(s): ${missingVariables.join(", ")}`
  );
}

if (!/^[1-9]\d*(ms|s|m|h|d|w|y)?$/i.test(process.env.TOKEN_EXPIRED)) {
  throw new Error("TOKEN_EXPIRED must be a positive number with an optional time unit");
}

const bcryptRounds = Number(process.env.BCRYPTION_STRONG);
if (!Number.isInteger(bcryptRounds) || bcryptRounds < 4 || bcryptRounds > 31) {
  throw new Error("BCRYPTION_STRONG must be an integer between 4 and 31");
}

let parsedFrontendUrl;
try {
  parsedFrontendUrl = new URL(frontendUrl);
} catch {
  throw new Error("FRONTEND_URL must be a valid HTTP or HTTPS URL");
}

if (!["http:", "https:"].includes(parsedFrontendUrl.protocol)) {
  throw new Error("FRONTEND_URL must use HTTP or HTTPS");
}

export const FRONTEND_ORIGIN = parsedFrontendUrl.origin;
