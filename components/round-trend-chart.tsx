import type { RoundRecord } from "@/lib/types";
import { num } from "@/lib/format";

const W = 720;
const H = 180;
const PAD = { top: 16, right: 16, bottom: 24, left: 40 };

export function RoundTrendChart({
  rounds,
  ourSquad,
  theirSquad,
}: {
  rounds: RoundRecord[];
  ourSquad: "A" | "B";
  theirSquad: "A" | "B";
}) {
  if (rounds.length < 2) return null;

  const points = rounds.map((r) => ({
    number: r.number,
    won: r.winnerSquad === ourSquad,
    diff: r.score[ourSquad] - r.score[theirSquad],
    our: r.score[ourSquad],
    their: r.score[theirSquad],
    ourSide: r.buyType[ourSquad],
  }));

  const values = points.map((p) => p.diff);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (value: number) => PAD.top + innerH - ((value - min) / range) * innerH;

  const zeroY = y(0);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.diff)}`).join(" ");

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Saldo acumulado por round. Variou de ${min} a ${max}.`}
      >
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={zeroY}
          y2={zeroY}
          stroke="var(--color-ink-700)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <text x={PAD.left - 6} y={zeroY + 3.5} textAnchor="end" className="fill-fog-500 text-[10px]">
          0
        </text>
        <text x={PAD.left - 6} y={y(max) + 3.5} textAnchor="end" className="fill-fog-500 text-[10px]">
          {max}
        </text>
        <text x={PAD.left - 6} y={y(min) + 3.5} textAnchor="end" className="fill-fog-500 text-[10px]">
          {min}
        </text>

        <path d={path} fill="none" stroke="var(--color-win)" strokeWidth="2" strokeLinejoin="round" />

        {points.map((p, i) => (
          <g key={p.number}>
            <circle
              cx={x(i)}
              cy={y(p.diff)}
              r="4"
              fill={p.won ? "var(--color-win)" : "var(--color-ink-900)"}
              stroke={p.won ? "var(--color-win)" : "var(--color-loss)"}
              strokeWidth="2"
            >
              <title>
                Round {p.number} · {p.won ? "ganhamos" : "perdemos"} · saldo {p.diff >= 0 ? "+" : ""}
                {p.diff} ({p.our}–{p.their}) · nosso buy: {p.ourSide}
              </title>
            </circle>
          </g>
        ))}

        <text x={PAD.left} y={H - 6} className="fill-fog-500 text-[10px]">
          Round {points[0].number}
        </text>
        <text x={W - PAD.right} y={H - 6} textAnchor="end" className="fill-fog-500 text-[10px]">
          Round {points[points.length - 1].number}
        </text>
      </svg>

      <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-fog-500">
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="4" fill="var(--color-win)" />
          </svg>
          round ganho
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="3" fill="var(--color-ink-900)" stroke="var(--color-loss)" strokeWidth="2" />
          </svg>
          round perdido
        </span>
        <span>linha tracejada: empate</span>
      </figcaption>
    </figure>
  );
}

export function HalfBreakdown({
  rounds,
  ourSquad,
  ourSideOf,
}: {
  rounds: RoundRecord[];
  ourSquad: "A" | "B";
  ourSideOf: (round: RoundRecord) => "CT" | "T";
}) {
  const half = Math.ceil(rounds.length / 2);
  const halves = [
    { label: "Primeira metade", rounds: rounds.slice(0, half) },
    { label: "Segunda metade", rounds: rounds.slice(half) },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {halves.map((h) => {
        if (h.rounds.length === 0) return null;
        const won = h.rounds.filter((r) => r.winnerSquad === ourSquad).length;
        const ctRounds = h.rounds.filter((r) => ourSideOf(r) === "CT");
        const trRounds = h.rounds.filter((r) => ourSideOf(r) === "T");
        const ctWon = ctRounds.filter((r) => r.winnerSquad === ourSquad).length;
        const trWon = trRounds.filter((r) => r.winnerSquad === ourSquad).length;
        return (
          <div key={h.label} className="rounded-lg border border-ink-700 bg-ink-800/40 p-3">
            <p className="text-xs font-semibold text-fog-300">{h.label}</p>
            <p className="tnum mt-1 text-2xl font-bold">
              {won}/{h.rounds.length}
              <span className="ml-2 text-sm font-normal text-fog-500">
                {num(won / h.rounds.length, 2)} de win rate
              </span>
            </p>
            <p className="mt-1 text-[11px] text-fog-500">
              CT: {ctWon}/{ctRounds.length} · TR: {trWon}/{trRounds.length}
            </p>
          </div>
        );
      })}
    </div>
  );
}
