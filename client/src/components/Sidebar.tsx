import HeroIcon from './HeroIcon';
import type { TransitionEventHandler } from 'react';
import { useLayoutStore } from '../state/layout-store';
import monitorSvg from 'heroicons/24/outline/computer-desktop.svg?raw';
import activitySvg from 'heroicons/24/outline/bolt.svg?raw';
import sessionsSvg from 'heroicons/24/outline/queue-list.svg?raw';
import leaderboardSvg from 'heroicons/24/outline/chart-bar-square.svg?raw';
import tasksSvg from 'heroicons/24/outline/clipboard-document-list.svg?raw';
import settingsSvg from 'heroicons/24/outline/cog-6-tooth.svg?raw';
import { formatPrimaryShortcut } from '../utils/shortcuts';

type SidebarTab = 'monitor' | 'activity' | 'sessions' | 'leaderboard' | 'tasks' | 'settings';

interface SidebarProps {
  activeTab: SidebarTab;
  collapsed: boolean;
  onTabChange: (tab: SidebarTab) => void;
}

const NAV_GROUPS: Array<{ title: string; items: Array<{ id: SidebarTab; label: string; hotkey: string }> }> = [
  {
    title: 'Observe',
    items: [
      { id: 'monitor', label: 'Monitor', hotkey: 'M' },
      { id: 'activity', label: 'Activity', hotkey: 'V' },
      { id: 'sessions', label: 'Sessions', hotkey: 'S' },
      { id: 'leaderboard', label: 'Leaderboard', hotkey: 'L' },
      { id: 'tasks', label: 'Tasks', hotkey: 'T' },
    ],
  },
  {
    title: 'Configure',
    items: [{ id: 'settings', label: 'Settings', hotkey: 'G' }],
  },
];

const NAV_ICONS: Record<SidebarTab, string> = {
  monitor: monitorSvg,
  activity: activitySvg,
  sessions: sessionsSvg,
  leaderboard: leaderboardSvg,
  tasks: tasksSvg,
  settings: settingsSvg,
};

export default function Sidebar({ activeTab, collapsed, onTabChange }: SidebarProps) {
  const notifyLayoutSettled = useLayoutStore((state) => state.notifyLayoutSettled);
  const requestCanvasFit = useLayoutStore((state) => state.requestCanvasFit);

  const handleTransitionEnd: TransitionEventHandler<HTMLElement> = (event) => {
    if (event.propertyName !== 'width') return;
    notifyLayoutSettled();
    requestCanvasFit();
  };

  return (
    <aside
      onTransitionEnd={handleTransitionEnd}
      className={`relative z-40 flex h-full shrink-0 flex-col overflow-visible border-r border-slate-800 bg-slate-950/85 px-2 py-2 backdrop-blur-xl transition-[width] duration-100 ease-out will-change-[width] ${
        collapsed ? 'w-[50px]' : 'w-[208px]'
      }`}
    >
      <div className="flex-1 space-y-3 overflow-visible pr-1">
        <nav className="relative">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="mb-6">
              <p className={`mb-2 px-2 text-[8px] uppercase tracking-[0.24em] text-slate-500 ${collapsed ? 'text-center' : ''}`}>
                {collapsed ? group.title.slice(0, 3) : group.title}
              </p>
              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  const shortcutLabel = formatPrimaryShortcut(item.hotkey);
                  return (
                    <div key={item.id} className="group/nav-item relative">
                      <button
                        type="button"
                        onClick={() => onTabChange(item.id)}
                        className={`interactive-press flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition-all duration-200 ${
                          isActive
                            ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-100 shadow-[0_0_30px_rgba(34,211,238,0.16)]'
                            : 'border-transparent bg-slate-900/45 text-slate-300 hover:border-slate-700 hover:bg-slate-900/80'
                        }`}
                        title={!collapsed ? `${item.label} (${shortcutLabel})` : undefined}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="flex items-center justify-center gap-2">
                          <HeroIcon svg={NAV_ICONS[item.id]} className="h-3 w-3 text-slate-400" />
                          <span
                            className={`overflow-hidden whitespace-nowrap text-[13px] font-medium leading-none transition-[max-width,opacity,transform] duration-90 ease-out ${
                              collapsed ? 'max-w-0 -translate-x-1 opacity-0' : 'max-w-[120px] translate-x-0 opacity-100'
                            }`}
                          >
                            {item.label}
                          </span>
                        </span>
                        <span
                          className={`overflow-hidden whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[12px] transition-[max-width,opacity,transform] duration-90 ease-out ${
                            isActive
                              ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100'
                              : 'border-slate-700/80 bg-slate-900/80 text-slate-400'
                          } ${collapsed ? 'max-w-0 translate-x-1 opacity-0' : 'max-w-[88px] translate-x-0 opacity-100'}`}
                        >
                          <span className="font-mono tracking-tight">{shortcutLabel}</span>
                        </span>
                      </button>

                      {collapsed ? (
                        <div
                          className="pointer-events-none absolute left-[calc(100%+8px)] top-1/2 z-[80] flex -translate-y-1/2 translate-x-1 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-700/90 bg-slate-950/98 px-2 py-1 text-[12px] text-slate-100 opacity-0 shadow-[0_10px_28px_rgba(2,6,23,0.65)] transition-all duration-150 group-hover/nav-item:translate-x-0 group-hover/nav-item:opacity-100 group-focus-within/nav-item:translate-x-0 group-focus-within/nav-item:opacity-100"
                          role="tooltip"
                          aria-hidden="true"
                        >
                          <span>{item.label}</span>
                          <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-cyan-200">
                            <span className="font-mono tracking-tight text-[10px]">{shortcutLabel}</span>
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
}
