import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // `after?.(await save())` never saves when `after` is missing: JavaScript skips the arguments of a call that it skips.
  { rules: { "no-restricted-syntax": ["error", { selector: "CallExpression[optional=true] AwaitExpression", message: "Await first, then make the optional call." }] } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
