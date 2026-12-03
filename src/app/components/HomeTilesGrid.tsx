// The 4 Home tile places of the technician app as a small 2×2 wall: each place
// shows its tile (number and name) and, when it can be changed, a picker with
// the catalog plus Empty. Used on a role (Manage team → Roles) and on a person
// (Edit user → Home tiles), where a place changed for him only is marked.
import { HOME_TILES, PLACE_LABELS, tileById, tileLabel, type HomeTiles } from "../constants/homeTiles";

export const CATALOG_NOTE = "Custom tiles are added to this catalog by Vision360 and can then be picked here, no app update needed.";

export function PlaceholderBadge() {
  return <span className="rounded-md bg-[#F1F3F7] px-1.5 py-px text-[11px] text-[#6B7280]" style={{ fontWeight: 500 }}>Placeholder</span>;
}

export function HomeTilesGrid({ tiles, onChange, disabled, changed, roleTiles, onReset }: {
  tiles: HomeTiles;
  /** Leave out for a read-only wall. */
  onChange?: (place: number, tile: number | null) => void;
  disabled?: boolean;
  /** Places changed for this person (index 0..3). */
  changed?: boolean[];
  /** The role's tiles, for "Back to role default". */
  roleTiles?: HomeTiles;
  onReset?: (place: number) => void;
}) {
  return (
    <div className="grid max-w-[560px] grid-cols-2 gap-2">
      {tiles.map((id, i) => {
        const tile = tileById(id);
        const isChanged = !!changed?.[i];
        return (
          <div key={i} className={`flex flex-col gap-2 rounded-lg border p-3 ${isChanged ? "border-[#F59E0B] bg-[#FFFBEB]" : "border-[#E5E7EB] bg-white"}`}>
            <div className="text-[11px] text-[#6B7280]" style={{ fontWeight: 500 }}>Place {i + 1} · {PLACE_LABELS[i]}</div>
            <div className={`flex min-h-[44px] items-start gap-2 rounded-md px-2 py-1.5 ${!tile ? "border border-dashed border-[#D1D5DB]" : tile.placeholder ? "border border-dashed border-[#D1D5DB] bg-[#F9FAFB]" : "bg-[#EEF3FA]"}`}>
              {tile ? (
                <>
                  <span className={`shrink-0 text-[13px] ${tile.placeholder ? "text-[#9CA3AF]" : "text-[#3B5B8A]"}`} style={{ fontWeight: 700 }}>#{tile.id}</span>
                  <span className="flex min-w-0 flex-col items-start gap-1">
                    <span className={`text-[13px] leading-[18px] ${tile.placeholder ? "text-[#6B7280]" : "text-[#1A2332]"}`} style={{ fontWeight: 500 }}>{tile.name}</span>
                    {tile.placeholder && <PlaceholderBadge />}
                  </span>
                </>
              ) : (
                <span className="text-[13px] text-[#9CA3AF]">Empty place</span>
              )}
            </div>
            {onChange && (
              <div className="relative">
                <select
                  value={id ?? ""}
                  disabled={disabled}
                  onChange={(e) => onChange(i, e.target.value === "" ? null : Number(e.target.value))}
                  aria-label={`Tile in place ${i + 1}`}
                  className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-8 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5] disabled:cursor-not-allowed"
                >
                  <option value="">Empty</option>
                  {HOME_TILES.map((t) => {
                    const usedAt = tiles.findIndex((x, j) => j !== i && x === t.id);
                    return (
                      <option key={t.id} value={t.id} disabled={usedAt >= 0}>
                        #{t.id} {t.name}{t.placeholder ? " · Placeholder" : ""}{usedAt >= 0 ? ` · in place ${usedAt + 1}` : ""}
                      </option>
                    );
                  })}
                </select>
                <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]" style={{ fontSize: 16 }}>expand_more</span>
              </div>
            )}
            {isChanged && (
              <div className="flex flex-col gap-0.5 text-[12px]">
                <span className="text-[#B45309]" style={{ fontWeight: 500 }}>Changed for this person</span>
                {onReset && roleTiles && (
                  <button type="button" onClick={() => onReset(i)} className="self-start text-left text-[12px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>
                    Back to role default ({tileLabel(roleTiles[i])})
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
