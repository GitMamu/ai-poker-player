import { useState } from "react";

export type NumberField = Readonly<{
  text: string;
  setText: (text: string) => void;
  value: number;
  valid: boolean;
  min: number;
  max: number;
  step: number;
}>;

export function useNumberField(initial: number, limits: Readonly<{ min: number; max: number }>, integer = true): NumberField {
  const [text, setText] = useState(String(initial));
  const value = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(value) && (!integer || Number.isInteger(value)) &&
    value >= limits.min && value <= limits.max;
  return { text, setText, value, valid, min: limits.min, max: limits.max, step: integer ? 1 : 0.01 };
}

export function NumberInput({ label, field }: Readonly<{ label: string; field: NumberField }>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={field.min} max={field.max} step={field.step} value={field.text}
        aria-invalid={!field.valid} onChange={(event) => field.setText(event.target.value)} />
      <small className="note">{field.min.toLocaleString()}–{field.max.toLocaleString()}</small>
    </label>
  );
}

export const SEED_LIMITS = { min: 0, max: 0xffff_ffff } as const;

export function formatNumber(value: number, digits = 2): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function percent(part: number, whole: number): string {
  return whole === 0 ? "—" : `${((part / whole) * 100).toFixed(0)}%`;
}
