import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: "os.danrwood.com" }],
          destination: "/os",
        },
      ],
    };
  },
};

export default nextConfig;
