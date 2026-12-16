import type { NextConfig } from "next";

// ONIZLEME=1 ile statik dışa aktarım yapılır (tarayıcı önizlemesi için).
const isPreview = process.env.ONIZLEME === "1";

const nextConfig: NextConfig = {
  // DWG/DXF okuyucu (WebAssembly) paketlenmeden node_modules'tan yüklenir; .wasm dosyasını kendisi bulur.
  serverExternalPackages: ["@mlightcad/libredwg-web", "undici"],
  ...(isPreview
    ? { output: "export" as const, images: { unoptimized: true }, env: { NEXT_PUBLIC_ONIZLEME: "1" } }
    : {
        // Service worker her açılışta güncel sürümü kontrol etsin (önbelleğe alınmasın)
        async headers() {
          return [
            {
              source: "/sw.js",
              headers: [
                { key: "Content-Type", value: "application/javascript; charset=utf-8" },
                { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
