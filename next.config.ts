import type { NextConfig } from "next";

// ONIZLEME=1 ile statik dışa aktarım yapılır (tarayıcı önizlemesi için).
const isPreview = process.env.ONIZLEME === "1";

const nextConfig: NextConfig = {
  ...(isPreview ? { output: "export" as const, images: { unoptimized: true } } : {}),
};

export default nextConfig;
