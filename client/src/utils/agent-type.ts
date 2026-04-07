import type { AgentType } from '../state/types';

export function agentTypeLabel(agentType: AgentType): string {
  if (agentType === 'claude') return 'Claude';
  if (agentType === 'codex') return 'Codex';
  return 'OpenCode';
}

export function agentTypeClass(agentType: AgentType): string {
  if (agentType === 'claude') return 'border-violet-400/30 bg-violet-400/10 text-violet-200';
  if (agentType === 'codex') return 'border-sky-400/30 bg-sky-400/10 text-sky-200';
  return 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200';
}
