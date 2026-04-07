import { useAgentStore } from '../state/agent-store';
import { formatAgentName } from '../utils/agent-format';
import { agentTypeClass, agentTypeLabel } from '../utils/agent-type';

interface SessionsPanelProps {
  compact?: boolean;
  embedded?: boolean;
}

function formatRelative(ts: number): string {
  const delta = Date.now() - ts;
  const minutes = Math.max(0, Math.floor(delta / 60000));
  if (minutes < 1) return 'just now';
  if (minutes === 1) return '1m ago';
  return `${minutes}m ago`;
}

export default function SessionsPanel({ compact = false, embedded = false }: SessionsPanelProps) {
  const sessions = useAgentStore((state) => state.sessions);

  return (
    <section className={embedded ? undefined : 'surface-panel motion-fade-in flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-3'}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Sessions</p>
          <h3 className="text-sm font-semibold text-slate-100">Workspace Sessions</h3>
        </div>
        <span className="rounded-md border border-slate-700 bg-slate-900/80 px-2 py-1 font-mono text-[11px] text-slate-400">
          {sessions.length}
        </span>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {sessions.map((session) => (
          <article
            key={session.sessionId}
            className="interactive-surface rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2.5 hover:border-cyan-400/20"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <strong className="truncate text-sm font-semibold text-slate-100">
                {formatAgentName({
                  agentName: session.agentName,
                  sessionId: session.sessionId,
                  agentId: session.agentId,
                  maxLength: 22,
                })}
              </strong>
              <div className="flex items-center gap-1.5">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${agentTypeClass(session.agentType)}`}>
                  {agentTypeLabel(session.agentType)}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${
                    session.isIdle
                      ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                      : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                  }`}
                >
                  {session.isIdle ? 'idle' : 'active'}
                </span>
              </div>
            </div>
            <p className="truncate text-xs text-slate-400">{session.projectName}</p>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>{session.phase}</span>
              <span>{formatRelative(session.lastActivityAt)}</span>
            </div>
          </article>
        ))}

        {sessions.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-4 text-center text-xs text-slate-500">
            No sessions detected yet.
          </p>
        ) : null}
      </div>
    </section>
  );
}
