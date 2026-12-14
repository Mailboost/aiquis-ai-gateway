import { createRoot } from "react-dom/client";
import { useState } from "react";
import {
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import {
  createRouter,
  createRootRoute,
  createRoute,
  RouterProvider,
} from "@tanstack/react-router";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import {
  ChartPie,
  History,
  SlidersHorizontal,
  LogOut,
  RefreshCw,
  ChevronRight,
  LockKeyhole,
  Menu,
  X,
  Workflow,
} from "lucide-react";
import { api, cache, surface, type Summary } from "./client";
import { Overview } from "./overview";
import { Requests } from "./requests";
import { Settings } from "./settings";
import "./styles.css";

const pages = {
  overview: { label: "利用状況", icon: ChartPie },
  requests: { label: "リクエスト履歴", icon: History },
  settings: { label: "モデルと予算", icon: SlidersHorizontal },
};
type Page = keyof typeof pages;
const tabs = Object.keys(pages) as Page[];
const root = createRootRoute();
const route = createRoute({
  getParentRoute: () => root,
  path: "/",
  validateSearch: (s: Record<string, unknown>) => ({
    page: tabs.find((x) => x === s.page) ?? ("overview" as Page),
  }),
  component: App,
});
const router = createRouter({ routeTree: root.addChildren([route]) });
function go(page: Page) {
  void router.navigate({ to: "/", search: { page } });
}
function Logo() {
  return (
    <span className="text-[18px] font-bold tracking-[0.13em] text-white">
      AI<span className="text-violet-400">Q</span>UIS
    </span>
  );
}

function Login({ local }: { local: boolean }) {
  const [token, setToken] = useState("");
  const auth = useMutation({
    mutationFn: () => api("auth/local", { token }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["session"] }),
  });
  return (
    <div className="grid min-h-screen place-items-center p-5">
      <div className={surface + " w-full max-w-sm space-y-6 p-8"}>
        <Logo />
        <div>
          <h1 className="text-2xl font-semibold">AI Gateway</h1>
          <p className="mt-2 text-[14px] text-zinc-400">
            管理コンソールにログイン
          </p>
        </div>
        <Button
          label="AIQUIS IdP でログイン"
          href="/api/auth/login"
          variant="primary"
          width="100%"
          icon={<LockKeyhole size={16} />}
        />
        {local && (
          <form
            className="space-y-3 border-t border-white/10 pt-5"
            onSubmit={(e) => {
              e.preventDefault();
              auth.mutate();
            }}
          >
            <TextInput
              label="ローカル開発用トークン"
              type="password"
              value={token}
              onChange={setToken}
              width="100%"
            />
            <Button
              label="ローカルでログイン"
              type="submit"
              isLoading={auth.isPending}
              width="100%"
            />
            {auth.error && (
              <p role="alert" className="text-rose-300">
                {auth.error.message}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
function App() {
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () =>
      api<{ subject: string | null; local: boolean }>("auth/session"),
  });
  if (session.error) return <p className="p-8">{session.error.message}</p>;
  if (!session.data) return <p className="p-8">読み込み中…</p>;
  if (!session.data.subject) return <Login local={session.data.local} />;
  return <Console subject={session.data.subject} />;
}
function Console({ subject }: { subject: string }) {
  const { page }: { page: Page } = route.useSearch();
  const [open, setOpen] = useState(false);
  const summary = useQuery({
    queryKey: ["summary"],
    queryFn: () => api<Summary>("admin/summary"),
    refetchInterval: 60000,
  });
  const logout = useMutation({
    mutationFn: () => api("auth/logout", {}),
    onSuccess: () => {
      cache.clear();
      location.assign("/");
    },
  });
  const navigate = (view: Page) => {
    go(view);
    setOpen(false);
  };
  return (
    <div className="min-h-screen md:grid md:grid-cols-[224px_minmax(0,1fr)]">
      {open && (
        <button
          aria-label="閉じる"
          className="fixed inset-0 z-10 bg-black/60 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={
          (open ? "flex" : "hidden") +
          " fixed inset-y-0 left-0 z-20 h-dvh w-56 flex-col border-r border-white/10 bg-[#17181b] md:sticky md:top-0 md:flex"
        }
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <Logo />
          <button
            className="md:hidden"
            aria-label="メニューを閉じる"
            onClick={() => setOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 px-2 pt-4">
          <SideNav aria-label="ナビゲーション" className="w-full">
            <SideNavSection title="モニタリング">
              {tabs.slice(0, 2).map((t) => {
                const Icon = pages[t].icon;
                return (
                  <SideNavItem
                    key={t}
                    label={pages[t].label}
                    icon={<Icon size={17} />}
                    isSelected={t === page}
                    onClick={() => navigate(t)}
                  />
                );
              })}
            </SideNavSection>
            <SideNavSection title="管理">
              <SideNavItem
                label={pages.settings.label}
                icon={<SlidersHorizontal size={17} />}
                isSelected={page === "settings"}
                onClick={() => navigate("settings")}
              />
            </SideNavSection>
          </SideNav>
        </div>
        <div className="flex items-center gap-2.5 border-t border-white/10 p-4">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-400/20 text-violet-200">
            {subject[0].toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px]" title={subject}>
              {subject}
            </p>
            <span className="text-[12px] text-zinc-400">管理者</span>
          </div>
          <Button
            label="ログアウト"
            isIconOnly
            variant="ghost"
            icon={<LogOut size={16} />}
            onClick={() => logout.mutate()}
          />
        </div>
        {logout.error && <p role="alert">ログアウトに失敗しました</p>}
      </aside>
      <div className="min-w-0">
        <header className="flex h-14 items-center gap-3 border-b border-white/10 px-5 text-[14px] sm:px-8">
          <button
            className="md:hidden"
            aria-label="メニュー"
            onClick={() => setOpen(true)}
          >
            <Menu size={20} />
          </button>
          <Workflow className="text-violet-400" size={19} />
          <span className="font-semibold">AI Gateway</span>
          <ChevronRight size={14} className="text-zinc-600" />
          <span className="text-zinc-400">{pages[page].label}</span>
          <div className="ml-auto">
            <Button
              variant="ghost"
              label="最新の情報に更新"
              icon={<RefreshCw size={16} />}
              isIconOnly
              isLoading={summary.isFetching}
              onClick={() => {
                void cache.invalidateQueries();
              }}
            />
          </div>
        </header>
        <main className="mx-auto max-w-[1420px] space-y-6 px-4 py-7 sm:px-8 lg:px-12 lg:py-10">
          <h1 className="text-2xl font-semibold tracking-tight">
            {pages[page].label}
          </h1>
          {summary.error && <p role="alert">{summary.error.message}</p>}
          {page === "requests" ? (
            <Requests />
          ) : summary.data ? (
            page === "overview" ? (
              <Overview
                summary={summary.data}
                showAll={() => navigate("requests")}
              />
            ) : (
              <Settings routes={summary.data.routes} />
            )
          ) : summary.isLoading ? (
            <p>読み込み中…</p>
          ) : null}
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <Theme theme={neutralTheme} mode="dark">
    <div className="min-h-screen bg-[#101114] text-zinc-100 antialiased">
      <QueryClientProvider client={cache}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </div>
  </Theme>,
);
