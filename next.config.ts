import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["172.24.10.9", "172.24.2.175"],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
