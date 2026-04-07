import { useMemo, useState } from 'react';
import { feedKindLabel, useAgentStore } from '../state/agent-store';
import type { ActivityFeedFilter, FeedEntry } from '../state/types';
import { formatAgentName, formatToolText } from '../utils/agent-format';

interface ActivityFeedProps {
  compact?: boolean;
  embedded?: boolean;
}

const FILTERS: Array<{ value: ActivityFeedFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'spawn', label: 'Spawn' },
  { value: 'tool', label: 'Tool' },
  { value: 'idle', label: 'Idle' },
  { value: 'shutdown', label: 'Shutdown' },
  { value: 'permission', label: 'Permission' },
  { value: 'anomaly', label: 'Anomaly' },
  { value: 'task', label: 'Task' },
];

function badgeClass(kind: FeedEntry['kind']): string {
  if (kind === 'spawn') return 'bg-violet-500/15 text-violet-200 border-violet-400/25';
  if (kind === 'tool') return 'bg-cyan-500/15 text-cyan-200 border-cyan-400/25';
  if (kind === 'idle') return 'bg-slate-500/20 text-slate-200 border-slate-400/25';
  if (kind === 'shutdown') return 'bg-rose-500/15 text-rose-200 border-rose-400/25';
  if (kind === 'permission') return 'bg-amber-500/15 text-amber-200 border-amber-400/25';
  if (kind === 'anomaly') return 'bg-red-500/15 text-red-200 border-red-400/25';
  return 'bg-emerald-500/15 text-emerald-200 border-emerald-400/25';
}

export default function ActivityFeed({ compact = false, embedded = false }: ActivityFeedProps) {
  const activeFeedFilter = useAgentStore((state) => state.activeFeedFilter);
  const setFeedFilter = useAgentStore((state) => state.setFeedFilter);
  const feedEntries = useAgentStore((state) => state.feedEntries);
  const agents = useAgentStore((state) => state.agents);
  const [searchQuery, setSearchQuery] = useState('');
  const [agentFilter, setAgentFilter] = useState('');

  const entries = useMemo(
    () =>
      activeFeedFilter === 'all'
        ? feedEntries
        : feedEntries.filter((entry) => entry.kind === activeFeedFilter),
    [activeFeedFilter, feedEntries],
  );

  const agentOptions = useMemo(() => {
    const uniqueNames = new Map<string, string>();

    for (const agent of Object.values(agents)) {
      const label = formatAgentName({
        agentName: agent.agentName,
        sessionId: agent.sessionId,
        agentId: agent.id,
        maxLength: 22,
      });
      uniqueNames.set(agent.id, label);
    }

    return Array.from(uniqueNames.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [agents]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return entries.filter((entry) => {
      if (agentFilter && entry.agentId !== agentFilter) return false;
      if (!query) return true;

      const haystack = `${entry.title} ${entry.detail ?? ''} ${entry.agentId}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [agentFilter, entries, searchQuery]);

  return (
    <section className={embedded ? undefined : 'surface-panel motion-fade-in flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-3'}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Activity Feed</p>
          <h3 className="text-sm font-semibold text-slate-100">Live Agent Signals</h3>
        </div>
        <span className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 font-mono text-[11px] text-slate-400">
          {filteredEntries.length}
        </span>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search feed..."
          className="h-8 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 text-xs text-slate-200 placeholder:text-slate-500 outline-none transition focus:border-cyan-400/45"
        />
        <select
          value={agentFilter}
          onChange={(event) => setAgentFilter(event.target.value)}
          className="h-8 min-w-[8.5rem] rounded-lg border border-slate-700 bg-slate-950/70 px-2 text-xs text-slate-200 outline-none transition focus:border-cyan-400/45"
        >
          <option value="">All Agents</option>
          {agentOptions.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => {
            setSearchQuery('');
            setAgentFilter('');
            setFeedFilter('all');
          }}
          className="interactive-press h-8 rounded-lg border border-slate-700 bg-slate-900/70 px-2 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        >
          Clear
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={`interactive-press rounded-full border px-2 py-1 text-[11px] font-medium transition ${
              activeFeedFilter === filter.value
                ? 'border-cyan-400/45 bg-cyan-400/12 text-cyan-100'
                : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
            }`}
            onClick={() => setFeedFilter(filter.value)}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {filteredEntries.map((entry) => {
          const linkedAgent = agents[entry.agentId];
          const displayName = formatAgentName({
            agentName: linkedAgent?.agentName ?? null,
            sessionId: linkedAgent?.sessionId ?? entry.sessionId,
            agentId: entry.agentId,
            maxLength: 24,
          });
          const title =
            entry.kind === 'permission' || entry.kind === 'anomaly' || entry.kind === 'task'
              ? entry.title
              : `${feedKindLabel(entry.kind)} · ${displayName}`;
          const detail =
            entry.kind === 'tool' || Boolean(entry.toolName)
              ? formatToolText({
                  toolName: entry.toolName,
                  activity: entry.detail,
                  maxLength: 132,
                })
              : entry.detail || 'No details';

          return (
            <article key={entry.id} className="interactive-surface rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 hover:border-cyan-400/20">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${badgeClass(entry.kind)}`}>
                  {feedKindLabel(entry.kind)}
                </span>
                <time className="font-mono text-[11px] text-slate-500">
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </time>
              </div>
              <h4 className="truncate text-sm font-semibold text-slate-100">{title}</h4>
              <p className="mt-1 line-clamp-2 text-xs text-slate-400">{detail || 'No details'}</p>
            </article>
          );
        })}

        {filteredEntries.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-4 text-center text-xs text-slate-500">
            No activity for this filter.
          </p>
        ) : null}
      </div>
    </section>
  );
}
