import { createMachine } from 'xstate';
import type { AgentPhase } from './types';

export type AgentVisualState = 'idle' | 'walk' | 'working' | 'sleeping' | 'done';

export interface AgentVisualSnapshot {
  isDone: boolean;
  distance: number;
  isIdle: boolean;
  idleMs: number;
  hasTool: boolean;
  phase: AgentPhase;
}

const WALK_DISTANCE_THRESHOLD = 11;
const SLEEPING_THRESHOLD_MS = 90_000;

export function deriveTargetVisualState(snapshot: AgentVisualSnapshot): AgentVisualState {
  if (snapshot.isDone) return 'done';
  if (snapshot.distance > WALK_DISTANCE_THRESHOLD) return 'walk';
  if (snapshot.isIdle && snapshot.idleMs >= SLEEPING_THRESHOLD_MS) return 'sleeping';
  if (snapshot.hasTool || (!snapshot.isIdle && snapshot.phase !== 'idle')) return 'working';
  if (!snapshot.isIdle) return 'working';
  return 'idle';
}

export const agentVisualMachine = createMachine({
  id: 'agentVisual',
  types: {} as {
    events: { type: 'SYNC'; next: AgentVisualState };
  },
  initial: 'idle',
  states: {
    idle: {},
    walk: {},
    working: {},
    sleeping: {},
    done: {},
  },
  on: {
    SYNC: [
      { guard: ({ event }) => event.next === 'done', target: '.done' },
      { guard: ({ event }) => event.next === 'walk', target: '.walk' },
      { guard: ({ event }) => event.next === 'working', target: '.working' },
      { guard: ({ event }) => event.next === 'sleeping', target: '.sleeping' },
      { target: '.idle' },
    ],
  },
});
