import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAgentStore } from '../state/agent-store';
import { useLayoutStore } from '../state/layout-store';
import { WsClient } from '../state/ws-client';
import { agentSoundManager } from '../audio/sound-manager';
import Sidebar from '../components/Sidebar';
import MonitorPage from '../components/MonitorPage';
import HeroIcon from '../components/HeroIcon';
import monitorSvg from 'heroicons/24/outline/computer-desktop.svg?raw';
import activitySvg from 'heroicons/24/outline/bolt.svg?raw';
import sessionsSvg from 'heroicons/24/outline/queue-list.svg?raw';
import leaderboardSvg from 'heroicons/24/outline/chart-bar-square.svg?raw';
import tasksSvg from 'heroicons/24/outline/clipboard-document-list.svg?raw';
import settingsSvg from 'heroicons/24/outline/cog-6-tooth.svg?raw';
import pauseSvg from 'heroicons/24/outline/pause-circle.svg?raw';
import banknotesSvg from 'heroicons/24/outline/banknotes.svg?raw';
import toolsSvg from 'heroicons/24/outline/wrench-screwdriver.svg?raw';
import barsSvg from 'heroicons/24/outline/bars-3.svg?raw';
import viewColumnsSvg from 'heroicons/24/outline/view-columns.svg?raw';
import signalSvg from 'heroicons/24/outline/signal.svg?raw';
import { matchesPrimaryShortcut } from '../utils/shortcuts';

type SidebarTab = 'monitor' | 'activity' | 'sessions' | 'leaderboard' | 'tasks' | 'settings';
type BackendMode = 'sidecar' | 'external' | 'unknown';
type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

const TAB_SHORTCUTS: Array<{ key: string; tab: SidebarTab }> = [
  { key: 'm', tab: 'monitor' },
  { key: 'v', tab: 'activity' },
  { key: 's', tab: 'sessions' },
  { key: 'l', tab: 'leaderboard' },
  { key: 't', tab: 'tasks' },
  { key: 'g', tab: 'settings' },
];

const SECTION_TITLES: Record<SidebarTab, string> = {
  monitor: 'Monitor',
  activity: 'Activity',
  sessions: 'Sessions',
  leaderboard: 'Leaderboard',
  tasks: 'Tasks',
  settings: 'Settings',
};

const SECTION_ICONS: Record<SidebarTab, string> = {
  monitor: monitorSvg,
  activity: activitySvg,
  sessions: sessionsSvg,
  leaderboard: leaderboardSvg,
  tasks: tasksSvg,
  settings: settingsSvg,
};

function connectionLabel(status: ConnectionStatus, backendReady: boolean): string {
  if (!backendReady) return 'Booting';
  if (status === 'connected') return 'Live';
  if (status === 'connecting') return 'Syncing';
  return 'Offline';
}

function connectionChipClass(status: ConnectionStatus, backendReady: boolean): string {
  if (!backendReady) return 'border-cyan-400/35 bg-cyan-400/12 text-cyan-100';
  if (status === 'connected') return 'border-emerald-400/35 bg-emerald-400/12 text-emerald-100';
  if (status === 'connecting') return 'border-amber-400/35 bg-amber-400/12 text-amber-100';
  return 'border-rose-400/35 bg-rose-400/12 text-rose-100';
}

function connectionDotClass(status: ConnectionStatus, backendReady: boolean): string {
  if (!backendReady) return 'bg-cyan-400';
  if (status === 'connected') return 'bg-emerald-400';
  if (status === 'connecting') return 'bg-amber-400';
  return 'bg-rose-400';
}

function isTauriRuntime(): boolean {
  return typeof (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ !== 'undefined';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('monitor');
  const [backendReady, setBackendReady] = useState<boolean>(() => !isTauriRuntime());
  const [backendMode, setBackendMode] = useState<BackendMode>(() => (isTauriRuntime() ? 'unknown' : 'external'));
  const headerRef = useRef<HTMLElement | null>(null);
  const sidebarCollapsed = useLayoutStore((state) => state.sidebarCollapsed);
  const headerHeight = useLayoutStore((state) => state.headerHeight);
  const toggleSidebar = useLayoutStore((state) => state.toggleSidebar);
  const setHeaderHeight = useLayoutStore((state) => state.setHeaderHeight);
  const connectionStatus = useAgentStore((state) => state.connectionStatus);
  const soundEnabled = useAgentStore((state) => state.settings.soundEnabled);
  const soundVolume = useAgentStore((state) => state.settings.soundVolume);
  const agents = useAgentStore(useShallow((state) => Object.values(state.agents)));
  const feedEntries = useAgentStore((state) => state.feedEntries);
  const client = useMemo(() => new WsClient(useAgentStore), []);

  const metrics = useMemo(() => {
    const active = agents.filter((agent) => !agent.isIdle && !agent.isDone).length;
    const idle = agents.filter((agent) => agent.isIdle).length;
    const tokenTotal = agents.reduce(
      (sum, agent) => sum + agent.totalInputTokens + agent.totalOutputTokens,
      0,
    );
    const toolPerMinute = feedEntries.filter(
      (entry) => entry.kind === 'tool' && Date.now() - entry.timestamp <= 60_000,
    ).length;

    return {
      active,
      idle,
      tokenTotal,
      toolPerMinute,
    };
  }, [agents, feedEntries]);

  useEffect(() => {
    if (!isTauriRuntime()) return;

    let disposed = false;
    let unlisten: (() => void) | null = null;
    const fallbackReadyTimer = window.setTimeout(() => {
      setBackendReady(true);
    }, 20_000);

    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<{ host?: string; port?: number; mode?: string }>('backend-ready', (event) => {
          if (disposed) return;
          const mode = event.payload.mode === 'sidecar' || event.payload.mode === 'external' ? event.payload.mode : 'unknown';
          setBackendMode(mode);
          setBackendReady(true);
          window.clearTimeout(fallbackReadyTimer);
        }),
      )
      .then((listener) => {
        if (disposed) {
          listener();
          return;
        }
        unlisten = listener;
      })
      .catch(() => {
        if (disposed) return;
        setBackendReady(true);
      });

    return () => {
      disposed = true;
      window.clearTimeout(fallbackReadyTimer);
      if (unlisten) {
        unlisten();
      }
    };
  }, []);

  useEffect(() => {
    if (!backendReady) return;
    useAgentStore.getState().recomputeLeaderboard();
    client.connect();
    return () => client.disconnect();
  }, [backendReady, client]);

  useEffect(() => {
    window.localStorage.setItem('oc-pixel-sidebar-collapsed', sidebarCollapsed ? 'true' : 'false');
  }, [sidebarCollapsed]);

  useEffect(() => {
    agentSoundManager.setEnabled(soundEnabled);
    agentSoundManager.setVolume(soundVolume);
  }, [soundEnabled, soundVolume]);

  useEffect(() => {
    const unlockSound = () => {
      agentSoundManager.unlockFromGesture();
    };

    window.addEventListener('pointerdown', unlockSound, { passive: true });
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, []);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const updateHeaderHeight = () => {
      const nextHeight = Math.ceil(header.getBoundingClientRect().height);
      if (nextHeight > 0) {
        setHeaderHeight(nextHeight);
      }
    };

    updateHeaderHeight();

    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);
    window.addEventListener('resize', updateHeaderHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) return;
      }

      const match = TAB_SHORTCUTS.find((shortcut) => matchesPrimaryShortcut(event, shortcut.key));
      if (!match) return;
      event.preventDefault();
      event.stopPropagation();
      setActiveTab(match.tab);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative h-full w-full overflow-x-hidden">
      <header
        ref={headerRef}
        className="fixed inset-x-0 top-0 z-50 flex w-full items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/70 px-3 py-2.5 backdrop-blur-xl md:px-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/75 p-1.5 shadow-[0_10px_28px_rgba(2,6,23,0.4)]">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="interactive-press group inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700/95 bg-slate-900 text-slate-300 transition hover:border-cyan-400/50 hover:text-cyan-100"
            >
              <HeroIcon
                svg={sidebarCollapsed ? barsSvg : viewColumnsSvg}
                className="h-4 w-4 transition-transform duration-150 group-hover:scale-110"
              />
            </button>
            <span className="h-6 w-px bg-slate-700/85" />
            <div className="flex items-center gap-1.5 px-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.6)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.6)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.6)]" />
            </div>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-slate-100">OpenCode Pixel Cowork</p>
            <h1 className="flex items-center gap-2 text-[15px] font-semibold text-slate-100 md:text-[16px]">
              <HeroIcon svg={SECTION_ICONS[activeTab]} className="h-4 w-4 text-cyan-300" />
              {SECTION_TITLES[activeTab]}
            </h1>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
          <span
            className={`interactive-press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] md:text-[11px] ${connectionChipClass(connectionStatus, backendReady)}`}
            title={backendReady ? `Backend ${backendMode} · WebSocket ${connectionLabel(connectionStatus, backendReady)}` : 'Starting embedded backend'}
          >
            <span
              className={`h-2 w-2 rounded-full ${connectionDotClass(connectionStatus, backendReady)} ${
                connectionStatus === 'connected' && backendReady ? 'live-dot' : ''
              }`}
            />
            <HeroIcon svg={signalSvg} className="h-3 w-3" />
            {connectionLabel(connectionStatus, backendReady)}
          </span>

          <span className="interactive-press glass-chip flex items-center gap-1.5 border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-100 md:text-[11px]">
            <HeroIcon svg={activitySvg} className="h-3 w-3" />
            {metrics.active}
          </span>
          <span className="interactive-press glass-chip flex items-center gap-1.5 px-2.5 py-1 text-[10px] md:text-[11px]">
            <HeroIcon svg={pauseSvg} className="h-3 w-3" />
            {metrics.idle}
          </span>
          <span className="interactive-press glass-chip flex items-center gap-1.5 px-2.5 py-1 text-[10px] md:text-[11px]">
            <HeroIcon svg={banknotesSvg} className="h-3 w-3" />
            ${(metrics.tokenTotal / 1000).toFixed(2)}k
          </span>
          <span className="interactive-press glass-chip flex items-center gap-1.5 px-2.5 py-1 text-[10px] md:text-[11px]">
            <HeroIcon svg={toolsSvg} className="h-3 w-3" />
            {metrics.toolPerMinute}/min
          </span>
        </div>
      </header>

      <div className="flex h-full overflow-hidden" style={{ paddingTop: headerHeight }}>
        <Sidebar
          activeTab={activeTab}
          collapsed={sidebarCollapsed}
          onTabChange={(nextTab) => {
            setActiveTab((currentTab) => {
              if (currentTab === nextTab && nextTab !== 'monitor') return 'monitor';
              return nextTab;
            });
          }}
        />

        <main className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3">
          <MonitorPage rightPanel={activeTab} />
        </main>
      </div>
    </div>
  );
}
