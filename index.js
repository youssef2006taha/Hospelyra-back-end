import "./config/env.js";
import app from "./app.js";
import { ConnectToDB } from "./DB/mongoose.js";
const port = process.env.PORT || 3000;

const startServer = async () => {
  try {
    await ConnectToDB();

    const server = app.listen(port, () => {
      console.log(`App is running on port: ${port}`);
    });

    server.on("error", (error) => {
      console.error("Server failed to start:", error.message);
      process.exitCode = 1;
    });

  } catch (error) {
    console.error("Database connection failed. Server was not started.");
    console.error(error.name);
    process.exitCode = 1;
  }
};

startServer();