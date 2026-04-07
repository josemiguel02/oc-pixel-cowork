import { useEffect, useRef, useState } from 'react';
import { useAgentStore } from '../state/agent-store';
import { MAX_WORLD_ZOOM, MIN_WORLD_ZOOM, WORLD_ZOOM_STEP } from '../constants/zoom';
import { agentSoundManager } from '../audio/sound-manager';
import type { AgentSpriteVariant } from '../state/types';
import HeroIcon from './HeroIcon';
import chevronDownSvg from 'heroicons/24/outline/chevron-down.svg?raw';

function percentage(value: number): string {
  return Math.round(value * 100) + '%';
}

function statusClass(status: 'disconnected' | 'connecting' | 'connected'): string {
  if (status === 'connected') return 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100';
  if (status === 'connecting') return 'border-amber-400/35 bg-amber-400/10 text-amber-100';
  return 'border-rose-400/35 bg-rose-400/10 text-rose-100';
}

function spriteTriggerClass(variant: AgentSpriteVariant): string {
  if (variant === 'robot') return 'border-cyan-400/45 bg-cyan-400/12 text-cyan-100';
  if (variant === 'claude') return 'border-orange-400/45 bg-orange-400/12 text-orange-100';
  return 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-slate-100';
}

const SPRITE_VARIANTS: ReadonlyArray<{
  value: AgentSpriteVariant;
  emoji: string;
  title: string;
  description: string;
}> = [
  {
    value: 'humanoid',
    emoji: '🧍',
    title: 'Humanoid sprite',
    description: 'Estilo humano pixel-art del sprite inicial.',
  },
  {
    value: 'robot',
    emoji: '🤖',
    title: 'Robot sprite',
    description: 'Sprite actual con más detalle visual.',
  },
  {
    value: 'claude',
    emoji: '🟧',
    title: 'Claude-style sprite',
    description: 'Sprite chunky inspirado en Claude Code, con color por agente.',
  },
];

export default function SettingsPage() {
  const [isSpriteMenuOpen, setIsSpriteMenuOpen] = useState(false);
  const spriteMenuRef = useRef<HTMLDivElement | null>(null);
  const settings = useAgentStore((state) => state.settings);
  const setSettings = useAgentStore((state) => state.setSettings);
  const connectionStatus = useAgentStore((state) => state.connectionStatus);
  const selectedSpriteOption =
    SPRITE_VARIANTS.find((variant) => variant.value === settings.spriteVariant) ?? SPRITE_VARIANTS[0];

  useEffect(() => {
    if (!isSpriteMenuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (spriteMenuRef.current?.contains(target)) return;
      setIsSpriteMenuOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSpriteMenuOpen(false);
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSpriteMenuOpen]);

  return (
    <section className="surface-panel motion-fade-in scrollbar-thin flex h-full min-h-0 w-full min-w-0 flex-col overflow-y-auto p-3">
      <div className="mb-3 min-w-0 w-full px-1 py-1">
        <p className="text-[9px] uppercase tracking-[0.22em] text-slate-500">Settings</p>
        <h3 className="text-base font-semibold text-slate-100">Visual and Interaction Controls</h3>
        <p className="mt-1 text-xs text-slate-400">
          Ajusta como se renderiza el monitor de agentes en tiempo real.
        </p>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <label className="surface-panel interactive-surface flex min-w-0 w-full flex-col gap-3 px-4 py-3">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-100">Agent labels</strong>
              <p className="text-xs text-slate-400">Muestra nombre y herramienta activa sobre cada sprite.</p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.showLabels}
              onClick={() => setSettings({ showLabels: !settings.showLabels })}
              className={
                'interactive-press relative h-7 w-12 shrink-0 rounded-full border transition ' +
                (settings.showLabels
                  ? 'border-cyan-400/45 bg-cyan-400/20'
                  : 'border-slate-700 bg-slate-800/90')
              }
            >
              <span
                className={
                  'absolute top-0.5 h-5 w-5 rounded-full bg-slate-100 transition-all duration-200 ' +
                  (settings.showLabels ? 'left-6' : 'left-0.5')
                }
              />
            </button>
          </div>
        </label>

        <label className="surface-panel interactive-surface min-w-0 w-full px-4 py-3">
          <div className="mb-2 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-100">Animation speed</strong>
              <p className="text-xs text-slate-400">Controla la velocidad de movimiento entre zonas.</p>
            </div>
            <span className="shrink-0 self-start rounded-md border border-slate-700 bg-slate-900/70 px-2 py-1 font-mono text-xs text-cyan-200">
              {settings.animationSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-cyan-400 transition-all duration-150"
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={settings.animationSpeed}
            onChange={(event) => setSettings({ animationSpeed: Number(event.target.value) })}
          />
        </label>

        <label className="surface-panel interactive-surface min-w-0 w-full px-4 py-3">
          <div className="mb-2 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-100">Canvas zoom</strong>
              <p className="text-xs text-slate-400">Escala general del mundo pixel en el monitor.</p>
            </div>
            <span className="shrink-0 self-start rounded-md border border-slate-700 bg-slate-900/70 px-2 py-1 font-mono text-xs text-cyan-200">
              {percentage(settings.zoom)}
            </span>
          </div>
          <input
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-indigo-400 transition-all duration-150"
            type="range"
            min={MIN_WORLD_ZOOM}
            max={MAX_WORLD_ZOOM}
            step={WORLD_ZOOM_STEP}
            value={settings.zoom}
            onChange={(event) => setSettings({ zoom: Number(event.target.value) })}
          />
        </label>

        <div
          className={
            'surface-panel interactive-surface min-w-0 w-full px-4 py-3 relative ' +
            (isSpriteMenuOpen ? 'z-40' : 'z-0')
          }
        >
          <div className="mb-3 min-w-0">
            <strong className="block text-sm text-slate-100">Agent sprite</strong>
            <p className="text-xs text-slate-400">
              Elige entre el sprite inicial y el sprite actual para todos los agentes.
            </p>
          </div>
          <div className="relative" ref={spriteMenuRef}>
            <button
              type="button"
              onClick={() => setIsSpriteMenuOpen((current) => !current)}
              className={
                'interactive-press inline-flex w-full items-center justify-between gap-2 rounded-full border px-3 py-1 text-[11px] font-medium transition ' +
                spriteTriggerClass(selectedSpriteOption.value)
              }
              aria-expanded={isSpriteMenuOpen}
              aria-haspopup="menu"
            >
              <span className="truncate">
                {selectedSpriteOption.emoji} {selectedSpriteOption.title}
              </span>
              <HeroIcon
                svg={chevronDownSvg}
                className={`h-3 w-3 text-slate-400 transition-transform duration-200 ${
                  isSpriteMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isSpriteMenuOpen ? (
              <div className="motion-scale-in absolute right-0 z-50 mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/95 p-1.5 shadow-[0_20px_60px_rgba(2,6,23,0.75)] backdrop-blur-md">
                {SPRITE_VARIANTS.map((variant) => {
                  const isSelected = settings.spriteVariant === variant.value;
                  return (
                    <button
                      key={variant.value}
                      type="button"
                      onClick={() => {
                        setSettings({ spriteVariant: variant.value });
                        setIsSpriteMenuOpen(false);
                      }}
                      className={
                        'interactive-press flex w-full items-start justify-between rounded-lg px-2 py-1.5 text-left text-xs transition ' +
                        (isSelected
                          ? 'bg-cyan-500/15 text-cyan-100'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-slate-100')
                      }
                      role="menuitemradio"
                      aria-checked={isSelected}
                    >
                      <span className="flex min-w-0 items-start gap-2">
                        <span className="w-3 text-center">{isSelected ? '✓' : ''}</span>
                        <span>{variant.emoji}</span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{variant.title}</span>
                          <span className="block truncate text-[11px] text-slate-400">{variant.description}</span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {selectedSpriteOption.description}
          </p>
        </div>

        <div className="surface-panel interactive-surface min-w-0 w-full px-4 py-3">
          <div className="mb-3 flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-100">Agent sounds</strong>
              <p className="text-xs text-slate-400">Reproduce audio cuando los agentes interactuan.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.soundEnabled}
              onClick={() => setSettings({ soundEnabled: !settings.soundEnabled })}
              className={
                'interactive-press relative h-7 w-12 shrink-0 rounded-full border transition ' +
                (settings.soundEnabled
                  ? 'border-cyan-400/45 bg-cyan-400/20'
                  : 'border-slate-700 bg-slate-800/90')
              }
            >
              <span
                className={
                  'absolute top-0.5 h-5 w-5 rounded-full bg-slate-100 transition-all duration-200 ' +
                  (settings.soundEnabled ? 'left-6' : 'left-0.5')
                }
              />
            </button>
          </div>

          <div className="mb-2 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-100">Sound volume</strong>
              <p className="text-xs text-slate-400">Nivel de audio para eventos de agentes.</p>
            </div>
            <span className="shrink-0 self-start rounded-md border border-slate-700 bg-slate-900/70 px-2 py-1 font-mono text-xs text-cyan-200">
              {percentage(settings.soundVolume)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-cyan-400 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-40"
              type="range"
              min="0"
              max="1"
              step="0.01"
              disabled={!settings.soundEnabled}
              value={settings.soundVolume}
              onChange={(event) => setSettings({ soundVolume: Number(event.target.value) })}
            />
            <button
              type="button"
              onClick={() => agentSoundManager.preview('tool-use')}
              className="interactive-press shrink-0 rounded-md border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400/45 hover:text-cyan-100"
            >
              Test
            </button>
          </div>
        </div>

        <div className="surface-panel interactive-surface min-w-0 w-full p-4">
          <p className="text-[9px] uppercase tracking-[0.22em] text-slate-500">Theme</p>
          <div className="mt-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5 text-xs text-slate-400">
            <p className="font-semibold text-slate-300">Theme preset</p>
            <p className="mt-1 break-words text-xs text-slate-400">OpenCode Pixel Cowork - Office Night</p>
            <div className="mt-2 h-2 rounded-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-400" />
          </div>
        </div>

        <div className="surface-panel interactive-surface min-w-0 w-full p-4">
          <p className="text-[9px] uppercase tracking-[0.22em] text-slate-500">Connection</p>
          <h4 className="mt-1 text-sm font-semibold text-slate-100">Realtime status</h4>

          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-slate-400">WebSocket</span>
              <span
                className={
                  'w-fit rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase ' +
                  statusClass(connectionStatus)
                }
              >
                {connectionStatus}
              </span>
            </div>
            <p className="mt-2 break-all font-mono text-xs text-slate-500">ws://127.0.0.1:3333/ws</p>
          </div>
        </div>
      </div>
    </section>
  );
}
