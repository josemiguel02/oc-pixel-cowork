import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAgentStore } from '../state/agent-store';
import type { AgentState, ZoneId } from '../state/types';
import { ZONE_FILTER_OPTIONS } from '../world';
import { formatAgentName, formatToolText } from '../utils/agent-format';
import { agentTypeClass, agentTypeLabel } from '../utils/agent-type';

type AgentFilter = 'all' | 'active' | 'idle' | 'done';
type ZoneFilter = 'all' | ZoneId;

const STATUS_FILTERS = ['all', 'active', 'idle', 'done'] as const;
const ZONE_FILTERS: Array<{ value: ZoneFilter; label: string; emoji: string }> = [
  { value: 'all', label: 'Zone...', emoji: '🧭' },
  ...ZONE_FILTER_OPTIONS,
];

function score(agent: AgentState): number {
  const tokens = agent.totalInputTokens + agent.totalOutputTokens;
  return Math.round(agent.toolUseCount * 5 + tokens / 250);
}

function status(agent: AgentState): 'active' | 'idle' | 'done' {
  if (agent.isDone) return 'done';
  if (agent.isIdle) return 'idle';
  return 'active';
}

function roleBadge(agent: AgentState): string {
  return agent.role === 'subagent' ? 'SUB' : 'MAIN';
}

function statusColor(value: 'active' | 'idle' | 'done'): string {
  if (value === 'active') return 'bg-emerald-400';
  if (value === 'idle') return 'bg-amber-400';
  return 'bg-slate-500';
}

function loadPercent(agent: AgentState): number {
  const tokens = agent.totalInputTokens + agent.totalOutputTokens;
  const value = Math.round(agent.toolUseCount * 4 + tokens / 300);
  return Math.max(8, Math.min(100, value));
}

export default function AgentsPanel() {
  const [filter, setFilter] = useState<AgentFilter>('all');
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [isZoneMenuOpen, setIsZoneMenuOpen] = useState(false);
  const zoneMenuRef = useRef<HTMLDivElement | null>(null);
  const agents = useAgentStore(useShallow((state) => Object.values(state.agents)));

  const counts = useMemo(() => {
    const active = agents.filter((agent) => status(agent) === 'active').length;
    const idle = agents.filter((agent) => status(agent) === 'idle').length;
    const done = agents.filter((agent) => status(agent) === 'done').length;
    return { all: agents.length, active, idle, done };
  }, [agents]);

  const zoneCounts = useMemo(() => {
    const countsByZone: Record<ZoneId, number> = {
      search: 0,
      spawn: 0,
      thinking: 0,
      terminal: 0,
      files: 0,
      web: 0,
      messaging: 0,
      idle: 0,
      tasks: 0,
    };

    for (const agent of agents) {
      countsByZone[agent.currentZone] += 1;
    }

    return countsByZone;
  }, [agents]);

  const filteredAgents = useMemo(() => {
    const sorted = [...agents].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    return sorted.filter((agent) => {
      const matchesStatus = filter === 'all' || status(agent) === filter;
      const matchesZone = zoneFilter === 'all' || agent.currentZone === zoneFilter;
      return matchesStatus && matchesZone;
    });
  }, [agents, filter, zoneFilter]);

  useEffect(() => {
    if (!isZoneMenuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (zoneMenuRef.current?.contains(target)) return;
      setIsZoneMenuOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsZoneMenuOpen(false);
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isZoneMenuOpen]);

  const selectedZoneOption =
    ZONE_FILTERS.find((option) => option.value === zoneFilter) ?? ZONE_FILTERS[0];

  return (
    <section className="surface-panel motion-fade-in flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-3">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-100">Agents</h3>
        <span className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 font-mono text-[11px] text-slate-400">
          {counts.all}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {STATUS_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`capitalize interactive-press rounded-full border px-2 py-1 text-[11px] font-medium transition ${
              filter === value
                ? 'border-cyan-400/45 bg-cyan-400/12 text-cyan-100'
                : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
            }`}
          >
            {value}
            <span className="ml-1 text-[10px] text-slate-500">{counts[value]}</span>
          </button>
        ))}

        <div className="relative ml-auto" ref={zoneMenuRef}>
          <button
            type="button"
            onClick={() => setIsZoneMenuOpen((current) => !current)}
            className={`interactive-press inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
              zoneFilter === 'all'
                ? 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                : 'border-cyan-400/45 bg-cyan-400/12 text-cyan-100'
            }`}
            aria-expanded={isZoneMenuOpen}
            aria-haspopup="menu"
          >
            {zoneFilter === 'all'
              ? 'Zone...'
              : `${selectedZoneOption.emoji} ${selectedZoneOption.label}`}
          </button>

          {isZoneMenuOpen ? (
            <div className="motion-scale-in absolute right-0 z-20 mt-2 w-48 rounded-xl border border-slate-700 bg-slate-950/95 p-1.5 shadow-[0_20px_60px_rgba(2,6,23,0.75)] backdrop-blur-md">
              {ZONE_FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setZoneFilter(option.value);
                    setIsZoneMenuOpen(false);
                  }}
                  className={`interactive-press flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition ${
                    zoneFilter === option.value
                      ? 'bg-cyan-500/15 text-cyan-100'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                  role="menuitemradio"
                  aria-checked={zoneFilter === option.value}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-3 text-center">{zoneFilter === option.value ? '✓' : ''}</span>
                    <span>{option.emoji}</span>
                    <span>{option.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {option.value === 'all' ? counts.all : zoneCounts[option.value]}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {filteredAgents.map((agent) => {
          const state = status(agent);
          const tokens = agent.totalInputTokens + agent.totalOutputTokens;
          const displayName = formatAgentName({
            agentName: agent.agentName,
            sessionId: agent.sessionId,
            agentId: agent.id,
            maxLength: 22,
          });
          const activityText =
            formatToolText({
              toolName: agent.currentTool,
              activity: agent.currentActivity,
              maxLength: 104,
            }) || 'Waiting for input';
          const accent = ['#22d3ee', '#818cf8', '#4ade80', '#f472b6', '#f59e0b', '#a78bfa', '#60a5fa'][
            (agent.colorIndex ?? 0) % 7
          ];
          return (
            <article
              key={agent.id}
              className="interactive-surface relative rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5 pl-4 transition hover:border-cyan-400/30 hover:bg-slate-900"
            >
              <span
                className="absolute bottom-3 left-1.5 top-3 w-0.5 rounded-full"
                style={{ backgroundColor: accent }}
              />

              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${statusColor(state)}`} />
                  <p className="truncate text-sm font-semibold text-slate-100">{displayName}</p>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${agentTypeClass(agent.agentType)}`}>
                    {agentTypeLabel(agent.agentType)}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">{roleBadge(agent)}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">{score(agent)}</span>
              </div>

              <p className="truncate text-xs italic text-slate-300">{activityText}</p>

              <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                <span>{state}</span>
                <span>•</span>
                <span>{tokens.toLocaleString()} tok</span>
                <span>•</span>
                <span>{agent.currentZone}</span>
              </div>

              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400 transition-[width] duration-300 ease-out"
                  style={{ width: `${loadPercent(agent)}%` }}
                />
              </div>

              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-400 to-orange-400 transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.min(100, Math.max(10, Math.round(tokens / 1000)))}%` }}
                />
              </div>
            </article>
          );
        })}

        {filteredAgents.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-4 text-center text-xs text-slate-500">
            No agents for this filter.
          </p>
        ) : null}
      </div>
    </section>
  );
}
