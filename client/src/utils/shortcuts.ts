function detectMacOS(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

  const userAgentData = (navigator as Navigator & {
    userAgentData?: { platform?: string };
  }).userAgentData;

  const platform = (userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  return platform.includes('mac');
}

export function isMacOS(): boolean {
  return detectMacOS();
}

export function formatPrimaryShortcut(letter: string): string {
  const key = letter.trim().toUpperCase();
  return isMacOS() ? `⌘ ${key}` : `Ctrl ${key}`;
}

export function matchesPrimaryShortcut(event: KeyboardEvent, letter: string): boolean {
  const mac = isMacOS();
  const primaryPressed = mac ? event.metaKey : event.ctrlKey;
  const secondaryPressed = mac ? event.ctrlKey : event.metaKey;

  if (!primaryPressed || secondaryPressed || event.altKey) return false;
  return event.key.toLowerCase() === letter.toLowerCase();
}
