"use client";
import type { InputHTMLAttributes } from "react";

/**
 * Campo de pesos: se escribe solo con números y se ve con puntos de miles («45.000»). Por fuera trabaja con los dígitos
 * (sin puntos), así el resto del formulario hace `Number(valor)` sin pensar en el formato.
 */
export function MoneyInput({ value, onChange, className = "", ...rest }: { value: string; onChange: (digits: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode">) {
  const digits = value.replace(/\D/g, "");
  return (
    <span className="money-in">
      <span aria-hidden>$</span>
      <input
        {...rest}
        className={`input num ${className}`}
        inputMode="numeric"
        autoComplete="off"
        value={digits ? Number(digits).toLocaleString("es-CO") : ""}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 9))}
      />
    </span>
  );
}
