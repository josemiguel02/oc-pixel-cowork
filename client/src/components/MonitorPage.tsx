import PixiStage from './PixiStage';
import AgentsPanel from './AgentsPanel';
import { useAgentStore } from '../state/agent-store';
import ActivityFeed from './ActivityFeed';
import SessionsPanel from './SessionsPanel';
import LeaderboardPage from './LeaderboardPage';
import TasksPage from './TasksPage';
import SettingsPage from './SettingsPage';
import { useLayoutStore } from '../state/layout-store';
import HeroIcon from './HeroIcon';
import zoomInSvg from 'heroicons/24/outline/magnifying-glass-plus.svg?raw';
import zoomOutSvg from 'heroicons/24/outline/magnifying-glass-minus.svg?raw';
import resetZoomSvg from 'heroicons/24/outline/arrows-pointing-in.svg?raw';
import {
  MAX_WORLD_ZOOM,
  MIN_WORLD_ZOOM,
  WORLD_ZOOM_STEP,
  clampWorldZoom,
} from '../constants/zoom';

function clampZoom(value: number): number {
  return clampWorldZoom(value);
}

interface MonitorPageProps {
  rightPanel: 'monitor' | 'activity' | 'sessions' | 'leaderboard' | 'tasks' | 'settings';
}

export default function MonitorPage({ rightPanel }: MonitorPageProps) {
  const zoom = useAgentStore((state) => state.settings.zoom);
  const setSettings = useAgentStore((state) => state.setSettings);
  const requestCanvasFit = useLayoutStore((state) => state.requestCanvasFit);

  const handleZoomIn = () => {
    setSettings({ zoom: clampZoom(zoom + WORLD_ZOOM_STEP) });
  };

  const handleZoomOut = () => {
    setSettings({ zoom: clampZoom(zoom - WORLD_ZOOM_STEP) });
  };

  const handleZoomReset = () => {
    requestCanvasFit();
  };

  const renderRightPanel = () => {
    if (rightPanel === 'monitor') return <AgentsPanel />;
    if (rightPanel === 'activity') return <ActivityFeed compact />;
    if (rightPanel === 'sessions') return <SessionsPanel compact />;
    if (rightPanel === 'leaderboard') return <LeaderboardPage />;
    if (rightPanel === 'tasks') return <TasksPage />;
    return <SettingsPage />;
  };

  return (
    <section className="motion-fade-in flex min-h-0 min-w-0 flex-col gap-3 h-full lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:flex-1">
        <div className="surface-panel flex flex-col p-3 lg:min-h-0 lg:flex-1">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[9px] uppercase tracking-[0.24em] text-slate-500">Pixel World</p>
              <h3 className="text-sm font-semibold text-slate-100">Realtime Agent Floor</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="interactive-press glass-chip">Office</span>
            </div>
          </div>
          <div className="min-h-[320px] lg:min-h-0 lg:flex-1">
            <PixiStage />
          </div>
        </div>

        <div className="surface-panel flex flex-wrap items-center gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={handleZoomIn}
            className="interactive-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-base font-semibold text-slate-200 shadow-[0_10px_30px_rgba(2,6,23,0.45)] hover:border-cyan-400/50 hover:text-cyan-100"
            aria-label="Zoom in"
            title="Zoom in"
          >
            <HeroIcon svg={zoomInSvg} className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="interactive-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-base font-semibold text-slate-200 shadow-[0_10px_30px_rgba(2,6,23,0.45)] hover:border-cyan-400/50 hover:text-cyan-100"
            aria-label="Zoom out"
            title="Zoom out"
          >
            <HeroIcon svg={zoomOutSvg} className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomReset}
            className="interactive-press inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-200 shadow-[0_10px_30px_rgba(2,6,23,0.45)] hover:border-cyan-400/50 hover:text-cyan-100"
            aria-label="Fit view"
            title="Fit view"
          >
            <HeroIcon svg={resetZoomSvg} className="h-4 w-4" />
          </button>
          <input
            type="range"
            min={MIN_WORLD_ZOOM}
            max={MAX_WORLD_ZOOM}
            step={WORLD_ZOOM_STEP}
            value={zoom}
            onChange={(event) => setSettings({ zoom: Number(event.target.value) })}
            aria-label="Map zoom"
            className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-slate-800 accent-cyan-400 transition-all duration-150"
          />
          <span className="font-mono text-[10px] text-cyan-300">{Math.round(zoom * 100)}%</span>
        </div>
      </div>

      <aside className="motion-fade-in flex min-h-0 min-w-0 flex-col gap-3 overflow-hidden flex-1 lg:h-full lg:flex-none">
        {renderRightPanel()}
      </aside>
    </section>
  );
}
