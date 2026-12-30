export type HeroDashboardEntryTab = 'story' | 'training';

export interface HeroDashboardModalState {
  modalTab: HeroDashboardEntryTab;
  isTraining3DOpen: boolean;
}

export function resolveHeroDashboardModalState(
  tab: HeroDashboardEntryTab,
): HeroDashboardModalState {
  return {
    modalTab: tab,
    isTraining3DOpen: tab === 'training',
  };
}

export function isDirectBackdropClick(event: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
}): boolean {
  return event.target === event.currentTarget;
}