import type { Chat, Usage } from "../../domain/policy.js";
export type Update = {
  text?: string;
  usage?: Usage;
  finish?: "stop" | "length" | "content_filter";
  done?: boolean;
};
export type Adapter = {
  credential: string;
  build: (
    id: string,
    apiKey: string,
    chat: Chat,
    limit: number,
  ) => { url: string; headers: Record<string, string>; body: object };
  parse: (payload: unknown, stream: boolean) => Update;
};
export const tokens = (value: unknown) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value < 2 ** 31
    ? value
    : undefined;
