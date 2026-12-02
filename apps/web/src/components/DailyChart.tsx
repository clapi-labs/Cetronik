import { money, moneyShort } from "@/lib/format";

interface Point {
  day: string;
  income: number;
  expenses: number;
}

const INCOME = "#1f7a5c";
const EXPENSE = "#c8501b";

const dayLabel = (d: string) => {
  const [, m, day] = d.split("-");
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${Number(day)} ${months[Number(m) - 1]}`;
};

/** Ingresos y gastos por día. Los dos van etiquetados con texto además del color. */
export default function DailyChart({ data }: { data: Point[] }) {
  const W = 600;
  const H = 190;
  const padL = 58;
  const padB = 22;
  const padT = 8;
  const max = Math.max(1, ...data.flatMap((p) => [p.income, p.expenses]));
  const nice = niceCeil(max);
  const plotW = W - padL - 4;
  const plotH = H - padB - padT;
  const slot = plotW / data.length;
  const bar = Math.max(2, Math.min(14, slot * 0.38));
  const y = (v: number) => padT + plotH - (v / nice) * plotH;
  const ticks = [0, nice / 2, nice];
  const totalIncome = data.reduce((a, p) => a + p.income, 0);
  const totalExpenses = data.reduce((a, p) => a + p.expenses, 0);
  const labelIdx = data.length <= 3 ? data.map((_, i) => i) : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <div>
      <div className="legend">
        <span><i style={{ background: INCOME }} />Ingresos</span>
        <span><i style={{ background: EXPENSE }} />Gastos</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Ingresos ${money(totalIncome)} y gastos ${money(totalExpenses)} por día`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 4} y1={y(t)} y2={y(t)} stroke="#e3e6eb" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{moneyShort(t)}</text>
          </g>
        ))}
        {data.map((p, i) => {
          const cx = padL + slot * i + slot / 2;
          return (
            <g key={p.day}>
              <title>{`${dayLabel(p.day)}: ingresos ${money(p.income)}, gastos ${money(p.expenses)}`}</title>
              {p.income > 0 && <rect x={cx - bar - 0.5} y={y(p.income)} width={bar} height={y(0) - y(p.income)} rx="2" fill={INCOME} />}
              {p.expenses > 0 && <rect x={cx + 0.5} y={y(p.expenses)} width={bar} height={y(0) - y(p.expenses)} rx="2" fill={EXPENSE} />}
            </g>
          );
        })}
        {labelIdx.map((i) => (
          <text key={i} x={padL + slot * i + slot / 2} y={H - 5} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize="11" fill="#6b7280">
            {dayLabel(data[i]!.day)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function niceCeil(v: number): number {
  const pow = 10 ** Math.floor(Math.log10(v));
  const f = v / pow;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return step * pow;
}
