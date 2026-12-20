import { readFileSync } from "node:fs";
import SwaggerParser from "@apidevtools/swagger-parser";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { apiRouters, app } from "../app.ts";
import { notFound } from "../middleware/not-found.ts";
import { OPENAPI_PATH, docsRouter } from "./docs.router.ts";

const specText = readFileSync(OPENAPI_PATH, "utf8");

type Spec = {
  info: { version: string };
  paths: Record<string, Record<string, unknown>>;
};

function loadSpec(): Spec {
  return parse(specText) as Spec;
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete"]);

function specRoutes(): string[] {
  return Object.entries(loadSpec().paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((key) => HTTP_METHODS.has(key))
      .map((method) => `${method.toUpperCase()} ${path}`),
  );
}

type Layer = {
  name: string;
  handle: unknown;
  route?: { path: unknown; methods: Record<string, boolean> };
};

function routerStack(handle: unknown): Layer[] | undefined {
  return typeof handle === "function" &&
    "stack" in handle &&
    Array.isArray(handle.stack)
    ? (handle.stack as Layer[])
    : undefined;
}

// Routes this check cannot map to the spec. Each one fails the test instead
// of slipping past it.
function unmappedRoutes(): string[] {
  const apiRouterSet = new Set<unknown>(Object.values(apiRouters));
  const appLayers = (app.router.stack as Layer[]).flatMap((layer) => {
    if (layer.route !== undefined) {
      return [`route on app: ${String(layer.route.path)}`];
    }
    if (routerStack(layer.handle) && !apiRouterSet.has(layer.handle)) {
      return [`router mounted outside apiRouters: ${layer.name}`];
    }
    return [];
  });
  const routerLayers = Object.entries(apiRouters).flatMap(
    ([mountPath, router]) =>
      (router.stack as Layer[]).flatMap((layer) => {
        if (layer.route === undefined) {
          return routerStack(layer.handle)
            ? [`nested router in ${mountPath}`]
            : [];
        }
        return typeof layer.route.path === "string"
          ? []
          : [`non-string path in ${mountPath}: ${String(layer.route.path)}`];
      }),
  );
  return [...appLayers, ...routerLayers];
}

function appRoutes(): string[] {
  return Object.entries(apiRouters).flatMap(([mountPath, router]) =>
    (router.stack as Layer[]).flatMap((layer) => {
      if (layer.route === undefined || typeof layer.route.path !== "string") {
        return [];
      }
      const path = `${mountPath}${layer.route.path === "/" ? "" : layer.route.path}`;
      const openApiPath = path.replaceAll(/:(\w+)/g, "{$1}");
      return Object.keys(layer.route.methods)
        .filter((method) => HTTP_METHODS.has(method))
        .map((method) => `${method.toUpperCase()} ${openApiPath}`);
    }),
  );
}

describe("docs/openapi.yaml", () => {
  it("is a valid OpenAPI document", async () => {
    const document = parse(specText) as Parameters<
      typeof SwaggerParser.validate
    >[0];

    await expect(SwaggerParser.validate(document)).resolves.toBeDefined();
  });

  it("can see every route of the app", () => {
    expect(unmappedRoutes()).toEqual([]);
  });

  it("describes exactly the routes the app serves", () => {
    expect(specRoutes().sort()).toEqual(appRoutes().sort());
  });

  it("states the version from package.json", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as {
      version: string;
    };

    expect(loadSpec().info.version).toBe(pkg.version);
  });
});

describe("docs pages", () => {
  it("are not served outside development", async () => {
    for (const path of ["/api-docs", "/api-docs/openapi.yaml"]) {
      const res = await request(app).get(path);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ message: "Route not found" });
    }
  });

  const docsApp = express();
  docsApp.use("/api-docs", docsRouter);
  docsApp.use(notFound);

  it("serve the Swagger UI page", async () => {
    const res = await request(docsApp).get("/api-docs");

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("swagger-ui-bundle.js");
  });

  it("serve the spec file as it is", async () => {
    const res = await request(docsApp).get("/api-docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.type).toBe("application/yaml");
    expect(res.text).toBe(specText);
  });

  it("return 404 for any other path", async () => {
    const res = await request(docsApp).get("/api-docs/index.html");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Route not found" });
  });
});
