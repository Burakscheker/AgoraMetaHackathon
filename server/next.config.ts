import type { NextConfig } from "next";

// API-only service for the mobile app: no pages besides a status page, no client bundle to speak of.
const nextConfig: NextConfig = {
  poweredByHeader: false,
};

export default nextConfig;
