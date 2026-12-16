/**
 * Kesinleşen ödemeler: onaylı satın alma siparişleri (teslim + vade) ve ödeme onayındaki taşeron hakedişleri.
 * Kasa'da "yaklaşan ödemeler", panelde nakit tahmininin ne kadarının şimdiden kesinleştiği olarak görünür.
 */
import { useDepo } from "./depo";
import { acikHakedisler, ekIsDeposu, hakedisDeposu, sozlesmeDeposu } from "./hakedis";
import { ODEME_SEKLI_ADI, odemeBilgisi, satinAlmaDeposu } from "./satin-alma";
import { useBugun } from "./uygulama";

export type KesinOdeme = { id: string; tarih: string; ad: string; tur: string; tutarKurus: number; santiyeId: string; kaynak: "satinalma" | "hakedis" };

export function useKesinOdemeler(): KesinOdeme[] {
  const satinAlmalar = useDepo(satinAlmaDeposu);
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const bugun = useBugun();
  const siparisler: KesinOdeme[] = satinAlmalar.flatMap((sa) => {
    const o = odemeBilgisi(sa);
    // Geçmiş tarihli olanların ödendiği varsayılır (Aşama 2'de kasa hareketinden okunacak)
    return o && o.tarih >= bugun
      ? [{ id: sa.id, tarih: o.tarih, ad: `${o.tedarikci} (${sa.no} ${sa.malzeme})`, tur: ODEME_SEKLI_ADI[o.odemeSekli], tutarKurus: o.tutarKurus, santiyeId: sa.santiyeId, kaynak: "satinalma" as const }]
      : [];
  });
  const hakedis: KesinOdeme[] = acikHakedisler(sozlesmeler, hakedisler, ekIsler)
    .filter((x) => x.s.taraf === "taseron" && x.h.durum === "onay")
    .map((x) => ({ id: x.h.id, tarih: bugun, ad: `${x.s.firma} (hakediş #${x.h.no})`, tur: "Hakediş", tutarKurus: x.sonuc.net, santiyeId: x.s.santiyeId, kaynak: "hakedis" as const }));
  return [...hakedis, ...siparisler].sort((a, b) => a.tarih.localeCompare(b.tarih));
}
