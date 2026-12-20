import cookieParser from "cookie-parser";
import express from "express";
import { pinoHttp } from "pino-http";
import { authRouter } from "./auth/auth.router.ts";
import { isExplicitDevelopment } from "./config/env.ts";
import { docsRouter } from "./docs/docs.router.ts";
import { logger } from "./logger.ts";
import { mediaRouter } from "./media/media.router.ts";
import { errorHandler } from "./middleware/error-handler.ts";
import { notFound } from "./middleware/not-found.ts";

// Every router of the API, by mount path. docs/openapi.yaml describes exactly
// these routes; src/docs/openapi.test.ts checks it.
export const apiRouters = {
  "/auth": authRouter,
  "/media": mediaRouter,
};

export const app = express();

app.use(
  pinoHttp({
    logger,
    customLogLevel: (_req, res, err) =>
      err !== undefined || res.statusCode >= 500 ? "error" : "info",
    serializers: {
      req: (req: { method: string; url: string }) => ({
        method: req.method,
        url: req.url,
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  }),
);
app.use(express.json());
app.use(cookieParser());

for (const [mountPath, router] of Object.entries(apiRouters)) {
  app.use(mountPath, router);
}

if (isExplicitDevelopment) {
  app.use("/api-docs", docsRouter);
}

app.use(notFound);
app.use(errorHandler);
