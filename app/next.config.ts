import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The samples, their saved answers and the LOINC list are read from disk at run time.
  outputFileTracingIncludes: { "/**/*": ["./test-data/practice/**/*", "./test-data/*.json", "./test-data/plain/*.json", "./examples/*", "./config/**/*"] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
