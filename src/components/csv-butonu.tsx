"use client";
import * as React from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { csvIndir, type CsvDeger } from "@/lib/csv";

/** Tablonun verisini Excel'de açılan CSV olarak indirir. Veri tıklanınca üretilir. */
export function CsvButonu({ dosyaAdi, basliklar, satirlar, etiket = "Excel'e aktar", className }: {
  dosyaAdi: string;
  basliklar: string[];
  satirlar: () => CsvDeger[][];
  etiket?: string;
  className?: string;
}) {
  return (
    <Button type="button" variant="outline" className={className} onClick={() => csvIndir(dosyaAdi, basliklar, satirlar())}>
      <FileDown />
      {etiket}
    </Button>
  );
}
