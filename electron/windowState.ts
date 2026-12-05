import { screen, type BrowserWindow, type Rectangle } from 'electron';
import fs from 'fs';
import path from 'path';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

const DEFAULT_STATE: WindowState = {
  width: 1280,
  height: 820,
  isMaximized: false,
};

function isVisibleOnAnyDisplay(bounds: Partial<Rectangle>): boolean {
  if (
    typeof bounds.x !== 'number' ||
    typeof bounds.y !== 'number' ||
    typeof bounds.width !== 'number' ||
    typeof bounds.height !== 'number'
  ) {
    return false;
  }
  const displays = screen.getAllDisplays();
  return displays.some((display) => {
    const area = display.workArea;
    const overlapX =
      Math.min(bounds.x! + bounds.width!, area.x + area.width) -
      Math.max(bounds.x!, area.x);
    const overlapY =
      Math.min(bounds.y! + bounds.height!, area.y + area.height) -
      Math.max(bounds.y!, area.y);
    return overlapX >= 100 && overlapY >= 100;
  });
}

export function loadWindowState(userDataDir: string): WindowState {
  const filePath = path.join(userDataDir, 'window-state.json');
  try {
    if (!fs.existsSync(filePath)) {
      return { ...DEFAULT_STATE };
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<WindowState>;
    const width =
      typeof raw.width === 'number' && raw.width >= 960
        ? Math.round(raw.width)
        : DEFAULT_STATE.width;
    const height =
      typeof raw.height === 'number' && raw.height >= 640
        ? Math.round(raw.height)
        : DEFAULT_STATE.height;
    const isMaximized = Boolean(raw.isMaximized);

    if (isVisibleOnAnyDisplay({ x: raw.x, y: raw.y, width, height })) {
      return {
        x: Math.round(raw.x!),
        y: Math.round(raw.y!),
        width,
        height,
        isMaximized,
      };
    }

    return { width, height, isMaximized };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveWindowState(userDataDir: string, win: BrowserWindow): void {
  if (win.isDestroyed()) return;
  const filePath = path.join(userDataDir, 'window-state.json');
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  const state: WindowState = {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    isMaximized,
  };
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}
