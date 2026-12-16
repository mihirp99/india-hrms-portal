import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this portal depends on who is logged in, so we keep Next.js in its
  // simple "dynamic by default" mode instead of the newer Cache Components mode.
  cacheComponents: false,
  partialPrefetching: false,
  outputFileTracingRoot: path.join(__dirname),
  poweredByHeader: false,
  serverExternalPackages: ["pg", "bcryptjs"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
