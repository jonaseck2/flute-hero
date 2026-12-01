/** Skill-map ids. Task 2 defines the nodes; the store only needs the key type. */
export type SkillId = string;

/** Mastery of a node: share of hits over the last RECENT_N occurrences, with a floor on both counts. */
export const RECENT_N = 20;
export const MASTERY_RATE = 0.85;
export const MASTERY_MIN_N = 8;
export const MASTERY_MIN_DAYS = 2;
/** Distinct ISO dates kept per node. */
export const DAYS_KEPT = 5;
/** P1 (placement of the first station): 3 stars at 100 % on this many songs on this many dates. */
export const P1_SONGS = 2;
export const P1_DATES = 2;
