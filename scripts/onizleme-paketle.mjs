// Statik dışa aktarımdaki /onizleme sayfasını, herhangi bir alt klasörden
// açılabilen tek giriş noktalı bir pakete çevirir (dist-onizleme/).
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const kok = new URL("..", import.meta.url).pathname;
const out = join(kok, "out");
const hedef = join(kok, "dist-onizleme");
rmSync(hedef, { recursive: true, force: true });
// Barındırma ortamı "_" ile başlayan yolları kabul etmediği için _next → assets
const ATLA = /(^|\/)(_[^/]*|\(uygulama\)|giris|kurulum|manifest\.webmanifest)(\/|$)/;
cpSync(join(out, "_next"), join(hedef, "assets"), {
  recursive: true,
  filter: (kaynak) => {
    const goreli = kaynak.slice(join(out, "_next").length + 1);
    return goreli === "" || !ATLA.test(goreli);
  },
});
for (const f of ["icon.svg", "icon-192.png", "icon-512.png"]) if (existsSync(join(out, f))) cpSync(join(out, f), join(hedef, f));

let html = readFileSync(join(out, "onizleme.html"), "utf8");
html = html.replaceAll('"/_next/', '"./assets/').replaceAll('\\"/_next/', '\\"./assets/');
html = html.replace(/<link rel="manifest"[^>]*>/, "");
html = html.replaceAll('href="/icon', 'href="./icon');
html = html.replace("<title>ŞantiyeRadar</title>", '<title>ŞantiyeRadar</title><meta name="claude:search" content="ŞantiyeRadar, küçük ve orta ölçekli müteahhitler için tıklanabilir şantiye yönetimi uygulama prototipi. Patron paneli, gelecek ay nakit tahmini, birim fiyat kartı, günlük saha raporu formu, iş planı ve bildirim ekranları turuncu-beyaz, mobil öncelikli bir arayüzde gezilir. İnşaat SaaS, puantaj ve maliyet tahmini aracı.">');
writeFileSync(join(hedef, "index.html"), html);

// Webpack çalışma zamanı: parçaları göreli yoldan yüklesin
const chunks = join(hedef, "assets/static/chunks");
for (const f of readdirSync(chunks)) {
  if (!f.startsWith("webpack-")) continue;
  const p = join(chunks, f);
  writeFileSync(p, readFileSync(p, "utf8").replace('.p="/_next/"', '.p="./assets/"'));
}
// CSS içindeki yazı tipi adresleri
const cssDir = join(hedef, "assets/static/css");
for (const f of readdirSync(cssDir)) {
  const p = join(cssDir, f);
  writeFileSync(p, readFileSync(p, "utf8").replaceAll("url(/_next/static/media/", "url(../media/"));
}
const boyut = (d) => readdirSync(d).reduce((a, f) => { const p = join(d, f); const s = statSync(p); return a + (s.isDirectory() ? boyut(p) : s.size); }, 0);
console.log(`Önizleme paketi hazır: ${hedef} (${Math.round(boyut(hedef) / 1024)} KB)`);
