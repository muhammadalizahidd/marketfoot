/** Platform money standard (3 decimals). */
const M = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} M€`;
/** Axis ticks are a scale, not amounts: "13,5 M€", "12 M€". */
const tick = (value: number) => `${(value / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 3 })} M€`;
const steps = [10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000];

/**
 * Owned-player value chart (Figma "Player Form (in my team)", right column): the Marketfoot value at each matchday,
 * green line over a light green area, the latest point marked, and a blue "Mon achat" marker at the purchase.
 */
export function ValueChart({ points, purchase }: { points: { day: number; value: number }[]; purchase?: { index: number; value: number } }) {
  // Card-local geometry in CSS px (design: 586.5 × 196).
  const width = 586, height = 196, gridLeft = 66.5, gridRight = 542, top = 11, bottom = 181, firstX = 97, lastX = 540;
  if (!points.length) {
    return <section className="pf-card-box pf-vchart" aria-label="Évolution de la valeur"><p className="pf-empty">La courbe de valeur démarre avec la première journée.</p></section>;
  }
  const values = [...points.map((p) => p.value), ...(purchase ? [purchase.value] : [])];
  const min = Math.min(...values), max = Math.max(...values);
  // At most 8 horizontal lines, on a round step.
  const step = steps.find((s) => Math.ceil(max / s) - Math.floor(min / s) <= 7) ?? steps[steps.length - 1];
  let lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  if (hi === lo) { lo -= step; hi += step; }
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => hi - i * step);
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const span = Math.max(1, points.length - 1);
  const x = (i: number) => (points.length === 1 ? (firstX + lastX) / 2 : firstX + (i / span) * (lastX - firstX));
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const last = points[points.length - 1];
  const labelEvery = points.length > 17 ? 2 : 1;

  const marker = purchase && (() => {
    const mx = x(Math.min(purchase.index, points.length - 1)), my = y(purchase.value);
    const text = `Mon achat : ${M(purchase.value)}`;
    const w = text.length * 5.6 + 16, h = 20.5;
    const lx = Math.min(Math.max(mx - w / 2, gridLeft), gridRight - w);
    const below = my < 16.5 + h + 12;
    const ly = below ? my + 12 : 16.5;
    return (
      <g>
        <line x1={mx} x2={mx} y1={below ? my + 5 : ly + h} y2={below ? ly : my - 5} stroke="#1565ff" strokeWidth="1" strokeDasharray="2 2" />
        <rect x={lx} y={ly} width={w} height={h} rx="3" fill="#1565ff" />
        <text x={lx + w / 2} y={ly + 14} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">{text}</text>
        <circle cx={mx} cy={my} r="5" fill="#1565ff" />
      </g>
    );
  })();

  return (
    <section className="pf-card-box pf-vchart" aria-label="Évolution de la valeur">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Valeur par journée, de ${M(points[0].value)} (J${points[0].day}) à ${M(last.value)} (J${last.day})`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={gridLeft} x2={gridRight} y1={y(t)} y2={y(t)} stroke="#ececec" />
            <text x={gridLeft - 14} y={y(t) + 3} fontSize="7.5" textAnchor="end" fill="#444">{tick(t)}</text>
          </g>
        ))}
        <path d={`${line}L${x(points.length - 1).toFixed(1)},${bottom}L${x(0).toFixed(1)},${bottom}Z`} fill="#10c64a" opacity="0.1" />
        <path d={line} fill="none" stroke="#10c64a" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(points.length - 1)} cy={y(last.value)} r="5" fill="#10c64a"><title>{`J${last.day} · ${M(last.value)}`}</title></circle>
        {points.map((p, i) => (
          <g key={p.day}>
            {i % labelEvery === 0 && <text x={x(i)} y={height - 4} fontSize="8" textAnchor="middle" fill="#777">J{p.day}</text>}
            <circle cx={x(i)} cy={y(p.value)} r="6" fill="transparent"><title>{`J${p.day} · ${M(p.value)}`}</title></circle>
          </g>
        ))}
        {marker}
      </svg>
    </section>
  );
}
