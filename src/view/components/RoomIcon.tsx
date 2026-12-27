// Room icons (AC-2): original inline SVG line drawings, one per station room, in the visual language of Appendix A.
// Purely decorative: always shown next to the visible room name (never the only cue), so hidden from assistive technology.
// Colour follows `currentColor`; the size is in rem so it scales with text.
import type { ReactNode } from 'react';

import type { GameId } from '../../domain/ids';

interface IconFrameProps {
  readonly className?: string | undefined;
  readonly children: ReactNode;
}

function IconFrame({ className, children }: IconFrameProps) {
  return (
    <svg
      className={className}
      width="1.75rem"
      height="1.75rem"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export interface RoomIconProps {
  readonly className?: string | undefined;
}

/** Плата: a square chip with pins on every side and a circuit trace. */
export function PlataIcon({ className }: RoomIconProps) {
  return (
    <IconFrame className={className}>
      <rect x="9" y="9" width="14" height="14" rx="2" />
      <path d="M13 9V5M19 9V5M13 27v-4M19 27v-4M9 13H5M9 19H5M27 13h-4M27 19h-4" />
      <path d="M13 16h3l2 3" />
      <circle cx="19" cy="19" r="1" fill="currentColor" />
    </IconFrame>
  );
}

/** Пульт керування: a console with a row of five keys, one of them pressed. */
export function PultIcon({ className }: RoomIconProps) {
  return (
    <IconFrame className={className}>
      <rect x="3" y="10" width="26" height="15" rx="3" />
      <path d="M8 15v5M12 15v5M20 15v5M24 15v5" />
      <rect x="14.5" y="15" width="3" height="5" rx="1" fill="currentColor" />
      <path d="M16 10V6" />
      <circle cx="16" cy="5" r="1.5" />
    </IconFrame>
  );
}

/** Енергоконтакти: two contact pads bridged by a spark. */
export function EnergokontaktyIcon({ className }: RoomIconProps) {
  return (
    <IconFrame className={className}>
      <circle cx="7" cy="23" r="3.5" />
      <circle cx="25" cy="9" r="3.5" />
      <path d="M17.5 6l-5 10h6l-5 10" />
    </IconFrame>
  );
}

/** Маніпулятор: a jointed robot arm on a base with an open two-finger gripper. */
export function ManipuliatorIcon({ className }: RoomIconProps) {
  return (
    <IconFrame className={className}>
      <path d="M5 27h12" />
      <path d="M11 27v-4" />
      <path d="M11 23l-2-9 11-4" />
      <circle cx="9" cy="14" r="2" />
      <path d="M20 10l4-3M20 10l5 1" />
    </IconFrame>
  );
}

/** Вантажний відсік: a cargo orb resting in a tray. */
export function VantazhnyiIcon({ className }: RoomIconProps) {
  return (
    <IconFrame className={className}>
      <circle cx="16" cy="13" r="7" />
      <path d="M12.5 10.5a4 4 0 0 1 3-2" />
      <path d="M4 20h24l-3 6H7z" />
    </IconFrame>
  );
}

const ICONS: Readonly<Record<GameId, (props: RoomIconProps) => ReactNode>> = {
  plata: PlataIcon,
  pult: PultIcon,
  energokontakty: EnergokontaktyIcon,
  manipuliator: ManipuliatorIcon,
  vantazhnyi: VantazhnyiIcon,
};

export interface RoomIconByIdProps extends RoomIconProps {
  readonly gameId: GameId;
}

/** The icon of a room by its game id. */
export function RoomIcon({ gameId, className }: RoomIconByIdProps) {
  const Icon = ICONS[gameId];
  return <Icon className={className} />;
}
