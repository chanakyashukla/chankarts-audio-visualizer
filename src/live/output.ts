// Projector output window management: a separate, chrome-less window that
// can be moved fullscreen onto a chosen display.

import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { availableMonitors, currentMonitor, type Monitor } from "@tauri-apps/api/window";
import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";

export const LIVE_OUTPUT_LABEL = "live-output";

export interface DisplayInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  isPrimary: boolean;
  /** True for the display currently showing the app window ("This Screen"). */
  isCurrent: boolean;
}

/** Human-readable label: "This Screen" vs clearly external displays. */
export function labelDisplay(d: DisplayInfo, externalCount: number): string {
  const res = `${d.width}\u00d7${d.height}`;
  if (d.isCurrent) return `This Screen \u2014 ${res}`;
  return `External display \u2014 ${d.name} \u2014 ${res}`;
  void externalCount;
}

export function hasExternalDisplay(displays: DisplayInfo[]): boolean {
  return displays.some((d) => !d.isCurrent);
}

export async function listDisplays(): Promise<DisplayInfo[]> {
  const monitors: Monitor[] = await availableMonitors();
  let current: Monitor | null = null;
  try {
    current = await currentMonitor();
  } catch {
    current = null;
  }
  return monitors.map((m, index) => ({
    index,
    name: m.name ?? `Display ${index + 1}`,
    width: m.size.width,
    height: m.size.height,
    x: m.position.x,
    y: m.position.y,
    isPrimary: index === 0,
    isCurrent: current
      ? current.position.x === m.position.x && current.position.y === m.position.y
      : index === 0,
  }));
}

/** Open (or move) the clean output window onto the chosen display. */
export async function openLiveOutput(monitorIndex: number): Promise<void> {
  const monitors = await listDisplays();
  const target = monitors.find((m) => m.index === monitorIndex) ?? monitors[monitors.length - 1];

  const existing = await WebviewWindow.getByLabel(LIVE_OUTPUT_LABEL);
  const win =
    existing ??
    new WebviewWindow(LIVE_OUTPUT_LABEL, {
      url: "/?output=live",
      title: "ChankArts Live Output",
      decorations: false,
      resizable: true,
      fullscreen: false,
      width: target ? target.width : 1280,
      height: target ? target.height : 720,
    });
  if (target) {
    await win.setPosition(new PhysicalPosition(target.x, target.y));
    await win.setSize(new PhysicalSize(target.width, target.height));
  }
  await win.setFullscreen(true).catch(() => undefined);
  await win.setFocus().catch(() => undefined);
  await win.show().catch(() => undefined);
}

export async function closeLiveOutput(): Promise<void> {
  const win = await WebviewWindow.getByLabel(LIVE_OUTPUT_LABEL);
  if (win) {
    await win.close().catch(() => undefined);
  }
}

export async function exitOutputFullscreen(): Promise<void> {
  const win = await WebviewWindow.getByLabel(LIVE_OUTPUT_LABEL);
  if (win) {
    await win.setFullscreen(false).catch(() => undefined);
    await win.setSize(new PhysicalSize(960, 540)).catch(() => undefined);
  }
}
