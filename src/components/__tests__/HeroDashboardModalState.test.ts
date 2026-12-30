import { describe, expect, it } from 'vitest';
import {
  isDirectBackdropClick,
  resolveHeroDashboardModalState,
} from '../heroDashboardModalState';

describe('HeroDashboard modal entry routes', () => {
  it('opens the hero story route without opening the 3D training modal', () => {
    expect(resolveHeroDashboardModalState('story')).toEqual({
      modalTab: 'story',
      isTraining3DOpen: false,
    });
  });

  it('opens the 3D training route for the training action', () => {
    expect(resolveHeroDashboardModalState('training')).toEqual({
      modalTab: 'training',
      isTraining3DOpen: true,
    });
  });

  it('dismisses only when the backdrop itself receives the click', () => {
    const backdrop = {} as EventTarget;
    const storyContent = {} as EventTarget;
    const trainingPortal = {} as EventTarget;

    expect(isDirectBackdropClick({ target: backdrop, currentTarget: backdrop })).toBe(true);
    expect(isDirectBackdropClick({ target: storyContent, currentTarget: backdrop })).toBe(false);
    expect(isDirectBackdropClick({ target: trainingPortal, currentTarget: backdrop })).toBe(false);
  });
});