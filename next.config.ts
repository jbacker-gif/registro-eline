import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [{
      source: "/acceso-docente/panel",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }],
    }];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          destination: "/adsp-revision/index.html",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
