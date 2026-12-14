import { useState, useEffect } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import {
  api,
  columns,
  money,
  num,
  surface,
  statuses,
  type RecordItem,
} from "./client";

function Item({ row: r }: { row: RecordItem }) {
  const [expanded, toggle] = useState(false);
  const variant = {
    SUCCEEDED: "success",
    FAILED: "error",
    PENDING: "info",
    BLOCKED: "warning",
  } as const;
  const time = new Date(r.createdAt).toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const badge = (
    <Badge variant={variant[r.status]} label={statuses[r.status]} />
  );
  const amount = r.cost === null ? "—" : money(Number(r.cost));
  const Icon = expanded ? ChevronDown : ChevronRight;
  return (
    <>
      <tr className="border-t border-white/5 text-zinc-300 hover:bg-white/[.025]">
        <td className="lg:hidden px-4 py-3" colSpan={7}>
          <button
            aria-expanded={expanded}
            onClick={() => toggle(!expanded)}
            className="w-full text-left space-y-1.5"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold text-zinc-100">
                {r.model}
              </span>
              {badge}
            </span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-zinc-400">
              <span>{time}</span>
              <span className="truncate">{r.purpose}</span>
              <span className="ml-auto">{amount}</span>
              <Icon size={14} />
            </span>
          </button>
        </td>
        <td className={columns + " hidden lg:table-cell"}>
          <button
            className="flex cursor-pointer items-center gap-2 whitespace-nowrap"
            aria-expanded={expanded}
            onClick={() => toggle(!expanded)}
          >
            <Icon size={14} />
            {time}
          </button>
        </td>
        <td className={columns + " hidden max-w-0 w-[14%] lg:table-cell"}>
          <span className="block truncate" title={r.purpose}>
            {r.purpose}
          </span>
        </td>
        <td className={columns + " hidden max-w-0 w-[20%] lg:table-cell"}>
          <span className="block truncate" title={r.model}>
            {r.model}
          </span>
        </td>
        <td className={columns + " hidden lg:table-cell"}>{badge}</td>
        <td className={columns + " hidden lg:table-cell"}>
          {r.inputTokens === null && r.outputTokens === null
            ? "—"
            : num((r.inputTokens ?? 0) + (r.outputTokens ?? 0))}
        </td>
        <td className={columns + " hidden lg:table-cell"}>
          {r.durationMs === null ? "—" : num(r.durationMs) + " ms"}
        </td>
        <td className={columns + " hidden lg:table-cell"}>{amount}</td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={7} className="bg-white/[.025] px-6 py-4">
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {Object.entries({
                リクエストID: r.id,
                "組織 / プロジェクト": r.org + " / " + r.project,
                実行者: r.actor,
                実行日時: new Date(r.createdAt).toLocaleString("ja-JP"),
                "入力 / 出力":
                  (r.inputTokens ?? "—") + " / " + (r.outputTokens ?? "—"),
                エラー: r.error ?? "—",
                予約額: money(Number(r.reserved)),
                所要時間:
                  r.durationMs === null ? "—" : num(r.durationMs) + " ms",
                用途: r.purpose,
                モデル: r.model,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-zinc-400">{k}</dt>
                  <dd className="mt-1 break-all">{v}</dd>
                </div>
              ))}
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

export function Requests({
  compact = false,
  workspace,
}: {
  compact?: boolean;
  workspace: string;
}) {
  const [text, setText] = useState(""),
    [status, filter] = useState("すべて"),
    [q, search] = useState("");
  useEffect(() => {
    const t = setTimeout(() => search(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);
  const result = useInfiniteQuery({
    queryKey: ["requests", workspace, q, status],
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ q });
      const [org, project] = workspace.split("/");
      if (org) params.set("org", org);
      if (project) params.set("project", project);
      const code = Object.entries(statuses).find(([, v]) => status === v)?.[0];
      if (code) params.set("status", code);
      if (pageParam) params.set("cursor", pageParam);
      return api<{ rows: RecordItem[]; next: string | null }>(
        "admin/requests?" + params,
      );
    },
    getNextPageParam: (page) => page.next,
    refetchInterval: 60000,
  });
  const rows = result.data?.pages.flatMap((page) => page.rows) ?? [];
  return (
    <div className={compact ? "" : surface + " overflow-hidden"}>
      {!compact && (
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:gap-4 sm:p-5">
          <div className="min-w-0 flex-1">
            <TextInput
              type="search"
              label="履歴を検索"
              isLabelHidden
              width="100%"
              startIcon={<Search size={16} />}
              hasClear
              placeholder="ID・実行者・用途・モデル"
              value={text}
              onChange={(value) => setText(value.slice(0, 128))}
            />
          </div>
          <div className="sm:w-40">
            <Selector
              label="ステータス"
              isLabelHidden
              width="100%"
              value={status}
              options={["すべて", ...Object.values(statuses)]}
              onChange={filter}
            />
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full table-fixed lg:table-auto text-[14px] lg:text-[13px] xl:text-[14px] tabular-nums">
          <thead className="hidden lg:table-header-group bg-white/[.035] whitespace-nowrap text-[12px] text-zinc-400">
            <tr>
              {[
                "日時",
                "用途",
                "モデル",
                "ステータス",
                "トークン",
                "所要時間",
                "概算費用",
              ].map((k) => (
                <th key={k} className={columns}>
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(compact ? rows.slice(0, 5) : rows).map((row) => (
              <Item key={row.id} row={row} />
            ))}
          </tbody>
        </table>
      </div>
      {(!rows.length || result.error) && (
        <p className="p-8 text-center text-[14px] text-zinc-400">
          {result.isLoading
            ? "読み込み中…"
            : (result.error?.message ?? "該当するリクエストはありません。")}
        </p>
      )}
      {!compact && result.hasNextPage && (
        <div className="p-4 text-center">
          <Button
            label="さらに読み込む"
            isLoading={result.isFetchingNextPage}
            onClick={() => void result.fetchNextPage()}
          />
        </div>
      )}
    </div>
  );
}
