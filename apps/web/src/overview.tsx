import { Activity, Coins, Layers, ShieldAlert, ArrowRight } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Requests } from "./requests";
import { type Summary, type Row, surface, num, money, sum } from "./client";

const colors = [
  "#a78bfa",
  "#5eead4",
  "#60a5fa",
  "#fbbf24",
  "#fb7185",
  "#a1a1aa",
];
function ModelShare({ rows }: { rows: Row[] }) {
  const active = rows.filter((r) => r.status !== "BLOCKED");
  const total = sum(active, "count");
  const models = [...new Set(active.map((r) => r.model))]
    .map((name) => {
      const requests = active.filter((r) => r.model === name);
      return {
        name,
        count: sum(requests, "count"),
        cost: sum(requests, "cost"),
      };
    })
    .sort((a, b) => b.count - a.count);
  const slices = models.slice(0, 5);
  if (models.length > 5)
    slices.push({
      name: "その他",
      count: models.slice(5).reduce((n, r) => n + r.count, 0),
      cost: models.slice(5).reduce((n, r) => n + r.cost, 0),
    });
  return (
    <section className={surface + " min-w-0 p-5"}>
      <h2 className="text-[16px] font-semibold">モデル別リクエスト</h2>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-6">
        <div className="relative size-36 shrink-0">
          <svg viewBox="0 0 120 120" aria-hidden className="-rotate-90">
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="#303136"
              strokeWidth="11"
            />
            {slices.map((m, i) => (
              <circle
                key={m.name}
                cx="60"
                cy="60"
                r="52"
                pathLength="100"
                fill="none"
                stroke={colors[i]}
                strokeWidth="11"
                strokeDasharray={
                  Math.max(
                    0.1,
                    (100 * m.count) / total - (slices.length > 1 ? 0.65 : 0),
                  ) + " 100"
                }
                strokeDashoffset={
                  (-100 * slices.slice(0, i).reduce((n, r) => n + r.count, 0)) /
                  total
                }
              />
            ))}
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <b className="text-2xl">{num(total)}</b>
            <span className="text-[12px] text-zinc-400">送信対象</span>
          </div>
        </div>
        <div className="min-w-48 flex-1 space-y-3 text-[14px]">
          {slices.map((r, i) => (
            <div key={r.name} className="flex items-center gap-2">
              <svg width="10" height="10" className="shrink-0">
                <circle cx="5" cy="5" r="5" fill={colors[i]} />
              </svg>
              <span className="truncate" title={r.name}>
                {r.name}
              </span>
              <span className="ml-auto">{num(r.count)}件</span>
              <span className="w-24 text-right text-zinc-400">
                {money(r.cost)}
              </span>
            </div>
          ))}
          {!total && (
            <p className="text-zinc-400">送信対象のリクエストはありません。</p>
          )}
        </div>
      </div>
    </section>
  );
}

function Budgets({ summary }: { summary: Summary }) {
  const groups = new Map<string, number>();
  for (const r of summary.routes) {
    groups.set(r.org, r.orgBudget);
    groups.set(r.org + "/" + r.project, r.projectBudget);
  }
  return (
    <section className={surface + " min-w-0 p-5"}>
      <h2 className="text-[16px] font-semibold">月間予算</h2>
      <div className="mt-5 max-h-56 space-y-5 overflow-y-auto">
        {[...groups].map(([key, budget]) => {
          const [org, project] = key.split("/");
          const rows = summary.rows.filter(
            (r) => r.org === org && (!project || r.project === project),
          );
          const usage = sum(rows, "cost"),
            pending = sum(rows, "reserved");
          const fraction = budget ? (usage + pending) / budget : 1;
          return (
            <div key={key}>
              <div className="flex flex-wrap justify-between gap-1 text-[14px]">
                <span className="break-all">
                  {project ? org + " / " + project : org + " 全体"}
                </span>
                <span>
                  {money(usage + pending)}{" "}
                  <span className="text-zinc-400">/ {money(budget)}</span>
                </span>
              </div>
              <svg
                width="100%"
                height="6"
                className="my-2 rounded-full bg-white/10"
                role="img"
                aria-label={"予算使用率 " + (fraction * 100).toFixed(1) + "%"}
              >
                <rect
                  height="6"
                  rx="3"
                  width={100 * Math.min(fraction, 1) + "%"}
                  fill={fraction >= 0.9 ? "#fbbf24" : "#a78bfa"}
                />
              </svg>
              {pending > 0 && (
                <p className="text-[12px] text-zinc-400">
                  うち予約額 {money(pending)}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Overview({
  summary,
  showAll,
}: {
  summary: Summary;
  showAll: () => void;
}) {
  const { rows, from } = summary;
  const success = sum(
    rows.filter((r) => r.status === "SUCCEEDED"),
    "count",
  );
  const failed = sum(
    rows.filter((r) => r.status === "FAILED"),
    "count",
  );
  const blocked = sum(
    rows.filter((r) => r.status === "BLOCKED"),
    "count",
  );
  const metrics = [
    {
      name: "リクエスト",
      value: num(sum(rows, "count")),
      note: "成功 " + num(success) + " 件",
      icon: Activity,
    },
    {
      name: "総トークン",
      value: num(sum(rows, "input") + sum(rows, "output")),
      note:
        "入力 " +
        num(sum(rows, "input")) +
        " ・ 出力 " +
        num(sum(rows, "output")),
      icon: Layers,
    },
    {
      name: "概算費用",
      value: money(sum(rows, "cost")),
      note: "予約額 " + money(sum(rows, "reserved")),
      icon: Coins,
    },
    {
      name: "失敗・拒否",
      value: num(failed + blocked),
      note: "失敗 " + num(failed) + " 件 ・ 拒否 " + num(blocked) + " 件",
      icon: ShieldAlert,
    },
  ];
  return (
    <div className="space-y-5 tabular-nums">
      <p className="text-[14px] text-zinc-400">
        {new Date(from).toLocaleDateString("ja-JP", {
          year: "numeric",
          month: "long",
          timeZone: "UTC",
        })}{" "}
        ・ 月初から現在まで（UTC）
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ name, value, note, icon: Icon }) => (
          <section key={name} className={surface + " min-w-0 p-4 sm:p-5"}>
            <div className="flex items-center justify-between gap-2 text-[14px] text-zinc-300">
              {name}
              <Icon size={17} className="text-zinc-500" />
            </div>
            <p className="mt-4 break-all text-xl font-semibold tracking-tight sm:text-2xl">
              {value}
            </p>
            <p className="mt-1.5 text-[12px] text-zinc-400">{note}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <ModelShare rows={rows} />
        <Budgets summary={summary} />
      </div>
      <div className={surface + " overflow-hidden"}>
        <div className="flex items-center justify-between p-5">
          <h2 className="text-[16px] font-semibold">最近のリクエスト</h2>
          <Button
            label="すべて見る"
            onClick={showAll}
            size="sm"
            variant="ghost"
            endContent={<ArrowRight size={15} />}
          />
        </div>
        <Requests compact />
      </div>
    </div>
  );
}
