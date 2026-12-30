/**
 * موتور کنترل‌های استاندارد دسکتاپ ویندوز (Desktop Keyboard & Mouse Controls — ROLE_14 / ROLE_15)
 *
 * بدون تداخل با فرم‌های متنی یا شورتکات‌های مرورگر، کلیدهای حرکت دوربین، زوم،
 * مکث، بستن پنجره، تمام‌صفحه و پرش سریع به ۸ بنای شاخص سیاره را مدیریت می‌کند.
 */

export const TAKVIN_DESKTOP_CAMERA_NUDGE_EVENT = 'takvin:desktop-camera-nudge' as const;
export const TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT = 'takvin:runtime-fps-snapshot' as const;

export interface DesktopCameraNudgeDetail {
  readonly orbitDeltaX: number;
  readonly orbitDeltaY: number;
  readonly zoomDelta: number;
}

export interface RuntimeFpsSnapshotDetail {
  readonly fps: number;
  readonly scaleLevel: 0 | 1 | 2;
  readonly dpr: number;
}

export type DesktopShortcutAction =
  | { readonly type: 'camera_nudge'; readonly detail: DesktopCameraNudgeDetail }
  | { readonly type: 'toggle_pause' }
  | { readonly type: 'close_modal' }
  | { readonly type: 'toggle_fullscreen' }
  | { readonly type: 'fly_to_landmark'; readonly index: number }
  | { readonly type: 'cycle_quality' };

export interface DesktopShortcutKeyEvent {
  readonly code: string;
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
}

export const DESKTOP_SHORTCUT_HINTS_FA: ReadonlyArray<{
  readonly keys: string;
  readonly labelFa: string;
}> = Object.freeze([
  { keys: 'WASD / فلش', labelFa: 'چرخش دوربین' },
  { keys: 'Q / E / اسکرول', labelFa: 'زوم' },
  { keys: '1–8', labelFa: 'بناها' },
  { keys: 'Space', labelFa: 'مکث' },
  { keys: 'Esc', labelFa: 'بستن' },
  { keys: 'F11', labelFa: 'تمام‌صفحه' },
]);

export function isEditableEventTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
  };
  if (el.isContentEditable) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function resolveDesktopShortcutAction(
  event: DesktopShortcutKeyEvent,
): DesktopShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  switch (event.code) {
    case 'KeyA':
    case 'ArrowLeft':
      return { type: 'camera_nudge', detail: { orbitDeltaX: -0.18, orbitDeltaY: 0, zoomDelta: 0 } };
    case 'KeyD':
    case 'ArrowRight':
      return { type: 'camera_nudge', detail: { orbitDeltaX: 0.18, orbitDeltaY: 0, zoomDelta: 0 } };
    case 'KeyW':
    case 'ArrowUp':
      return { type: 'camera_nudge', detail: { orbitDeltaX: 0, orbitDeltaY: -0.12, zoomDelta: 0 } };
    case 'KeyS':
    case 'ArrowDown':
      return { type: 'camera_nudge', detail: { orbitDeltaX: 0, orbitDeltaY: 0.12, zoomDelta: 0 } };
    case 'KeyE':
    case 'Equal':
    case 'NumpadAdd':
      return { type: 'camera_nudge', detail: { orbitDeltaX: 0, orbitDeltaY: 0, zoomDelta: -1 } };
    case 'KeyQ':
    case 'Minus':
    case 'NumpadSubtract':
      return { type: 'camera_nudge', detail: { orbitDeltaX: 0, orbitDeltaY: 0, zoomDelta: 1 } };
    case 'Space':
      return { type: 'toggle_pause' };
    case 'Escape':
      return { type: 'close_modal' };
    case 'F11':
      return { type: 'toggle_fullscreen' };
    case 'KeyP':
      return event.shiftKey ? { type: 'cycle_quality' } : null;
    default:
      break;
  }

  if (/^Digit[1-8]$/.test(event.code)) {
    const idx = Number(event.code.slice(5)) - 1;
    if (idx >= 0 && idx <= 7) {
      return { type: 'fly_to_landmark', index: idx };
    }
  }

  return null;
}

export function dispatchDesktopCameraNudge(detail: DesktopCameraNudgeDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<DesktopCameraNudgeDetail>(TAKVIN_DESKTOP_CAMERA_NUDGE_EVENT, { detail }));
}
