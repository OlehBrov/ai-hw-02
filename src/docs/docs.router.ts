import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";

const DOCS_DIR = fileURLToPath(new URL("../../docs/", import.meta.url));
const OPENAPI_FILE = "openapi.yaml";
export const OPENAPI_PATH = path.join(DOCS_DIR, OPENAPI_FILE);

const swaggerUiDir = path.dirname(
  createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"),
);

// Only these files of swagger-ui-dist are served; its own index.html and
// initializer point at the Petstore demo.
const SWAGGER_UI_FILES = [
  "swagger-ui.css",
  "swagger-ui-bundle.js",
  "favicon-32x32.png",
  "favicon-16x16.png",
];

// The session cookie is sent by the browser on its own, so the Authorize
// dialog (a field for a token by hand) is hidden.
const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>mediateka-api docs</title>
    <link rel="icon" type="image/png" href="/api-docs/favicon-32x32.png" sizes="32x32" />
    <link rel="icon" type="image/png" href="/api-docs/favicon-16x16.png" sizes="16x16" />
    <link rel="stylesheet" href="/api-docs/swagger-ui.css" />
    <style>
      .swagger-ui .auth-wrapper,
      .swagger-ui .authorization__btn { display: none; }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api-docs/swagger-ui-bundle.js"></script>
    <script src="/api-docs/swagger-initializer.js"></script>
  </body>
</html>
`;

const INITIALIZER = `window.ui = SwaggerUIBundle({
  url: "/api-docs/openapi.yaml",
  dom_id: "#swagger-ui",
  deepLinking: true,
  presets: [SwaggerUIBundle.presets.apis],
  layout: "BaseLayout",
});
`;

export const docsRouter = Router();

docsRouter.get("/", (_req, res) => {
  res.type("html").send(PAGE);
});

docsRouter.get("/swagger-initializer.js", (_req, res) => {
  res.type("js").send(INITIALIZER);
});

docsRouter.get("/openapi.yaml", (_req, res) => {
  // With `root`, only the file name is checked for dotfiles, so the app also
  // works from a folder such as .claude/worktrees or node_modules/.pnpm.
  res.type("application/yaml").sendFile(OPENAPI_FILE, { root: DOCS_DIR });
});

for (const file of SWAGGER_UI_FILES) {
  docsRouter.get(`/${file}`, (_req, res) => {
    res.sendFile(file, { root: swaggerUiDir });
  });
}
