import type { NextConfig } from "next";

// Fully static site: every page is rendered at build time from data/ (no server, no API calls).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // /company/x/index.html: works on any static host
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
