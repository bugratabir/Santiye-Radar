/**
 * Excel'e aktarım: Türkçe Excel'in doğrudan açtığı CSV (noktalı virgül ayraç, UTF-8 BOM, virgüllü ondalık).
 * Her tablodaki "Excel'e aktar" düğmesi bunu kullanır; kullanıcı kendi verisini her zaman dışarı alabilir.
 */
export type CsvDeger = string | number | boolean | null | undefined;

function hucre(v: CsvDeger) {
  if (v === null || v === undefined) return "";
  const t = typeof v === "number" ? String(v).replace(".", ",") : typeof v === "boolean" ? (v ? "Evet" : "Hayır") : v;
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function csvMetni(basliklar: string[], satirlar: CsvDeger[][]) {
  return [basliklar, ...satirlar].map((s) => s.map(hucre).join(";")).join("\r\n");
}

/** Dosya adı Türkçe karakter içerebilir; uzantı eklenir. */
export function csvIndir(dosyaAdi: string, basliklar: string[], satirlar: CsvDeger[][]) {
  const blob = new Blob(["﻿" + csvMetni(basliklar, satirlar)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dosyaAdi.endsWith(".csv") ? dosyaAdi : `${dosyaAdi}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Kuruş → CSV'de TL (2 ondalık) */
export const csvTL = (kurus: number) => Math.round(kurus) / 100;
