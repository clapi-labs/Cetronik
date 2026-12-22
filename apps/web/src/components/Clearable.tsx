"use client";
import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * La ✕ para borrar lo escrito en una caja de texto. No borra de una: pregunta «Borrar · No», por si se tocó sin querer.
 * Solo aparece cuando hay algo escrito. Al borrar, el cursor vuelve a la caja.
 */
export function ClearX({ show, label, onClear, disabled }: { show: boolean; label: string; onClear: () => void; disabled?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!show || disabled) return null;

  const focusBox = (e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) =>
    e.currentTarget.closest(".clearable, .money-in")?.querySelector<HTMLElement>("input, textarea")?.focus();

  if (!asking) {
    return (
      <button type="button" className="clear-x" aria-label={`Borrar ${label}`} onClick={() => setAsking(true)}>
        <X size={16} aria-hidden />
      </button>
    );
  }
  return (
    <span className="clear-ask" role="group" aria-label={`¿Borrar ${label}?`} onKeyDown={(e) => e.key === "Escape" && (setAsking(false), focusBox(e))}>
      <button
        type="button"
        className="yes"
        onClick={(e) => {
          setAsking(false);
          onClear();
          focusBox(e);
        }}
      >
        Borrar
      </button>
      {/* «No» recibe el foco: si se toca Enter sin mirar, no se borra nada. */}
      <button type="button" autoFocus onClick={(e) => (setAsking(false), focusBox(e))}>
        No
      </button>
    </span>
  );
}

/** Envuelve una caja de texto (input o textarea) y le pone la ✕ para borrar con confirmación. */
export function Clearable({ value, onClear, label, disabled, multiline, children }: { value: string; onClear: () => void; label: string; disabled?: boolean; multiline?: boolean; children: ReactNode }) {
  return (
    <span className={`clearable${multiline ? " multi" : ""}`}>
      {children}
      <ClearX show={value.trim() !== ""} label={label} onClear={onClear} disabled={disabled} />
    </span>
  );
}
