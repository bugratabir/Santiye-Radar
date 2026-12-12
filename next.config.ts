import type { NextConfig } from "next";

// ONIZLEME=1 ile statik dışa aktarım yapılır (tarayıcı önizlemesi için).
const isPreview = process.env.ONIZLEME === "1";

const nextConfig: NextConfig = {
  // DWG/DXF okuyucu (WebAssembly) paketlenmeden node_modules'tan yüklenir; .wasm dosyasını kendisi bulur.
  serverExternalPackages: ["@mlightcad/libredwg-web", "undici"],
  ...(isPreview ? { output: "export" as const, images: { unoptimized: true } } : {}),
};

export default nextConfig;
