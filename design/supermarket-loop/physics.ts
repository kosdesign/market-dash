import { PAD_W, PAD_D } from '../../shared/game.ts';
export const WIDTH = 28;
export const DEPTH = 22;
type Position = { x: number; z: number };
type Fixture = Position & { w: number; d: number };
type Arena = { pads: Position[]; obstacles: Fixture[] };
const RADIUS = 0.48;
export const CART_OFFSET = .59;
const CART_RADIUS = .36;
export const near = (x: number, z: number, a: {x:number;z:number}, radius: number) =>
  (x - a.x) ** 2 + (z - a.z) ** 2 <= radius ** 2;
export const checkoutLane = (x: number, z: number, arena: Arena) => arena.pads.findIndex(pad =>
  Math.abs(x - pad.x) <= PAD_W / 2 && Math.abs(z - pad.z) <= PAD_D / 2);
type Contact = { x: number; z: number };

function obstacleContact(x: number, z: number, radius: number, arena: Arena): Contact | undefined {
  if (x < radius) return { x: 1, z: 0 };
  if (x > WIDTH - radius) return { x: -1, z: 0 };
  if (z < radius) return { x: 0, z: 1 };
  if (z > DEPTH - radius) return { x: 0, z: -1 };

  for (const fixture of arena.obstacles) {
    const dx = x - fixture.x;
    const dz = z - fixture.z;
    const halfW = fixture.w / 2;
    const halfD = fixture.d / 2;
    // The circle touches a rounded corner instead of the corner of an expanded box.
    const sideX = Math.max(0, Math.abs(dx) - halfW);
    const sideZ = Math.max(0, Math.abs(dz) - halfD);
    const distanceSquared = sideX * sideX + sideZ * sideZ;
    if (distanceSquared >= radius * radius) continue;
    if (distanceSquared > 0) {
      const distance = Math.sqrt(distanceSquared);
      return { x: Math.sign(dx) * sideX / distance, z: Math.sign(dz) * sideZ / distance };
    }
    return halfW - Math.abs(dx) < halfD - Math.abs(dz)
      ? { x: dx >= 0 ? 1 : -1, z: 0 }
      : { x: 0, z: dz >= 0 ? 1 : -1 };
  }
}

function fits(x: number, z: number, radius: number, arena: Arena) {
  return !obstacleContact(x, z, radius, arena);
}

type DirectionalPosition = { x: number; z: number; heading: number };

export function cartPosition({x,z,heading}: DirectionalPosition, arena: Arena) {
  const dx = Math.sin(heading), dz = Math.cos(heading);
  // Shorten the draw point when turning in place next to a fixture.
  let distance = CART_OFFSET;
  if (!fits(x + dx * distance, z + dz * distance, CART_RADIUS, arena)) {
    let low = 0, high = distance;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      if (fits(x + dx * mid, z + dz * mid, CART_RADIUS, arena)) low = mid;
      else high = mid;
    }
    distance = low;
  }
  return { x: x + dx * distance, z: z + dz * distance };
}

export function driverCheckoutLane(driver: DirectionalPosition, arena: Arena) {
  const cart = cartPosition(driver, arena);
  const lane = checkoutLane(cart.x, cart.z, arena);
  return lane >= 0 ? lane : checkoutLane(driver.x, driver.z, arena);
}
export function moveDriver(p: DirectionalPosition, dx: number, dz: number, arena: Arena) {
  const startX = p.x, startZ = p.z;
  if (!dx && !dz) return { dx: 0, dz: 0, blocked: false };
  const cart = cartPosition(p, arena);
  const offsetX = cart.x - p.x, offsetZ = cart.z - p.z;
  const contact = (x: number, z: number) =>
    obstacleContact(x, z, RADIUS, arena) ?? obstacleContact(x + offsetX, z + offsetZ, CART_RADIUS, arena);

  let blocked = false;
  // Two contacts can occur in a single step, for example between a shelf and a wall.
  for (let i = 0; i < 3 && dx * dx + dz * dz > .00000001; i++) {
    let normal = contact(p.x + dx, p.z + dz);
    if (!normal) {
      p.x += dx;
      p.z += dz;
      break;
    }
    blocked = true;

    let low = 0, high = 1;
    for (let refinement = 0; refinement < 8; refinement++) {
      const mid = (low + high) / 2;
      const hit = contact(p.x + dx * mid, p.z + dz * mid);
      if (hit) {
        high = mid;
        normal = hit;
      } else low = mid;
    }

    // Preserve a small gap to keep rounded network coordinates out of the fixture.
    const step = Math.max(0, low - .004 / Math.hypot(dx, dz));
    p.x += dx * step;
    p.z += dz * step;
    dx *= 1 - low;
    dz *= 1 - low;
    const inward = dx * normal.x + dz * normal.z;
    if (inward >= 0) break;
    dx -= inward * normal.x;
    dz -= inward * normal.z;
  }
  return { dx: p.x - startX, dz: p.z - startZ, blocked };
}
