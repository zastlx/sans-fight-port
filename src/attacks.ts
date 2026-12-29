// Sans's attacks in the order the fight uses them, and where each one sits in the fight's own counters.
export interface Attack {
  name: string;
  /** The opening sequence and the last attack are run by Sans's body, not the turn system. */
  kind: "intro" | "turn" | "final";
  /** obj_sansb.hit_try: how many times Sans has been attacked. */
  hits: number;
  /** obj_sansb.part: which attack of the current phase comes next. */
  part: number;
  /** obj_sansb.nx: 1 once the second phase is under way. */
  nx: number;
}

const phase1 = ["Bone Gaps", "Blue Bones", "Bone Waves", "Platforms", "Platforms 2", "Stacked Platforms", "Bone Loops",
  "Stacked Platforms 2", "Bone Loops 2", "Bone Gaps (fast)", "Low Ceiling", "Bone Waves (fast)", "Stacked Platforms 3"];
const phase2 = ["Random Blasters", "Blackout 2", "Slams", "Slams 2", "Random Blasters 2", "Bone Walls", "Blackout 3", "Slams 3"];

export const ATTACKS: Attack[] = [
  { name: "Opening Attack", kind: "intro", hits: 0, part: 0, nx: 0 },
  ...phase1.map((name, part): Attack => ({ name, kind: "turn", hits: Math.min(part + 1, 12), part, nx: 0 })),
  { name: "Blackout", kind: "turn", hits: 14, part: 0, nx: 0 },
  ...phase2.map((name, part): Attack => ({ name, kind: "turn", hits: 15 + part, part, nx: 1 })),
  { name: "Final Attack", kind: "final", hits: 23, part: 0, nx: 1 },
];

/** Once each phase runs out of new attacks, Sans picks one of these at random (obj_sansb.b_choose and c_choose). */
export const PHASE1_REPEATS = [9, 10, 11, 12];
export const PHASE2_REPEATS: Record<number, number> = { 1: 7, 2: 6, 3: 4 };
export const attackName = (phase: 1 | 2, part: number): string => (phase === 1 ? phase1 : phase2)[part];
