"use client";

import { useState } from "react";

/**
 * "Part au budget" and "Part du compte bloqué" always add up to 100 %, so either one can be typed and the other follows
 * (client, 16 Dec: he needs to set the blocked share to 0 %). Only the budget share is submitted: it is the stored value.
 */
export function SharePair({ name, label, defaultValue }: { name: string; label: string; defaultValue: number }) {
  const [budget, setBudget] = useState(String(defaultValue));
  const [blocked, setBlocked] = useState(String(100 - defaultValue));
  const type = (raw: string, setOwn: (value: string) => void, setOther: (value: string) => void) => {
    setOwn(raw);
    const value = Number(raw);
    if (raw !== "" && Number.isInteger(value) && value >= 0 && value <= 100) setOther(String(100 - value));
  };
  const field = (text: string, value: string, onChange: (raw: string) => void, fieldName?: string) => (
    <label className="ad-field">
      <span>{text}</span>
      <span className="ad-num"><input type="number" name={fieldName} value={value} min={0} max={100} step={1} onChange={(event) => onChange(event.target.value)} aria-label={text} required /><em style={{ position: "absolute", right: 12, top: 12, fontStyle: "normal", color: "#6b6f76" }}>%</em></span>
    </label>
  );
  return <>
    {field(label, budget, (raw) => type(raw, setBudget, setBlocked), name)}
    {field("Part du compte bloqué", blocked, (raw) => type(raw, setBlocked, setBudget))}
  </>;
}
