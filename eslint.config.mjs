import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Offline Node tooling (CommonJS one-offs — never shipped, never app code):
    // linting them against Next.js app rules produces noise, not signal.
    "scripts/**",
    "add_translations.js",
  ]),
]);

export default eslintConfig;
