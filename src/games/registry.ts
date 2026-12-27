// Room registry (AC-2, AC-3; contracts/game-module.md "Registry"): the five station rooms in station order.
// In 000 no room has a game module yet, so every room shows «Ремонтується». Games add their `module` in their own features.
import type { ComponentType } from 'react';

import type { GameModule } from '../domain/game-module';
import { GAME_IDS, type GameId } from '../domain/ids';
import type { MessageKey } from '../i18n/uk';
import {
  EnergokontaktyIcon,
  ManipuliatorIcon,
  PlataIcon,
  PultIcon,
  type RoomIconProps,
  VantazhnyiIcon,
} from '../view/components/RoomIcon';

export interface Room {
  readonly gameId: GameId;
  /** Visible room name (dictionary key). */
  readonly nameKey: MessageKey;
  /** Decorative icon, always shown next to the name (`aria-hidden`). */
  readonly Icon: ComponentType<RoomIconProps>;
  /** The room's game; `undefined` → the room is under repair. */
  readonly module?: GameModule<unknown, unknown, unknown>;
}

const ROOMS_BY_ID: Readonly<Record<GameId, Room>> = {
  plata: { gameId: 'plata', nameKey: 'room.plata', Icon: PlataIcon },
  pult: { gameId: 'pult', nameKey: 'room.pult', Icon: PultIcon },
  energokontakty: {
    gameId: 'energokontakty',
    nameKey: 'room.energokontakty',
    Icon: EnergokontaktyIcon,
  },
  manipuliator: { gameId: 'manipuliator', nameKey: 'room.manipuliator', Icon: ManipuliatorIcon },
  vantazhnyi: { gameId: 'vantazhnyi', nameKey: 'room.vantazhnyi', Icon: VantazhnyiIcon },
};

/** All rooms in station order (Плата first), following `GAME_IDS`. */
export const rooms: ReadonlyArray<Room> = GAME_IDS.map((id) => ROOMS_BY_ID[id]);

export function roomById(gameId: GameId): Room {
  return ROOMS_BY_ID[gameId];
}
