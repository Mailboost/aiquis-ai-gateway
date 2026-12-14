import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Drawer, DrawerHeader } from "@astryxdesign/core/Drawer";
import { Kbd } from "@astryxdesign/core/Kbd";
import { TextInput } from "@astryxdesign/core/TextInput";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuDivider,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@astryxdesign/core/DropdownMenu";
import {
  Activity,
  Box,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleUserRound,
  House,
  Layers,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
} from "lucide-react";
import { cache, type Route } from "./client";

export const pages = {
  overview: {
    label: "利用状況",
    icon: House,
    terms: "概要 ホーム 費用 トークン usage dashboard",
  },
  requests: {
    label: "リクエスト履歴",
    icon: Activity,
    terms: "ログ 利用履歴 エラー logs requests",
  },
  settings: {
    label: "モデルと予算",
    icon: Settings,
    terms: "設定 利用制限 レート 上限 課金 GPT Claude Gemini models budget",
  },
};
export type Page = keyof typeof pages;
export const tabs = Object.keys(pages) as Page[];
type Navigate = (page: Page, workspace?: string) => void;
type NavigationProps = {
  page: Page;
  workspace: string;
  routes: Route[];
  subject: string;
  navigate: Navigate;
  logout: () => void;
  signingOut: boolean;
};
const muted = "text-[color:var(--color-text-secondary)]";
const hover = "hover:bg-[var(--color-overlay-hover)]";
const popover = {
  presentation: "popover",
  alignment: "start",
  placement: "below",
} as const;

function Workspace({ routes, workspace, navigate, page }: NavigationProps) {
  const [org, project] = workspace.split("/");
  const projects = Array.from(
    new Set(
      routes
        .filter((r) => !org || org === r.org)
        .map((r) => r.org + "/" + r.project),
    ),
  );
  const label = project || "全プロジェクト";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const environment = local ? "Local" : location.hostname;
  const trigger =
    "min-w-0! px-[3px]! sm:px-1.5! text-[12px]! sm:text-[14px]! rounded-[6px]! h-9! sm:h-7!";
  return (
    <div className="flex min-w-0 items-center gap-0.5 sm:gap-[7px]">
      <DropdownMenu
        {...popover}
        menuWidth={256}
        header={
          <p className={"break-all px-2 py-1 text-[12px] " + muted}>
            {org || "すべての組織"}
          </p>
        }
        renderTrigger={(props) => (
          <Button
            {...props}
            label={"プロジェクト（" + label + "）"}
            size="sm"
            variant="ghost"
            className={trigger + " max-w-64! font-[650]!"}
          >
            <span className="flex min-w-0 items-center gap-[3px] sm:gap-[7px]">
              <span className="truncate leading-normal">{label}</span>
              <ChevronsUpDown size={12} className={"shrink-0 " + muted} />
            </span>
          </Button>
        )}
      >
        <DropdownMenuRadioGroup
          label="プロジェクト"
          value={workspace || "*"}
          onChange={(value) => navigate(page, value === "*" ? "" : value)}
        >
          <DropdownMenuRadioItem value={org || "*"} label="全プロジェクト" />
          {projects.map((id) => {
            const [team, name] = id.split("/");
            return (
              <DropdownMenuRadioItem
                key={id}
                value={id}
                label={name}
                description={org ? undefined : team}
              />
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenu>
      <span className={"text-[14px] " + muted} aria-hidden>
        /
      </span>
      <DropdownMenu
        {...popover}
        menuWidth={224}
        header={
          <div className="grid gap-1 p-2 text-[13px]">
            <strong>接続中の環境</strong>
            <span className={"break-all " + muted}>{location.origin}</span>
          </div>
        }
        renderTrigger={(props) => (
          <Button
            {...props}
            variant="ghost"
            size="sm"
            label={"環境（" + environment + "）"}
            className={
              trigger + " shrink-0! max-w-[40%]! sm:max-w-48! font-normal!"
            }
          >
            <span className="flex min-w-0 items-center gap-[3px] sm:gap-[7px]">
              <Box
                size={15}
                className={"shrink-0 " + (local ? muted : "text-teal-500")}
                strokeDasharray={local ? "3 3" : undefined}
              />
              <span className="hidden min-[375px]:block truncate leading-normal">
                {environment}
              </span>
              <ChevronsUpDown size={12} className={"shrink-0 " + muted} />
            </span>
          </Button>
        )}
      >
        <DropdownMenuDivider />
        <DropdownMenuItem
          label="最新の情報に更新"
          icon={<RefreshCw size={16} />}
          onClick={() => void cache.invalidateQueries()}
        />
      </DropdownMenu>
    </div>
  );
}

function SearchPages({ navigate }: { navigate: Navigate }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  function change(value: boolean) {
    setOpen(value);
    if (!value) setQuery("");
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.shiftKey ||
        e.isComposing ||
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== "k"
      )
        return;
      if (document.querySelector("dialog[open]") && !open) return;
      e.preventDefault();
      if (open) input.current?.focus();
      else setOpen(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [open]);
  const terms = query.trim().toLowerCase().split(/\s+/);
  const found = tabs.filter((tab) =>
    terms.every((term) =>
      (pages[tab].label + " " + pages[tab].terms).toLowerCase().includes(term),
    ),
  );
  function jump(page: Page) {
    change(false);
    navigate(page);
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        label="設定を検索"
        aria-keyshortcuts="Meta+K Control+K"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => change(true)}
        className={
          "h-[34px]! min-w-[34px]! px-0! sm:px-2.5! sm:border! sm:border-[color:var(--color-border)]! rounded-[8px]! text-[13px]! font-normal! " +
          muted
        }
      >
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Search size={16} />
          <span className="hidden sm:inline">設定を検索</span>
          <span className="hidden md:inline">
            <Kbd
              keys={
                /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K"
              }
            />
          </span>
        </span>
      </Button>
      <Dialog isOpen={open} onOpenChange={change} width={480} padding={0}>
        <div className="px-5 py-4">
          <DialogHeader title="設定を検索" onOpenChange={change} />
        </div>
        <form
          role="search"
          className="space-y-3 px-5 pb-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (found[0]) jump(found[0]);
          }}
        >
          <TextInput
            label="設定名またはキーワード"
            type="search"
            isLabelHidden
            width="100%"
            hasAutoFocus
            ref={input}
            startIcon={<Search size={16} />}
            placeholder="例 モデル、予算、ログ"
            value={query}
            onChange={setQuery}
          />
          <div>
            {found.map((tab) => {
              const { label, icon: Icon } = pages[tab];
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => jump(tab)}
                  className={
                    "flex w-full items-center gap-3 rounded-[7px] p-2 text-[14px] " +
                    hover
                  }
                >
                  <Icon size={16} />
                  {label}
                </button>
              );
            })}
            {!found.length && (
              <p role="status" className={"py-2 text-[14px] " + muted}>
                該当する設定はありません。
              </p>
            )}
          </div>
        </form>
      </Dialog>
    </>
  );
}

function Account({ subject, logout, signingOut }: NavigationProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu
        {...popover}
        alignment="end"
        menuWidth={224}
        header={
          <div
            className={"max-w-64 break-all px-2 py-1.5 text-[14px] " + muted}
          >
            {subject}
          </div>
        }
        renderTrigger={(props) => (
          <Button
            {...props}
            size="sm"
            variant="ghost"
            label="管理者アカウント"
            className="h-[34px]! min-w-[34px]! rounded-[8px]! p-[3px]!"
          >
            <span className="flex items-center gap-1.5">
              <Avatar
                aria-hidden
                alt=""
                name={subject}
                size={32}
                tooltip={false}
              />
              <ChevronDown size={14} className={"hidden sm:block " + muted} />
            </span>
          </Button>
        )}
      >
        <DropdownMenuDivider />
        <DropdownMenuItem
          label="プロフィール"
          icon={<CircleUserRound size={16} />}
          onClick={() => setOpen(true)}
        />
        <DropdownMenuItem
          label="ログアウト"
          icon={<LogOut size={16} />}
          isDisabled={signingOut}
          onClick={logout}
        />
      </DropdownMenu>
      <Dialog isOpen={open} onOpenChange={setOpen} width={400} padding={0}>
        <div className="px-5 py-4">
          <DialogHeader title="プロフィール" onOpenChange={setOpen} />
        </div>
        <div className="flex items-center gap-3 px-5 pb-6">
          <Avatar name={subject} size={40} tooltip={false} alt="" />
          <div className="min-w-0">
            <p className="break-all font-semibold">{subject}</p>
            <p className={"text-[14px] " + muted}>AI Gateway 管理者</p>
          </div>
        </div>
      </Dialog>
    </>
  );
}

type SidebarProps = {
  nav: NavigationProps;
  mode: "drawer" | "expanded" | "compact";
  close: () => void;
};

function Organization({ nav, mode, close }: SidebarProps) {
  const compact = mode === "compact";
  const orgs = Array.from(new Set(nav.routes.map((r) => r.org)));
  const org = nav.workspace.split("/")[0];
  const label = org || "すべての組織";
  const mark = (
    <span className="grid size-[26px] shrink-0 place-items-center rounded-[6px] border border-[color:var(--color-border)] font-semibold">
      {org ? org[0].toUpperCase() : <Layers size={16} />}
    </span>
  );
  return (
    <div className="sticky bottom-0 -mx-2.5 -mb-2.5 mt-auto border-t border-[color:var(--color-border)] bg-[var(--color-background-card)] p-2">
      <DropdownMenu
        {...popover}
        placement="above"
        presentation={mode === "drawer" ? "bottom-sheet" : "popover"}
        items={[
          ...["", ...orgs].map((team) => ({
            id: team || "*",
            label: <span className="break-all">{team || "すべての組織"}</span>,
            endContent: team === org ? <Check size={16} /> : undefined,
            onClick: () => {
              close();
              nav.navigate(nav.page, team);
            },
          })),
          { type: "divider" },
          {
            label: "モデルと予算",
            icon: <Settings size={16} />,
            onClick: () => {
              close();
              nav.navigate("settings");
            },
          },
          {
            label: "ログアウト",
            icon: <LogOut size={16} />,
            isDisabled: nav.signingOut,
            onClick: nav.logout,
          },
        ]}
        menuWidth={220}
        header={
          <div className="flex items-center gap-3 px-2 py-2.5">
            {mark}
            <span className="truncate text-[14px]">{label}</span>
          </div>
        }
        renderTrigger={(props) => (
          <Button
            {...props}
            label={mode === "drawer" ? "組織のメニュー" : label + " のメニュー"}
            variant="ghost"
            size="sm"
            width="100%"
            className="@container min-h-10! rounded-[8px]! px-1! text-[14px]! font-[650]!"
          >
            <span
              className={
                "flex w-[100cqi] min-w-0 items-center gap-2 " +
                (compact ? "justify-center" : "")
              }
            >
              {mark}
              {!compact && (
                <>
                  <span className="truncate">{label}</span>
                  <ChevronDown
                    size={15}
                    className={"ml-auto shrink-0 " + muted}
                  />
                </>
              )}
            </span>
          </Button>
        )}
      />
    </div>
  );
}

function Sidebar({ nav, mode, close }: SidebarProps) {
  const compact = mode === "compact";
  function item(page: Page) {
    const { icon: Icon, label } = pages[page];
    const active = page === nav.page;
    return (
      <Link
        key={page}
        to="/"
        search={{ page, workspace: nav.workspace }}
        aria-current={active ? "page" : undefined}
        onClick={close}
        title={compact ? label : undefined}
        className={
          "flex min-h-[35px] items-center gap-2.5 rounded-[7px] py-1.5 text-[14px] " +
          (compact ? "justify-center " : "px-2.5 ") +
          (active
            ? "bg-[var(--color-border-emphasized)] font-[650]"
            : "font-medium " + hover)
        }
      >
        <Icon
          aria-hidden
          size={17}
          strokeWidth={1.75}
          className={active ? "text-[color:var(--color-text-accent)]" : muted}
        />
        <span className={compact ? "sr-only" : ""}>{label}</span>
      </Link>
    );
  }
  return (
    <nav
      aria-label="AI Gateway 管理"
      className="flex min-h-full flex-col gap-[18px] px-2.5 pb-2.5 pt-4"
    >
      <div className="grid gap-0.5">
        {item("overview")}
        {item("requests")}
      </div>
      <div className="grid gap-0.5">
        {!compact && (
          <p className={"mb-1 px-2.5 text-[12px] font-medium " + muted}>管理</p>
        )}
        {item("settings")}
      </div>
      <Organization nav={nav} mode={mode} close={close} />
    </nav>
  );
}

export function ConsoleShell({
  children,
  ...nav
}: NavigationProps & { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const close = () => setDrawer(false);
  const desktop = useMediaQuery("(min-width: 64rem)");
  useEffect(() => {
    if (desktop) setDrawer(false);
  }, [desktop]);
  return (
    <div
      className={
        "min-h-dvh bg-[var(--color-background-card)] text-[color:var(--color-text-primary)] lg:grid lg:grid-rows-[auto_1fr] " +
        (compact
          ? "lg:grid-cols-[56px_minmax(0,1fr)]"
          : "lg:grid-cols-[208px_minmax(0,1fr)]")
      }
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-[var(--color-background-body)] focus:p-2"
      >
        メインコンテンツへ
      </a>
      <header
        className={
          "sticky top-0 z-20 col-span-full grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-[color:var(--color-border)] bg-[var(--color-background-body)] px-3 sm:gap-4 sm:px-4 lg:min-h-12 lg:pl-0 " +
          (compact
            ? "lg:grid-cols-[56px_minmax(0,1fr)_auto]"
            : "lg:grid-cols-[208px_minmax(0,1fr)_auto]")
        }
      >
        <div
          className={
            "flex min-w-0 items-center gap-1.5 lg:self-stretch lg:border-r lg:border-[color:var(--color-border)] lg:bg-[var(--color-background-card)] " +
            (compact ? "lg:justify-center" : "lg:justify-between lg:px-[13px]")
          }
        >
          <div className="lg:hidden">
            <IconButton
              variant="ghost"
              size="sm"
              aria-haspopup="dialog"
              aria-expanded={drawer}
              label="ナビゲーションを開く"
              icon={<Menu size={19} />}
              onClick={() => setDrawer(true)}
            />
          </div>
          {!compact && (
            <Link
              to="/"
              search={{ page: "overview", workspace: nav.workspace }}
              className="hidden min-h-[34px] items-center whitespace-nowrap text-[14px] font-[650] lg:inline-flex"
            >
              AIQUIS AI Gateway
            </Link>
          )}
          <div className="hidden lg:flex">
            <IconButton
              variant="ghost"
              size="sm"
              aria-controls="sidebar"
              aria-expanded={!compact}
              label={compact ? "サイドバーを展開" : "サイドバーを折りたたむ"}
              onClick={() => setCompact(!compact)}
              icon={
                compact ? (
                  <PanelLeftOpen size={18} />
                ) : (
                  <PanelLeftClose size={18} />
                )
              }
            />
          </div>
        </div>
        <Workspace {...nav} />
        <div className="flex shrink-0 items-center gap-1.5">
          <SearchPages navigate={nav.navigate} />
          <Account {...nav} />
        </div>
      </header>
      {!desktop && (
        <Drawer
          padding={0}
          side="start"
          isOpen={drawer}
          onOpenChange={setDrawer}
          label="AIQUIS AI Gateway"
          width="min(280px, 85vw)"
          className="max-w-[min(280px,85vw)] bg-[var(--color-background-card)] text-[color:var(--color-text-primary)]"
        >
          <div className="flex h-full flex-col bg-[var(--color-background-card)]">
            <div className="border-b border-[color:var(--color-border)] px-4 py-3">
              <DrawerHeader
                title="AIQUIS AI Gateway"
                onOpenChange={setDrawer}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Sidebar nav={nav} mode="drawer" close={close} />
            </div>
          </div>
        </Drawer>
      )}
      <aside
        id="sidebar"
        className="sticky top-12 hidden h-[calc(100dvh-3rem)] overflow-auto border-r border-[color:var(--color-border)] lg:block"
      >
        <Sidebar
          nav={nav}
          mode={compact ? "compact" : "expanded"}
          close={close}
        />
      </aside>
      <main
        id="main"
        tabIndex={-1}
        className="min-h-[calc(100dvh-3.5rem)] min-w-0 bg-[var(--color-background-body)] lg:min-h-[calc(100dvh-3rem)]"
      >
        <div className="mx-auto w-full max-w-[78rem] space-y-6 px-4 pb-12 pt-7 sm:px-8 sm:pt-9 lg:px-[clamp(2rem,4vw,4rem)] lg:pb-[60px] lg:pt-10">
          <h1 className="text-[clamp(1.5rem,2.6vw,1.875rem)] font-[650] leading-[1.3] tracking-[-0.035em]">
            {pages[nav.page].label}
          </h1>
          {children}
        </div>
      </main>
    </div>
  );
}
