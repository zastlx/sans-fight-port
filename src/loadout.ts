// What the player carries into the fight, and the swaps the settings page allows.
import { settings } from "./settings";

const PIE = 11, SNOWMAN_PIECE = 16, INSTANT_NOODLES = 36, SEA_TEA = 41, LEGENDARY_HERO = 43, FACE_STEAK = 61;
export const CLOUDY_GLASSES = 44, TORN_NOTEBOOK = 45, BURNT_PAN = 47;
/** Weapon attack values, from scr_weaponeq. */
const STRENGTH = { [TORN_NOTEBOOK]: 2, [BURNT_PAN]: 10 };
const GLASSES_DEFENCE = 5; // from scr_armoreq

export function loadout() {
  const weapon = settings.notebook ? TORN_NOTEBOOK : BURNT_PAN;
  const item = [PIE, INSTANT_NOODLES, FACE_STEAK, SNOWMAN_PIECE, SNOWMAN_PIECE];
  if (settings.snowman) item.push(SNOWMAN_PIECE);
  if (settings.seaTea) item.push(SEA_TEA);
  while (item.length < 8) item.push(LEGENDARY_HERO);
  return { weapon, armor: CLOUDY_GLASSES, wstrength: STRENGTH[weapon], adef: GLASSES_DEFENCE, item };
}
