// Home tiles changed for one person (Manage team → Edit user → Home tiles).
// A person gets his role's 4 tiles; the admin can swap the tile in any place
// for him only. Only the changed places are kept here, by the person's email —
// every other place keeps following the role, also when the role changes later.
// Cached locally and synced through the settings collection, like teamStore.
import { createSettingsSync } from "./settingsSync";
import type { HomeTiles } from "../constants/homeTiles";

/** Changed places for one person: place number ("1".."4") → tile number, or null for empty. */
export type TileOverrides = Record<string, number | null>;
type State = Record<string, TileOverrides>;

// Demo (Marek's example): Mike Ross, a sales-minded installer, gets #2 Estimates /
// Conversions in place 3, which is empty for Field Installer — a change can also fill a place.
const SEED: State = { "mike@omega-home.com": { "3": 2 } };

const KEY = "vision360.homeTileOverrides.v1";
const read = (): State => {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === "object" && !Array.isArray(p)) return p;
  } catch { /* ignore */ }
  return SEED;
};
let state: State = read();
const listeners = new Set<() => void>();
const sync = createSettingsSync<State>("homeTileOverrides");
const commit = (next: State) => {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  sync.persist(state);
  listeners.forEach((l) => l());
};

export const homeTilesStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    sync.hydrate(state, (v) => {
      if (v && typeof v === "object" && !Array.isArray(v)) { state = v; try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } listeners.forEach((x) => x()); }
    });
    return () => listeners.delete(l);
  },
  getSnapshot: () => state,
  of: (email: string): TileOverrides => state[email.trim().toLowerCase()] ?? {},
  /** Save one person's changed places (empty = he follows his role). `oldEmail` moves them when the email changed. */
  set(email: string, overrides: TileOverrides, oldEmail?: string) {
    const next = { ...state };
    if (oldEmail) delete next[oldEmail.trim().toLowerCase()];
    if (Object.keys(overrides).length) next[email.trim().toLowerCase()] = overrides;
    else delete next[email.trim().toLowerCase()];
    commit(next);
  },
};

/** The person's 4 tiles: the role's, with his changed places on top. */
export const effectiveTiles = (roleTiles: HomeTiles, overrides: TileOverrides): HomeTiles =>
  roleTiles.map((t, i) => (String(i + 1) in overrides ? overrides[String(i + 1)] : t));
