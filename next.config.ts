import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "s3.tradingview.com" },
      { protocol: "https", hostname: "s3-symbol-logo.tradingview.com" },
    ],
  },
};

export default nextConfig;
