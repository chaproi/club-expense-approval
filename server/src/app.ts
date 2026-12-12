import type { PrismaClient } from "@prisma/client";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import { createAuthRouter } from "./auth.js";
import { createExpenseRouter } from "./expense-requests.js";

export type AppOptions = {
  appOrigin: string;
  defaultReviewerEmail?: string;
  finalReviewerEmail?: string;
  maintenanceMode?: boolean;
  webRoot?: string;
} & ({ database: PrismaClient } | { maintenanceMode: true; database?: never });

export function createApp(options: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  if (options.maintenanceMode) {
    app.use((_request, response) => response.status(503).set({ "Retry-After": "60", "Cache-Control": "no-store" }).json({ error: { code: "MAINTENANCE", message: "The system is being upgraded. Please try again shortly." } }));
    return app;
  }
  app.use("/api", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  app.use("/api", express.json({ limit: "16kb" }), cookieParser());
  app.use("/api/auth", createAuthRouter(options.database, options.appOrigin));
  app.use("/api/expense-requests", createExpenseRouter(options.database, options.appOrigin, options.defaultReviewerEmail, options.finalReviewerEmail));
  app.use("/api", (_request, response) => {
    response.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found." } });
  });

  if (options.webRoot) {
    const canonicalHost = new URL(options.appOrigin).host.toLowerCase();
    app.use((request, response, next) => {
      // Normalize browser navigation before rendering a form bound to APP_ORIGIN.
      // API routes above retain their JSON responses and strict Origin guard.
      if ((request.method === "GET" || request.method === "HEAD") &&
          request.get("Host")?.toLowerCase() !== canonicalHost) {
        response.redirect(308, options.appOrigin + request.originalUrl);
        return;
      }
      next();
    });
    app.use(express.static(options.webRoot));
  }

  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
      response.status(error.status).json({ error: { code: "INVALID_INPUT", message: "Invalid request body." } });
      return;
    }
    if (error.status === 400 && error instanceof URIError) {
      response.status(400).json({ error: { code: "INVALID_INPUT", message: "Invalid request URL." } });
      return;
    }
    console.error("Unhandled API error:", error.name ?? "Error");
    response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." } });
  };

  app.use(handleError);
  return app;
}
