const express = require("express");
const cors = require("cors");
const { checkDbConnection } = require("./db");
const { initializeLifeMemorySchema } = require("./lifeMemorySchema");
const { lifeMemoryRouter } = require("./lifeMemoryRoutes");

const app = express();
const port = Number(process.env.PORT || 8000);
const allowedOrigin = process.env.CORS_ORIGIN || "*";

app.use(
  cors({
    origin: allowedOrigin === "*" ? true : allowedOrigin,
  }),
);
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    const db = await checkDbConnection();
    res.status(200).json({
      status: "ok",
      service: "backend",
      timestamp: new Date().toISOString(),
      databaseTime: db.now,
    });
  } catch (error) {
    res.status(503).json({
      status: "degraded",
      service: "backend",
      error: error.message,
    });
  }
});

app.get("/api/config", (_req, res) => {
  res.status(200).json({
    appName: process.env.APP_NAME || "docker-microservice",
    environment: process.env.NODE_ENV || "development",
    version: process.env.APP_VERSION || "0.1.0",
  });
});

app.get("/api/tasks", (_req, res) => {
  res.status(200).json({
    items: [],
    message: "Replace this with your business endpoints later.",
  });
});

app.use("/api/life-memory", lifeMemoryRouter);

async function startServer() {
  try {
    await initializeLifeMemorySchema();
    app.listen(port, () => {
      console.log(`Backend API listening on port ${port}`);
    });
  } catch (error) {
    console.error("Failed to initialize life memory schema:", error.message);
    process.exit(1);
  }
}

startServer();
