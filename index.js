import express from "express";
import { PORT, mongoDBURL } from "./config.js";
import mongoose from "mongoose";
import booksRoute from "./routes/booksRoute.js";
import cors from "cors";
import logger from "./logger.js";

const app = express();

// One line per request, except health checks. Headers, bodies and query strings can hold tokens or personal data, so they are never logged.
app.use((request, response, next) => {
  const start = performance.now();
  const path = request.originalUrl.split("?")[0];
  response.on("finish", () => {
    if (path === "/healthz") return;
    logger.info({ method: request.method, path, status: response.statusCode, durationMs: Math.round(performance.now() - start) }, "request completed");
  });
  next();
});

app.use(express.json());
app.use(cors());

app.get("/", (request, response) => {
  return response.status(200).send(`Welcome to MERN Stack Book Shop - v${process.env.APP_VERSION || "dev"}`);
});

// Liveness: the process is up. Unlike /api/books it does not touch MongoDB, so a database outage does not restart pods.
app.get("/healthz", (request, response) => response.sendStatus(200));

// Under /api so the frontend can keep its own pages under /books on the same hostname
app.use("/api/books", booksRoute);

// Express would print the whole error, including the request body, as plain text
app.use((error, request, response, next) => {
  const status = error.status ?? 500;
  if (status >= 500) logger.error({ err: error }, "Request failed");
  if (response.headersSent) return next(error);
  response.status(status).send({ message: status >= 500 ? "Internal server error" : "Invalid request" });
});

mongoose
  .connect(mongoDBURL)
  .then(() => {
    logger.info("Connected to MongoDB");
    app.listen(PORT, "0.0.0.0", () => {
      logger.info({ port: PORT }, "Server started");
    });
  })
  .catch((error) => {
    logger.fatal({ err: error }, "Failed to connect to MongoDB");
    process.exit(1);
  });
