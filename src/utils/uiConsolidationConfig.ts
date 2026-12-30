export const HIDDEN_DUPLICATE_MAP_TABS: ReadonlySet<string> = new Set([
  'cosmetic_battle_pass',
  'studio_monetization',
  'cloud_sync',
  'release_readiness',
  'gold_master',
  'diplomacy',
  'sects',
  'three_thousand_daos',
  'clan_federation',
]);

export function isConsolidatedDuplicateMapTab(tabId: string): boolean {
  return HIDDEN_DUPLICATE_MAP_TABS.has(tabId);
}

export function filterConsolidatedMapTabs<T extends { id: string }>(
  tabs: readonly T[],
): T[] {
  return tabs.filter((tab) => !isConsolidatedDuplicateMapTab(tab.id));
}
