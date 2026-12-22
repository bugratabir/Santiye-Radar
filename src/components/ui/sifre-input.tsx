"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "./input";

/** Şifre kutusu + "göster / gizle" göz düğmesi (yazılan şifre görülebilsin, yanlış yazım azalsın). */
function SifreInput({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [gorunur, setGorunur] = React.useState(false);
  return (
    <div className="relative">
      <Input {...props} type={gorunur ? "text" : "password"} className={`pr-12 ${className ?? ""}`} />
      <button
        type="button"
        onClick={() => setGorunur((g) => !g)}
        aria-label={gorunur ? "Şifreyi gizle" : "Şifreyi göster"}
        aria-pressed={gorunur}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {gorunur ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}
export { SifreInput };
