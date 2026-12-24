export const TICK_RATE = 30;
export const CHECKOUT_TICKS = TICK_RATE;
export const MATCH_TICKS = 240 * TICK_RATE;
export const GOODS = [
  ['Apple', '🍎', 0xe94f57], ['Carrot', '🥕', 0xf58143], ['Milk', '🥛', 0x86c9f1],
  ['Bread', '🍞', 0xe5a35d], ['Donut', '🍩', 0xfa90b9], ['Toilet paper', '🧻', 0xf7eee0],
] as const;
export const INITIAL_ORDER = [1, 0, 1, 1, 0, 0];
export const ORDERS = [INITIAL_ORDER, [0,2,1,0,0,1], [1,0,2,0,1,0], [0,0,1,2,0,1], [2,0,0,0,1,1]];
export const PAD_W = 3.18;
export const PAD_D = 2.18;
