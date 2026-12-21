import type { NextConfig } from "next";

// Server-rendered (one API route, /api/ask, needs a server). Everything else reads data/ at build time.
const nextConfig: NextConfig = {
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
