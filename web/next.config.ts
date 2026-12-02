import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // postgres.js beží iba na serveri
  serverExternalPackages: ["postgres"],
};

export default nextConfig;
