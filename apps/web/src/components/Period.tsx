"use client";
import { useMemo, useState } from "react";
import { todayBogota } from "@/lib/format";
import { PRESETS, presetRange, type Preset } from "@/lib/period";

/** Periodo elegido en pantalla (por defecto, el mes en curso) y si es válido para pedirlo a la API. */
export function usePeriod(initial: Preset = "month") {
  const today = useMemo(() => todayBogota(), []);
  const [preset, setPreset] = useState<Preset>(initial);
  const [custom, setCustom] = useState({ from: `${today.slice(0, 8)}01`, to: today });
  const range = preset === "custom" ? custom : presetRange(preset, today);
  return { today, preset, setPreset, custom, setCustom, range, valid: range.from <= range.to, query: `from=${range.from}&to=${range.to}` };
}

export function PeriodPicker({ period }: { period: ReturnType<typeof usePeriod> }) {
  const { preset, setPreset, custom, setCustom, today } = period;
  return (
    <>
      <div className="chips" role="group" aria-label="Periodo">
        {PRESETS.map(([id, label]) => (
          <button key={id} className="chip" aria-pressed={preset === id} onClick={() => setPreset(id)}>
            {label}
          </button>
        ))}
      </div>
      {preset === "custom" && (
        <div className="dates">
          <label className="field">
            Desde
            <input className="input" type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          </label>
          <label className="field">
            Hasta
            <input className="input" type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
          </label>
        </div>
      )}
    </>
  );
}
