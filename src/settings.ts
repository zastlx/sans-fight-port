// Choices from the settings page, remembered by the browser.
export const ICON_CHOICES = ["auto", "xbox", "ps4", "ps5", "switch"] as const;
export const MAX_HIT_LIMIT = 20;
export const settings = {
  /** Torn Notebook in place of the Burnt Pan. */
  notebook: false,
  /** Sea Tea in place of a Legendary Hero. */
  seaTea: false,
  /** A third Snowman Piece in place of a Legendary Hero. */
  snowman: false,
  // The hit limit of each mode, asked for when the mode is chosen: whether there is one, and the hits allowed.
  normalLimited: false, normalHits: 4,
  practiceLimited: true, practiceHits: 4,
  singleLimited: false, singleHits: 4,
  /** In Normal, the hit limit restarts only the current turn, with everything as it was when the turn began. */
  normalRetriesTurn: false,
  /** Practice gives full HP and no KR for every attack and retry. If not, a retry gives back what you had. */
  practiceHeals: true,
  /** Megalovania starts with the opening attack instead of after it. */
  earlyMusic: false,
  /** On a Switch controller, B confirms and A skips, by position like the others, instead of A confirming. */
  switchBConfirms: false,
  /** Draw at the screen's own rate, showing movement between the game's 30 ticks a second. */
  smooth: false,
  /** Which controller's button icons to show; auto follows the controller in use. */
  icons: "auto" as (typeof ICON_CHOICES)[number],
};
type Settings = typeof settings;
export type Mode = "normal" | "practice" | "single";
const MODES: Mode[] = ["normal", "practice", "single"];

/** How many hits a mode allows before it restarts, or null for any number. */
export const hitLimitOf = (mode: Mode): number | null => settings[`${mode}Limited`] ? settings[`${mode}Hits`] : null;

const KEY = "sans-fight-settings";
/** Browsers can block storage, for example in private windows; the settings then last until the page closes. */
export function loadSettings(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    // Before each mode had its own limit there was one, for Practice or for all of them.
    if (saved.hitLimit !== undefined && saved.practiceHits === undefined) for (const m of MODES) {
      saved[`${m}Hits`] = saved.hitLimit;
      saved[`${m}Limited`] = m === "practice" || saved.hitLimitEverywhere === true;
    }
    for (const k in settings) if (typeof saved[k] === typeof settings[k as keyof Settings]) (settings as any)[k] = saved[k];
  } catch { /* keep the defaults */ }
  for (const m of MODES) {
    const n = settings[`${m}Hits`];
    if (!Number.isInteger(n) || n < 0 || n > MAX_HIT_LIMIT) settings[`${m}Hits`] = 4;
  }
  if (!ICON_CHOICES.includes(settings.icons)) settings.icons = "auto";
}
export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* not saved */ }
}
