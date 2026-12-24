import { TICK_RATE } from './game.ts';

export const PowerKind = {
  Speed: 0,
  Shield: 1,
  Spill: 2,
  Thunder: 3,
  Chicken: 4,
  Ice: 5,
} as const;
export type PowerKind = typeof PowerKind[keyof typeof PowerKind];
export const BLAST_RADIUS = 2.55;
export const BOMB_FUSE_SECONDS = 7;
export const BOMB_WARNING_SECONDS = 2;
export const THUNDER_STUN_TICKS = 2 * TICK_RATE;
export const CHICKEN_SPEED = 7.2;
export const CHICKEN_LIFE_TICKS = 210;
export const ICE_TICKS = 48;
export const ICE_SLOW_MULTIPLIER = .5;
export const WALK_SPEED = 4.2;
export const SPEED_MULTIPLIER = 1.5;
