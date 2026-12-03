// Home tiles in the technician app (Marek, Dec 2026): Home always has 4 places in
// a 2×2 grid — 1 top left, 2 top right, 3 bottom left, 4 bottom right — all the
// same size, "like four tiles on a wall: take one down, put another up". A role
// sets which tile is in each place (Manage team → Roles); a place can be empty,
// but a role or person has at least 1 tile (1 tile shows larger in the app, 2 side by side).
// One person can have a place changed for him only (Manage team → Edit user).
// Same catalog, numbers and names as the mobile prototype.

export interface HomeTile { id: number; name: string; placeholder?: boolean }

export const HOME_TILES: HomeTile[] = [
  { id: 1, name: "Revenue" },
  { id: 2, name: "Estimates / Conversions" },
  { id: 3, name: "Avg price per ticket" },
  { id: 4, name: "Closing %" },
  { id: 5, name: "Jobs completed" },
  { id: 6, name: "Callback ratio" },
  { id: 7, name: "Placeholder tile #7 (name TBD)", placeholder: true },
  { id: 8, name: "Placeholder tile #8 — department (name TBD)", placeholder: true },
  { id: 9, name: "Placeholder tile #9 — department / installer (name TBD)", placeholder: true },
  { id: 10, name: "Placeholder tile #10 — installer (name TBD)", placeholder: true },
  { id: 11, name: "Money earned · Pro", placeholder: true },
];

/** Under the 2×2 picker. A role or person has 1 to 4 tiles. */
export const TILE_COUNT_HINT = "1 to 4 tiles. With 1 tile it shows larger in the app; with 2 they sit side by side.";
export const tileCount = (t: HomeTiles) => t.filter((x) => x != null).length;

/** The 4 places: a tile number, or null for an empty place. */
export type HomeTiles = (number | null)[];

export const PLACE_LABELS = ["Top left", "Top right", "Bottom left", "Bottom right"];

export const tileById = (id: number | null | undefined) => (id == null ? undefined : HOME_TILES.find((t) => t.id === id));
export const tileLabel = (id: number | null | undefined) => {
  const t = tileById(id);
  return t ? `#${t.id} ${t.name}` : "Empty";
};

/** Default tiles per role (place 1..4), by the role's name. */
export function defaultTilesForRole(roleName: string): HomeTiles {
  const n = roleName.trim().toLowerCase();
  if (n.includes("sales")) return [1, 2, 3, 4];
  if (n.includes("installer")) return [5, 11, null, null];
  if (n.includes("helper")) return [5, null, null, null];
  if (n.includes("manager")) return [8, 9, null, null];
  if (n.includes("technician")) return [1, 2, 5, 6];
  return [1, 2, 3, 4];
}

/** Always 4 places; with no saved tiles, the fallback; unknown numbers become empty. */
export const normalizeTiles = (t: HomeTiles | undefined, fallback: HomeTiles): HomeTiles => {
  const src = Array.isArray(t) ? t : fallback;
  return [0, 1, 2, 3].map((i) => {
    const v = src[i];
    return v != null && tileById(v) ? v : null;
  });
};
