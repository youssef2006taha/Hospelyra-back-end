import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import { FRONTEND_ORIGIN } from "./config/env.js";
import swaggerSpec from "./docs/swagger.js";
import platformAuthRoutes from "./routes/platformAuth.routes.js";
import employeeAuthRoutes from "./routes/employeeAuth.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import patientRoutes from "./routes/patient.routes.js";
import sessionRoutes from "./routes/session.routes.js";
import hospitalRoutes from "./routes/hospital.routes.js";
import planRoutes from "./routes/plan.routes.js";
import subscriptionRoutes from "./routes/subscription.routes.js";
import featureRoutes from "./routes/feature.routes.js";
import documentRoutes from "./routes/document.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";

const app = express();

app.use(cors({
  origin: FRONTEND_ORIGIN,
  allowedHeaders: ["Authorization", "Content-Type"],
}));
app.use(express.json());

app.use("/api/auth/platform", platformAuthRoutes);
app.use("/api/auth/employee", employeeAuthRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/features", featureRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use((request, response) => {
  response.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || 500;
  let message = error.isOperational ? error.message : "Internal server error";

  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON request body";
  } else if (error.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
  } else if (error.code === 11000) {
    statusCode = 409;
    message = "A resource with these details already exists";
  } else if (error.name === "ValidationError") {
    statusCode = 400;
    message = "The resource failed validation";
  }

  if (statusCode >= 500) {
    console.error("Request failed:", error.name || "Error");
  }

  return response.status(statusCode).json({
    success: false,
    message,
  });
});

export default app;
