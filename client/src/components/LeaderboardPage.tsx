import { useMemo } from 'react';
import { useAgentStore } from '../state/agent-store';
import type { LeaderboardRow } from '../state/types';
import { formatAgentName } from '../utils/agent-format';

function formatCompactTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function estimateCost(row: LeaderboardRow): number {
  const inputCost = row.totalInputTokens * 0.00000125;
  const outputCost = row.totalOutputTokens * 0.00000225;
  return inputCost + outputCost;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${seconds}s`;
}

function rankBadge(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return String(rank);
}

function rowDot(index: number): string {
  const palette = ['#22d3ee', '#4ade80', '#a3e635', '#f87171', '#f59e0b', '#38bdf8', '#84cc16', '#fbbf24', '#a855f7', '#6366f1', '#f472b6', '#14b8a6'];
  return palette[index % palette.length];
}

export default function LeaderboardPage() {
  const leaderboard = useAgentStore((state) => state.leaderboard);
  const agents = useAgentStore((state) => state.agents);
  const sessions = useAgentStore((state) => state.sessions);

  const sessionById = useMemo(
    () => new Map(sessions.map((session) => [session.sessionId, session])),
    [sessions],
  );

  return (
    <section className="surface-panel motion-fade-in flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-0">
      <header className="border-b border-slate-800 px-4 py-3">
        <h3 className="text-xl font-bold tracking-tight text-slate-100">Leaderboard</h3>
      </header>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-slate-950/95">
            <tr className="border-b border-slate-800 text-[10px] uppercase tracking-[0.08em] text-slate-500">
              <th className="w-10 px-3 py-2.5">#</th>
              <th className="px-2 py-2.5">Agent</th>
              <th className="px-2 py-2.5">Tokens</th>
              <th className="px-2 py-2.5">Cost</th>
              <th className="px-2 py-2.5">Duration</th>
              <th className="px-2 py-2.5">Tools</th>
            </tr>
          </thead>

          <tbody className="text-[13px]">
            {leaderboard.map((row, index) => {
              const rank = index + 1;
              const tokenTotal = row.totalInputTokens + row.totalOutputTokens;
              const linkedSession = sessionById.get(row.sessionId);
              const linkedAgent = agents[row.agentId];
              const startedAt = linkedAgent?.spawnedAt ?? linkedSession?.spawnedAt ?? row.lastActivityAt;
              const duration = formatDuration(Date.now() - startedAt);
              const tokenLabel = formatCompactTokens(tokenTotal);
              const cost = estimateCost(row);
              const dot = linkedAgent ? rowDot(linkedAgent.colorIndex ?? index) : rowDot(index);

              return (
                <tr
                  key={row.agentId}
                  className="border-b border-slate-800/90 text-slate-100 transition-colors duration-200 hover:bg-slate-900/65"
                >
                  <td className="px-3 py-2.5 font-semibold text-slate-200">{rankBadge(rank)}</td>
                  <td className="px-2 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: dot }} />
                      <span className="truncate font-semibold">
                        {formatAgentName({
                          agentName: row.agentName,
                          sessionId: row.sessionId,
                          agentId: row.agentId,
                          maxLength: 22,
                        })}
                      </span>
                    </div>
                  </td>

                  <td className="px-2 py-2.5">
                    {rank === 1 ? (
                      <span className="inline-flex rounded-md bg-cyan-400/25 px-2 py-0.5 font-semibold text-cyan-100">
                        {tokenLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-100">
                        <span className="h-3.5 w-0.5 rounded-full bg-cyan-300/80" />
                        {tokenLabel}
                      </span>
                    )}
                  </td>

                  <td className="px-2 py-2.5 font-semibold text-slate-200">${cost.toFixed(2)}</td>
                  <td className="px-2 py-2.5 text-slate-300">{duration}</td>
                  <td className="px-2 py-2.5 font-semibold text-slate-200">{row.toolUseCount}</td>
                </tr>
              );
            })}

            {leaderboard.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-500">
                  No agents ranked yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
