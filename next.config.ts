import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{
      source: "/",
      has: [{ type: "query", key: "acceso", value: "docente" }],
      destination: "/acceso-docente",
      permanent: false,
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
