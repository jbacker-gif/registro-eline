import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_ELINE_REVISION_IA:
      process.env.NODE_ENV === "development" ||
      (process.env.VERCEL_ENV === "preview" &&
        process.env.VERCEL_GIT_COMMIT_REF === "review/eline-ia-boletines")
        ? "1" : "0",
  },
};

export default nextConfig;
