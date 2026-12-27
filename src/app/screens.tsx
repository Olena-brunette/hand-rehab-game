// Screen map (ADR 0006: the reducer's `screen` decides what is shown, no router). Screens not built yet fall back to the station;
// the game screen is added by its tasks (T-047 and on); history and settings are minimal until T-093.
import type { ReactElement } from 'react';

import type { ScreenName } from '../domain/app-state';
import { HistoryScreen } from '../view/screens/HistoryScreen';
import { RoomRepairScreen } from '../view/screens/RoomRepairScreen';
import { SettingsScreen } from '../view/screens/SettingsScreen';
import { StationScreen } from '../view/screens/StationScreen';

const SCREENS: Readonly<Partial<Record<ScreenName, () => ReactElement>>> = {
  station: () => <StationScreen />,
  room: () => <RoomRepairScreen />,
  history: () => <HistoryScreen />,
  settings: () => <SettingsScreen />,
};

/** The element for the current screen. */
export function renderScreen(name: ScreenName): ReactElement {
  return (SCREENS[name] ?? SCREENS.station ?? (() => <StationScreen />))();
}
