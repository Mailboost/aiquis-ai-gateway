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
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import japanese from "@astryxdesign/core/locales/ja-JP.generated.js";
import { ConsoleShell, tabs, type Page } from "./navigation";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { LockKeyhole } from "lucide-react";
import { api, cache, surface, type Summary } from "./client";
import { Overview } from "./overview";
import { Requests } from "./requests";
import { Settings } from "./settings";
import "./styles.css";

const root = createRootRoute();
const route = createRoute({
  getParentRoute: () => root,
  path: "/",
  validateSearch: (s: Record<string, unknown>) => ({
    workspace: typeof s.workspace === "string" ? s.workspace : undefined,
    page: tabs.find((x) => x === s.page) ?? ("overview" as Page),
  }),
  component: App,
});
const router = createRouter({ routeTree: root.addChildren([route]) });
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
  const { page, workspace: requested }: { page: Page; workspace?: string } =
    route.useSearch();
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
  const routes = summary.data?.routes ?? [];
  const allProjects = Array.from(
    new Set(routes.map((r) => r.org + "/" + r.project)),
  );
  const orgs = Array.from(new Set(routes.map((r) => r.org)));
  const workspace =
    requested === undefined
      ? allProjects.length === 1
        ? allProjects[0]
        : orgs.length === 1
          ? orgs[0]
          : ""
      : allProjects.includes(requested) || orgs.includes(requested)
        ? requested
        : "";
  const [org, project] = workspace.split("/");
  const scopedRoutes = routes.filter(
    (r) => (!org || r.org === org) && (!project || r.project === project),
  );
  function navigate(page: Page, next = workspace) {
    void router.navigate({ to: "/", search: { page, workspace: next } });
  }
  return (
    <ConsoleShell
      subject={subject}
      routes={routes}
      workspace={workspace}
      navigate={navigate}
      page={page}
      logout={() => logout.mutate()}
      signingOut={logout.isPending}
    >
      {logout.error && <p role="alert">ログアウトに失敗しました</p>}
      {summary.error && <p role="alert">{summary.error.message}</p>}
      {summary.data ? (
        page === "requests" ? (
          <Requests workspace={workspace} />
        ) : page === "overview" ? (
          <Overview
            summary={{ ...summary.data, routes: scopedRoutes }}
            workspace={workspace}
            showAll={() => navigate("requests")}
          />
        ) : (
          <Settings key={workspace} routes={scopedRoutes} />
        )
      ) : summary.isLoading ? (
        <p>読み込み中…</p>
      ) : null}
    </ConsoleShell>
  );
}
createRoot(document.getElementById("root")!).render(
  <InternationalizationProvider locale="ja-JP" messages={{ "ja-JP": japanese }}>
    <Theme theme={neutralTheme} mode="dark">
      <div className="min-h-screen bg-[#101114] text-zinc-100 antialiased">
        <QueryClientProvider client={cache}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </div>
    </Theme>
  </InternationalizationProvider>,
);
