// Live keyboard shortcuts - shared by fullscreen and control modes, and
// never firing while the user is typing in a field.

export interface LiveShortcutApi {
  next: () => void;
  prev: () => void;
  blackout: () => void;
  freeze: () => void;
  exitFullscreen: () => void;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(
    el &&
      (el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.tagName === "SELECT" ||
        el.isContentEditable),
  );
}

/**
 * Returns true when the key was handled as a live shortcut.
 * Esc always routes to exitFullscreen in fullscreen mode.
 */
export function handleLiveKey(
  key: string,
  code: string,
  typing: boolean,
  api: LiveShortcutApi,
): boolean {
  if (typing) return false;
  switch (key) {
    case "Escape":
      api.exitFullscreen();
      return true;
    case "B":
    case "b":
      api.blackout();
      return true;
    case "N":
    case "n":
      api.next();
      return true;
    case "P":
    case "p":
      api.prev();
      return true;
    default:
      break;
  }
  if (code === "Space") {
    api.freeze();
    return true;
  }
  return false;
}

/** Overlay auto-hide: visible for `hideMs` after the last pointer move. */
export function shouldHideOverlay(lastMoveAt: number, now: number, hideMs = 2600): boolean {
  return now - lastMoveAt > hideMs;
}
