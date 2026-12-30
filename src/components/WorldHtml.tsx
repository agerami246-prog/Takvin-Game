import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { computeWorldLabelSafeZoneOpacity } from '../utils/visualPolishPassHelpers';

export interface WorldHtmlProps {
  position?: [number, number, number];
  center?: boolean;
  distanceFactor?: number;
  zIndexRange?: [number, number];
  /** حداقل فاصله از لبه بالایی صفحه (پیکسل) برای جلوگیری از همپوشانی با نوار HUD بالا */
  minScreenY?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

interface OverlayEntry {
  id: string;
  children: React.ReactNode;
  center: boolean;
  style?: React.CSSProperties;
  bindElement: (el: HTMLDivElement | null) => void;
}

let nextWorldHtmlId = 0;
const overlayEntries = new Map<string, OverlayEntry>();
const overlayListeners = new Set<() => void>();
let notifyQueued = false;

function scheduleOverlayNotify(): void {
  if (notifyQueued) return;
  notifyQueued = true;
  queueMicrotask(() => {
    notifyQueued = false;
    overlayListeners.forEach((listener) => listener());
  });
}

const _worldPos = new THREE.Vector3();
const _projected = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _camDir = new THREE.Vector3();

/**
 * میزبان هم‌تراز HTML برای برچسب‌های سه‌بعدی دنیای بازی.
 * بدون ساخت ریشه مجزای ReactDOM یا فراخوانی unmount هم‌زمان، تمام برچسب‌ها را در درخت اصلی React رندر می‌کند.
 */
export interface WorldHtmlOverlayProps {
  /** When true (e.g., modal or full world map open), hides all floating 3D labels. */
  hidden?: boolean;
}

export const WorldHtmlOverlay: React.FC<WorldHtmlOverlayProps> = ({ hidden = false }) => {
  const [, setRevision] = useState(0);

  useEffect(() => {
    const onChange = () => {
      setRevision((prev) => prev + 1);
    };
    overlayListeners.add(onChange);
    // همگام‌سازی اولیه در صورت ثبت شدن ورودی‌ها پیش از mount میزبان
    if (overlayEntries.size > 0) {
      onChange();
    }
    return () => {
      overlayListeners.delete(onChange);
    };
  }, []);

  const entries = Array.from(overlayEntries.values());
  if (hidden || entries.length === 0) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden z-[4]"
      aria-hidden="false"
    >
      {entries.map((entry) => (
        <div
          key={entry.id}
          ref={entry.bindElement}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            transformOrigin: '0 0',
            pointerEvents: 'none',
            display: 'none',
          }}
        >
          <div
            style={{
              transform: entry.center ? 'translate3d(-50%, -50%, 0)' : 'none',
              ...entry.style,
            }}
          >
            {entry.children}
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * جایگزین ایمن و سازگار با React 19 برای کامپوننت <Html> در صحنه‌های R3F.
 */
export const WorldHtml: React.FC<WorldHtmlProps> = ({
  position = [0, 0, 0],
  center = false,
  distanceFactor,
  zIndexRange = [10, 1],
  minScreenY,
  style,
  children,
}) => {
  const { camera, size } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const domElRef = useRef<HTMLDivElement | null>(null);
  const idRef = useRef<string>('');
  if (!idRef.current) {
    nextWorldHtmlId += 1;
    idRef.current = `world_html_${nextWorldHtmlId}`;
  }
  const id = idRef.current;

  const lastTransformRef = useRef({
    visible: false,
    x: Number.NaN,
    y: Number.NaN,
    scale: Number.NaN,
    zIndex: Number.NaN,
    opacity: Number.NaN,
    dirty: true,
  });

  const bindElement = useCallback((el: HTMLDivElement | null) => {
    domElRef.current = el;
    if (el) {
      lastTransformRef.current.dirty = true;
    }
  }, []);

  useEffect(() => {
    overlayEntries.set(id, {
      id,
      children,
      center,
      style,
      bindElement,
    });
    scheduleOverlayNotify();
  }, [id, children, center, style, bindElement]);

  useEffect(() => {
    return () => {
      overlayEntries.delete(id);
      domElRef.current = null;
      scheduleOverlayNotify();
    };
  }, [id]);

  useFrame(() => {
    const group = groupRef.current;
    const el = domElRef.current;
    if (!group || !el) return;

    const last = lastTransformRef.current;

    let hiddenByAncestor = false;
    let cursor: THREE.Object3D | null = group;
    while (cursor) {
      if (!cursor.visible) {
        hiddenByAncestor = true;
        break;
      }
      cursor = cursor.parent;
    }

    if (hiddenByAncestor) {
      if (last.visible || last.dirty) {
        el.style.display = 'none';
        last.visible = false;
        last.dirty = false;
      }
      return;
    }

    camera.updateMatrixWorld();
    group.updateWorldMatrix(true, false);

    _worldPos.setFromMatrixPosition(group.matrixWorld);
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    _delta.copy(_worldPos).sub(_camPos);
    camera.getWorldDirection(_camDir);

    const isBehind = _delta.angleTo(_camDir) > Math.PI / 2;
    const dist = _camPos.distanceTo(_worldPos);

    _projected.copy(_worldPos).project(camera);
    const widthHalf = size.width / 2;
    const heightHalf = size.height / 2;
    const screenX = _projected.x * widthHalf + widthHalf;
    const rawScreenY = -_projected.y * heightHalf + heightHalf;

    const inViewport =
      !isBehind &&
      screenX >= -260 &&
      screenX <= size.width + 260 &&
      rawScreenY >= -200 &&
      rawScreenY <= size.height + 200;

    const safeOpacity = computeWorldLabelSafeZoneOpacity(_projected.x, _projected.y);

    if (!inViewport || safeOpacity <= 0.01) {
      if (last.visible || last.dirty) {
        el.style.display = 'none';
        el.style.opacity = '0';
        last.visible = false;
        last.opacity = 0;
        last.dirty = false;
      }
      return;
    }

    const screenY = minScreenY !== undefined ? Math.max(minScreenY, rawScreenY) : rawScreenY;

    let scale = 1;
    if (distanceFactor !== undefined) {
      if (camera instanceof THREE.PerspectiveCamera) {
        const vFOV = (camera.fov * Math.PI) / 180;
        const scaleFOV = 2 * Math.tan(vFOV / 2) * Math.max(0.5, dist);
        scale = Math.max(0.42, Math.min(1.38, distanceFactor / scaleFOV));
      } else if (camera instanceof THREE.OrthographicCamera) {
        scale = Math.max(0.42, Math.min(1.38, camera.zoom * distanceFactor * 0.02));
      }
    }

    const safeMaxZ = Math.max(1, Math.min(12, zIndexRange[0]));
    const safeMinZ = Math.max(1, Math.min(safeMaxZ, zIndexRange[1]));
    let zIndex = safeMaxZ;
    if (
      camera instanceof THREE.PerspectiveCamera ||
      camera instanceof THREE.OrthographicCamera
    ) {
      const a = (safeMinZ - safeMaxZ) / Math.max(0.001, camera.far - camera.near);
      const b = safeMinZ - a * camera.far;
      zIndex = Math.max(safeMinZ, Math.min(safeMaxZ, Math.round(a * dist + b)));
    }

    const posChanged =
      last.dirty ||
      !last.visible ||
      Math.abs(last.x - screenX) > 0.15 ||
      Math.abs(last.y - screenY) > 0.15 ||
      Math.abs(last.scale - scale) > 0.002;

    if (!last.visible || last.dirty) {
      el.style.display = 'block';
      last.visible = true;
    }

    if (last.dirty || last.zIndex !== zIndex) {
      el.style.zIndex = String(zIndex);
      last.zIndex = zIndex;
    }

    if (last.dirty || Number.isNaN(last.opacity) || Math.abs(last.opacity - safeOpacity) > 0.015) {
      el.style.opacity = safeOpacity.toFixed(2);
      last.opacity = safeOpacity;
    }

    if (posChanged) {
      el.style.transform = `translate3d(${screenX.toFixed(1)}px,${screenY.toFixed(1)}px,0) scale(${scale.toFixed(4)})`;
      last.x = screenX;
      last.y = screenY;
      last.scale = scale;
    }

    last.dirty = false;
  });

  return <group ref={groupRef} position={position} />;
};
