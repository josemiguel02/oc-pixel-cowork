import { create } from 'zustand';

const DEFAULT_HEADER_HEIGHT = 60;

function initialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem('oc-pixel-sidebar-collapsed') === 'true';
}

export interface LayoutStoreState {
  sidebarCollapsed: boolean;
  headerHeight: number;
  layoutVersion: number;
  fitRequestId: number;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setHeaderHeight: (height: number) => void;
  notifyLayoutSettled: () => void;
  requestCanvasFit: () => void;
}

export const useLayoutStore = create<LayoutStoreState>((set) => ({
  sidebarCollapsed: initialSidebarCollapsed(),
  headerHeight: DEFAULT_HEADER_HEIGHT,
  layoutVersion: 0,
  fitRequestId: 0,

  setSidebarCollapsed: (collapsed) =>
    set((state) => {
      if (state.sidebarCollapsed === collapsed) return state;
      return { sidebarCollapsed: collapsed };
    }),

  toggleSidebar: () =>
    set((state) => ({
      sidebarCollapsed: !state.sidebarCollapsed,
    })),

  setHeaderHeight: (height) =>
    set((state) => {
      if (!Number.isFinite(height)) return state;
      const nextHeight = Math.max(0, Math.ceil(height));
      if (nextHeight === state.headerHeight) return state;
      return { headerHeight: nextHeight, layoutVersion: state.layoutVersion + 1 };
    }),

  notifyLayoutSettled: () =>
    set((state) => ({
      layoutVersion: state.layoutVersion + 1,
    })),

  requestCanvasFit: () =>
    set((state) => ({
      fitRequestId: state.fitRequestId + 1,
    })),
}));
