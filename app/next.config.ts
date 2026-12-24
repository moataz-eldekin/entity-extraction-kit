import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // pdfjs loads its own worker file, so it stays outside the bundle.
  serverExternalPackages: ["pdfjs-dist"],
  // The samples and the sample handouts are read from disk at run time.
  outputFileTracingIncludes: { "/**/*": ["./test-data/practice/**/*", "./test-data/library/**/*", "./config/**/*", "./node_modules/pdfjs-dist/legacy/build/**/*"] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
