import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Button } from "@astryxdesign/core/Button";
import { api, cache, routeName, surface, type Route } from "./client";

export function Settings({ routes }: { routes: Route[] }) {
  const [selected, choose] = useState("");
  const route = routes.find((r) => routeName(r) === selected) ?? routes[0];
  if (!route) return <p>設定できる用途がありません。</p>;
  return (
    <div className="max-w-3xl space-y-5">
      <Selector
        label="組織 / プロジェクト / 用途"
        options={routes.map(routeName)}
        value={routeName(route)}
        onChange={choose}
        width="100%"
      />
      <Form key={routeName(route)} route={route} />
    </div>
  );
}
const fields = {
  orgBudget: "組織の月間予算（USD）",
  projectBudget: "プロジェクトの月間予算（USD）",
  perMinute: "1分あたりの上限（件）",
  maxInputBytes: "入力上限（バイト）",
  maxOutputTokens: "出力上限（トークン）",
};
function Form({ route }: { route: Route }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(Object.entries(route).map(([k, v]) => [k, String(v)])),
  );
  const save = useMutation({
    mutationFn: async () => {
      const config = Object.fromEntries(
        Object.keys(fields).map((k) => [k, Number(values[k])]),
      );
      await api(
        "admin/settings",
        {
          org: route.org,
          project: route.project,
          purpose: route.purpose,
          model: values.model,
          ...config,
        },
        "PUT",
      );
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ["summary"] }),
  });
  function edit(k: string, v: string) {
    save.reset();
    setValues((prev) => ({ ...prev, [k]: v }));
  }
  const inputs = Object.entries(fields).map(([field, label]) => (
    <TextInput
      key={field}
      label={label}
      width="100%"
      value={values[field]}
      onChange={(v) => edit(field, v)}
      inputMode={field.endsWith("Budget") ? "decimal" : "numeric"}
    />
  ));
  const valid = Object.keys(fields).every((k) =>
    (k.endsWith("Budget") ? /^\d+(\.\d{1,8})?$/ : /^[1-9]\d*$/).test(values[k]),
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save.mutate();
      }}
      className="space-y-5"
    >
      <section className={surface + " space-y-5 p-6"}>
        <h2 className="text-[16px] font-semibold">用途別の設定</h2>
        <Selector
          label="既定モデル"
          options={route.models}
          value={values.model}
          onChange={(v) => edit("model", v)}
          width="100%"
        />
        <div className="grid gap-4 lg:grid-cols-3">{inputs.slice(2)}</div>
      </section>
      <section className={surface + " space-y-4 p-6"}>
        <h2 className="text-[16px] font-semibold">月間予算</h2>
        <p className="text-[14px] leading-6 text-zinc-400">
          予算は同じ組織・プロジェクトに属する全用途で共有します。毎月1日
          00:00（UTC）に集計を開始し、いずれかの予算を使い切ると新規リクエストを停止します。
        </p>
        <div className="grid gap-4 sm:grid-cols-2">{inputs.slice(0, 2)}</div>
      </section>
      <div className="flex flex-wrap items-center justify-end gap-4 text-[14px]">
        <span role="status">
          {!valid
            ? "予算は0以上、その他は正の整数を入力してください。"
            : (save.error?.message ??
              (save.isSuccess ? "設定を保存しました。" : ""))}
        </span>
        <Button
          type="submit"
          variant="primary"
          label="変更を保存"
          isDisabled={!valid}
          isLoading={save.isPending}
        />
      </div>
    </form>
  );
}
