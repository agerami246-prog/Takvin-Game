export interface VisibleHudFeatures {
  showPlanetButton: boolean;
  showArmyAndBattle: boolean;
  showDaoLaws: boolean;
  showEvolutionTab: boolean;
  showGalaxyTab: boolean;
  showHellTab: boolean;
  showFleetWidgets: boolean;
}

export function getVisibleHudFeatures(
  cityLevel: number,
  hasFleet: boolean,
): VisibleHudFeatures {
  return {
    showPlanetButton: cityLevel >= 2,
    showArmyAndBattle: cityLevel >= 2,
    showDaoLaws: cityLevel >= 3,
    showEvolutionTab: cityLevel >= 3,
    showGalaxyTab: cityLevel >= 4,
    showHellTab: cityLevel >= 5,
    showFleetWidgets: hasFleet || cityLevel >= 5,
  };
}
