/**
 * Küçük .xlsx yazıcı: birden çok sayfa, kalın başlık satırı, sayılar sayı olarak (Excel'de toplanabilir).
 * Dış kütüphane yerine zaten projede olan fflate ile ZIP paketlenir.
 */
import { strToU8, zipSync } from "fflate";

export type XlsxHucre = string | number | null | undefined;
export type XlsxSayfa = { ad: string; basliklar: string[]; satirlar: XlsxHucre[][]; ustBilgi?: string[] };

const kacis = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function sutunHarfi(i: number) {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function hucreXml(v: XlsxHucre, ref: string, stil?: number) {
  const s = stil ? ` s="${stil}"` : "";
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${kacis(String(v))}</t></is></c>`;
}

function sayfaXml(sayfa: XlsxSayfa) {
  const satirlar: string[] = [];
  let r = 1;
  for (const u of sayfa.ustBilgi ?? []) {
    satirlar.push(`<row r="${r}">${hucreXml(u, `A${r}`, r === 1 ? 2 : 0)}</row>`);
    r++;
  }
  if (sayfa.ustBilgi?.length) r++;
  const baslikSatiri = r;
  satirlar.push(`<row r="${r}">${sayfa.basliklar.map((b, i) => hucreXml(b, `${sutunHarfi(i)}${r}`, 1)).join("")}</row>`);
  r++;
  for (const s of sayfa.satirlar) {
    satirlar.push(`<row r="${r}">${s.map((v, i) => hucreXml(v, `${sutunHarfi(i)}${r}`, typeof v === "number" ? (Number.isInteger(v) ? 3 : 4) : 0)).join("")}</row>`);
    r++;
  }
  // Sütun genişliği: en uzun metne göre kabaca
  const genislik = sayfa.basliklar.map((b, i) => Math.min(60, Math.max(10, b.length + 2, ...sayfa.satirlar.map((s) => String(s[i] ?? "").length + 2))));
  const cols = `<cols>${genislik.map((g, i) => `<col min="${i + 1}" max="${i + 1}" width="${g}" customWidth="1"/>`).join("")}</cols>`;
  const dondur = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${baslikSatiri}" topLeftCell="A${baslikSatiri + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${dondur}${cols}<sheetData>${satirlar.join("")}</sheetData></worksheet>`;
}

/** Sayfa adı: Excel 31 karakter sınırı ve yasak karakterler */
const sayfaAdi = (ad: string, i: number, kullanilan: Set<string>) => {
  let a = ad.replace(/[\\/?*[\]:]/g, " ").slice(0, 28).trim() || `Sayfa ${i + 1}`;
  while (kullanilan.has(a)) a = `${a.slice(0, 26)} ${i + 1}`;
  kullanilan.add(a);
  return a;
};

export function xlsxOlustur(sayfalar: XlsxSayfa[]): Uint8Array {
  const kullanilan = new Set<string>();
  const adlar = sayfalar.map((s, i) => sayfaAdi(s.ad, i, kullanilan));
  const dosyalar: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sayfalar
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join("")}</Types>`
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${adlar
        .map((a, i) => `<sheet name="${kacis(a)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sayfalar
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join("")}<Relationship Id="rId${sayfalar.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
    ),
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1E7DD"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
    ),
  };
  sayfalar.forEach((s, i) => (dosyalar[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sayfaXml(s))));
  return zipSync(dosyalar);
}

export function xlsxIndir(dosyaAdi: string, sayfalar: XlsxSayfa[]) {
  const veri = xlsxOlustur(sayfalar);
  const blob = new Blob([veri as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dosyaAdi.endsWith(".xlsx") ? dosyaAdi : `${dosyaAdi}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
