import { QueryClient } from "@tanstack/react-query";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } },
});
export async function api<T>(
  path: string,
  data?: unknown,
  method = "POST",
): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    data === undefined
      ? {}
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  if (res.status === 401 && path.startsWith("admin/")) {
    cache.clear();
    location.reload();
  }
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "認証情報を確認してください。"
        : res.status === 400
          ? "入力値を確認してください。"
          : "処理に失敗しました。接続と設定を確認してください。",
    );
  return res.json();
}
export type Route = {
  org: string;
  project: string;
  purpose: string;
  model: string;
  models: string[];
  orgBudget: number;
  projectBudget: number;
  perMinute: number;
  maxInputBytes: number;
  maxOutputTokens: number;
};
export type Row = {
  org: string;
  project: string;
  provider: string;
  model: string;
  count: number;
  cost: number;
  reserved: number;
  output: number;
  input: number;
  status: Status;
};
export type Summary = { routes: Route[]; rows: Row[]; from: string };
export const statuses = {
  SUCCEEDED: "成功",
  FAILED: "失敗",
  BLOCKED: "拒否",
  PENDING: "処理中",
};
type Status = keyof typeof statuses;
export type RecordItem = {
  id: string;
  org: string;
  project: string;
  purpose: string;
  actor: string;
  model: string;
  provider: string;
  status: Status;
  durationMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cost: string | null;
  reserved: string;
  createdAt: string;
  error: string | null;
};
export const money = (v: number) =>
  v > 0 && v < 0.000001
    ? "<$0.000001"
    : v.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 6,
      });
export const num = (v: number) => v.toLocaleString("ja-JP");
export const surface = "rounded-[12px] border border-white/10 bg-[#191a1e]";
export const columns = "whitespace-nowrap px-5 py-3 text-left font-medium";
export const routeName = (r: Route) =>
  [r.org, r.project, r.purpose].join(" / ");
export const sum = (
  rows: Row[],
  field: "input" | "output" | "count" | "cost" | "reserved",
) => rows.reduce((s, r) => s + r[field], 0);
