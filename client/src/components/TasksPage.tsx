import { useMemo } from 'react';
import { useAgentStore } from '../state/agent-store';
import type { TaskItem } from '../state/types';
import { formatAgentName, formatToolLabel } from '../utils/agent-format';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusLabel(status: TaskItem['status']): string {
  if (status === 'running') return 'Running';
  if (status === 'done') return 'Done';
  return 'Open';
}

function statusClass(status: TaskItem['status']): string {
  if (status === 'running') return 'border-cyan-400/35 bg-cyan-400/12 text-cyan-100';
  if (status === 'done') return 'border-emerald-400/35 bg-emerald-400/12 text-emerald-100';
  return 'border-amber-400/35 bg-amber-400/12 text-amber-100';
}

function progressForStatus(status: TaskItem['status']): number {
  if (status === 'done') return 100;
  if (status === 'running') return 64;
  return 24;
}

export default function TasksPage() {
  const tasks = useAgentStore((state) => state.tasks);

  const summary = useMemo(() => {
    const open = tasks.filter((task) => task.status === 'open').length;
    const running = tasks.filter((task) => task.status === 'running').length;
    const done = tasks.filter((task) => task.status === 'done').length;
    return { all: tasks.length, open, running, done };
  }, [tasks]);

  const orderedTasks = useMemo(
    () => [...tasks].sort((a, b) => b.updatedAt - a.updatedAt),
    [tasks],
  );

  return (
    <section className="surface-panel motion-fade-in flex h-full min-h-0 min-w-0 flex-col overflow-hidden p-3">
      <div className="mb-3 min-w-0 shrink-0 px-1 py-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">Tasks</p>
            <h3 className="text-base font-semibold text-slate-100">Task Graph and Execution Queue</h3>
            <p className="mt-1 text-sm text-slate-400">
              Seguimiento en vivo de tareas activas y completadas por agentes.
            </p>
          </div>

          <div className="flex w-full flex-wrap gap-1.5 sm:w-auto sm:justify-end">
            <span className="glass-chip whitespace-nowrap">All {summary.all}</span>
            <span className="whitespace-nowrap rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-100">
              Open {summary.open}
            </span>
            <span className="whitespace-nowrap rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs font-medium text-cyan-100">
              Running {summary.running}
            </span>
            <span className="whitespace-nowrap rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-100">
              Done {summary.done}
            </span>
          </div>
        </div>
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {orderedTasks.map((task) => (
          <article
            className="surface-panel interactive-surface min-w-0 px-3 py-3 transition hover:border-cyan-400/25"
            key={task.id}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <strong className="block truncate text-sm font-semibold text-slate-100">{task.title}</strong>
                <p className="truncate text-xs text-slate-400">{task.id}</p>
              </div>

              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${statusClass(task.status)}`}
              >
                {statusLabel(task.status)}
              </span>
            </div>

            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800/90">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-emerald-400 transition-[width] duration-300 ease-out"
                style={{ width: `${progressForStatus(task.status)}%` }}
              />
            </div>

            <div className="mt-2.5 grid gap-2 text-[11px] text-slate-500 md:grid-cols-4">
              <span className="truncate">Tool: {formatToolLabel(task.toolName)}</span>
              <span className="truncate">
                Agent:{' '}
                {formatAgentName({
                  agentId: task.agentId,
                  sessionId: task.sessionId,
                  maxLength: 14,
                })}
              </span>
              <span className="truncate">Session: {task.sessionId.slice(0, 14)}</span>
              <span className="font-mono md:text-right">{formatTime(task.updatedAt)}</span>
            </div>
          </article>
        ))}

        {orderedTasks.length === 0 ? (
          <p className="surface-panel px-4 py-6 text-center text-sm text-slate-500">
            No tasks available yet.
          </p>
        ) : null}
      </div>
    </section>
  );
}
