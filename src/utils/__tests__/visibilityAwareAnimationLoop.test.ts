import { describe, expect, it, vi } from 'vitest';
import {
  startVisibilityAwareAnimationLoop,
  type VisibilityAwareAnimationHost,
} from '../visibilityAwareAnimationLoop';

function createAnimationHost() {
  let hidden = false;
  let nextId = 1;
  const frames = new Map<number, FrameRequestCallback>();
  const timers = new Map<number, () => void>();
  const listeners = new Set<EventListener>();
  const host: VisibilityAwareAnimationHost = {
    document: {
      get hidden() {
        return hidden;
      },
      addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) =>
        listeners.add(listener as EventListener),
      removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) =>
        listeners.delete(listener as EventListener),
    },
    requestAnimationFrame: (callback) => {
      const id = nextId++;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
    setTimeout: (callback) => {
      const id = nextId++;
      timers.set(id, callback);
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    now: () => 0,
  };

  return {
    host,
    frames,
    timers,
    listeners,
    setHidden(value: boolean) {
      hidden = value;
      listeners.forEach((listener) => listener(new Event('visibilitychange')));
    },
    runNextFrame(timestamp = 16) {
      const [id, callback] = frames.entries().next().value ?? [];
      if (typeof id !== 'number' || !callback) return;
      frames.delete(id);
      callback(timestamp);
    },
  };
}

describe('startVisibilityAwareAnimationLoop', () => {
  it('cancels pending frames while hidden and resumes when visible', () => {
    const animationHost = createAnimationHost();
    const onFrame = vi.fn();
    const stop = startVisibilityAwareAnimationLoop(onFrame, undefined, animationHost.host);

    expect(animationHost.frames.size).toBe(1);
    animationHost.setHidden(true);
    expect(animationHost.frames.size).toBe(0);
    expect(animationHost.timers.size).toBe(0);

    animationHost.setHidden(false);
    expect(animationHost.frames.size).toBe(1);
    animationHost.runNextFrame(42);
    expect(onFrame).toHaveBeenCalledOnce();
    expect(animationHost.frames.size).toBe(1);

    stop();
    expect(animationHost.frames.size).toBe(0);
    expect(animationHost.listeners.size).toBe(0);
  });

  it('paces callbacks at the selected target frame rate and clears timers on stop', () => {
    const animationHost = createAnimationHost();
    const onFrame = vi.fn();
    const stop = startVisibilityAwareAnimationLoop(onFrame, () => 30, animationHost.host);

    animationHost.runNextFrame(16);
    expect(onFrame).toHaveBeenCalledOnce();
    expect(animationHost.frames.size).toBe(0);
    expect(animationHost.timers.size).toBe(1);

    animationHost.setHidden(true);
    expect(animationHost.timers.size).toBe(0);
    stop();
  });
});