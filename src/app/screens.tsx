// Screen map (ADR 0006: the reducer's `screen` decides what is shown, no router). Screens not built yet fall back to the station;
// room, game, history and settings screens are added by their tasks (T-044, T-047, T-093 and on).
import type { ReactElement } from 'react';

import type { ScreenName } from '../domain/app-state';
import { StationScreen } from '../view/screens/StationScreen';

const SCREENS: Readonly<Partial<Record<ScreenName, () => ReactElement>>> = {
  station: () => <StationScreen />,
};

/** The element for the current screen. */
export function renderScreen(name: ScreenName): ReactElement {
  return (SCREENS[name] ?? SCREENS.station ?? (() => <StationScreen />))();
}
