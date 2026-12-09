"use client";
import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

/**
 * Pencere her zaman sayfanın (tarayıcı penceresinin) tam ortasında açılır.
 * İçerik portal ile <body> sonuna taşınır; kenar menüsü veya kart içinde kalmaz.
 * Ortalamayı tam ekran bir esnek kutu yapar (translate kullanılmaz), böylece
 * ek sınıflar konumu bozamaz.
 */
function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 data-[state=open]:animate-in data-[state=open]:fade-in-0 sm:p-6">
        <DialogPrimitive.Content
          className={cn(
            "relative my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border bg-card p-5 text-card-foreground shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:zoom-in-95",
            className
          )}
          {...props}
        >
          {children}
          <DialogPrimitive.Close className="absolute top-3 right-3 grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label="Kapat">
            <X className="size-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}
function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("font-display text-xl font-semibold pr-10", className)} {...props} />;
}
function DialogDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogTitle, DialogDescription };
