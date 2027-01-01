import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: "/piloto", destination: "/#interes-piloto", permanent: false }];
  },
  async headers() {
    return [{
      source: "/",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
    }, {
      source: "/adsp-revision/index.html",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
    }, {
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
