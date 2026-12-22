import pino from "pino";

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  // The org's log format: level as a name, time as ISO 8601. The pod is already known to the log pipeline.
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (label) => ({ level: label }) },
  transport: process.env.NODE_ENV !== "production"
    ? { target: "pino-pretty" }   // human-readable in local dev
    : undefined,                   // raw JSON in production (container stdout)
});

export default logger;
