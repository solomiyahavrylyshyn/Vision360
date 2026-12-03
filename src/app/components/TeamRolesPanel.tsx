// Manage team → Roles (M1-19): every role, and the one place a role is changed.
// A person always follows his role; if he needs other rights, the company makes
// a new role. So changing a role here changes it for everyone in it, and Save
// says how many people that is. Invite user only picks a role, or saves its
// changed permissions as a new one, which then shows up here.
//   • the list: name, built-in or custom, how many people have it;
//   • a role: all its permissions, Mobile app included. Admin and Employee are
//     view only; Technician's levels can be changed; a custom role can also be
//     renamed and deleted (once nobody has it);
//   • Create role: start from any role, change the permissions, name it, save.
// Your own role is read-only. Mobile app → Home tiles in the app: the role's 4
// tiles (Marek, Dec 2026); a person can have a place changed in Edit user.
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PermissionsEditor, type PermissionsState, type PresetId, type CustomPreset } from "./PermissionsEditor";
import {
  teamRolesStore, CURRENT_USER, fmtActivityAt, describeChanges, isViewOnlyRole,
  type TeamRole,
} from "../stores/teamRolesStore";
import { teamStore } from "../stores/teamStore";
import { homeTilesStore } from "../stores/homeTilesStore";
import { normalizeTiles, tileCount } from "../constants/homeTiles";

/** A role that uses the app has 1 to 4 Home tiles. */
const noTiles = (p: PermissionsState) => !!p.mobileApp?.enabled && tileCount(normalizeTiles(p.mobileApp.homeTiles, [])) === 0;

type View = { kind: "list" } | { kind: "role"; id: string } | { kind: "create" };

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function TeamRolesPanel() {
  const { roles } = useSyncExternalStore(teamRolesStore.subscribe, teamRolesStore.getSnapshot);
  const team = useSyncExternalStore(teamStore.subscribe, teamStore.getSnapshot);
  const [view, setView] = useState<View>({ kind: "list" });
  const countOf = (name: string) => team.filter((m) => m.role.toLowerCase() === name.toLowerCase()).length;

  if (view.kind === "create") return <CreateRole roles={roles} onDone={(id) => setView(id ? { kind: "role", id } : { kind: "list" })} />;
  if (view.kind === "role") {
    const role = roles.find((r) => r.id === view.id);
    if (role) return <RoleEditor key={role.id} role={role} count={countOf(role.name)} onBack={() => setView({ kind: "list" })} />;
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 px-3 py-3">
        <div className="text-[13px] text-[#6B7280]">A person always has his role's rights. For different rights, create a new role.</div>
        <button type="button" onClick={() => setView({ kind: "create" })}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 500 }}>
          <span className="material-icons" style={{ fontSize: 18 }}>add</span>Create role
        </button>
      </div>
      <table className="w-full">
        <thead>
          <tr className="border-y border-[#E5E7EB] bg-[#F5F7FA]">
            {["Role", "Type", "People", ""].map((h, i) => (
              <th key={i} className="px-3 text-left text-[14px] text-[#1A2332]" style={{ fontWeight: 500, height: 40 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {roles.map((r) => {
            const count = countOf(r.name);
            const mine = r.name === CURRENT_USER.role;
            const viewOnly = mine || isViewOnlyRole(r);
            return (
              <tr key={r.id} className="border-b border-[#E5E7EB] last:border-b-0">
                <td className="px-3 text-[14px] text-[#1A2332]" style={{ height: 44, fontWeight: 500 }}>
                  {r.name}
                  {mine && <span className="ml-2 rounded-md bg-[#EEF3FA] px-1.5 py-px text-[11px] text-[#3B5B8A]" style={{ fontWeight: 500 }}>Your role</span>}
                </td>
                <td className="px-3 text-[14px] text-[#6B7280]">{r.builtIn ? "Built-in" : "Custom"}</td>
                <td className="px-3 text-[14px] text-[#6B7280]">{people(count)}</td>
                <td className="px-3 text-right">
                  <button type="button" onClick={() => setView({ kind: "role", id: r.id })} className="h-8 rounded-lg border border-[#E5E7EB] px-3 text-[13px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>
                    {viewOnly ? "View" : "Edit"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// The editor's local copies of the PermissionsEditor props it doesn't use here.
function useEditorExtras() {
  const [preset, setPreset] = useState<PresetId>("custom");
  const [reportAccess, setReportAccess] = useState<Record<string, boolean>>({});
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);
  return { preset, setPreset, reportAccess, setReportAccess, customPresets, setCustomPresets };
}

function RoleEditor({ role, count, onBack }: { role: TeamRole; count: number; onBack: () => void }) {
  const { activity } = useSyncExternalStore(teamRolesStore.subscribe, teamRolesStore.getSnapshot);
  const [perms, setPerms] = useState<PermissionsState>(role.perms);
  const [name, setName] = useState(role.name);
  const [confirm, setConfirm] = useState<"save" | "delete" | null>(null);
  const extras = useEditorExtras();
  const mine = role.name === CURRENT_USER.role;
  const viewOnly = mine || isViewOnlyRole(role);
  const custom = !role.builtIn;
  const changes = describeChanges(role.perms, perms);
  const renamed = custom && name.trim() !== role.name;
  const log = activity.filter((a) => a.roleId === role.id).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const doSave = () => {
    if (renamed) teamRolesStore.rename(role.id, name);
    if (changes.length) teamRolesStore.save(role.id, perms);
    toast.success(`${name.trim()} saved${changes.length && count ? ` · ${people(count)} have the new rights` : ""}`);
    setConfirm(null);
    onBack();
  };
  const save = () => {
    if (renamed) {
      if (!name.trim()) { toast.error("Give the role a name"); return; }
      if (teamRolesStore.nameTaken(name, role.id)) { toast.error(`There is already a role called ${name.trim()}`); return; }
    }
    if (!changes.length && !renamed) { toast("Nothing changed"); onBack(); return; }
    if (noTiles(perms)) { toast.error("Pick at least 1 Home tile"); return; }
    // Changing the rights of people who have the role is a deliberate step: say how many.
    if (changes.length && count > 0) setConfirm("save");
    else doSave();
  };
  const doDelete = () => {
    if (teamRolesStore.remove(role.id)) toast.success(`${role.name} deleted`);
    setConfirm(null);
    onBack();
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={onBack} aria-label="Back to roles" className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F5F7FA]">
            <span className="material-icons text-[#1A2332]" style={{ fontSize: 18 }}>arrow_back</span>
          </button>
          {custom && !viewOnly ? (
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Role name"
              className="h-9 w-[260px] rounded-lg border border-[#E5E7EB] px-3 text-[16px] text-[#1A2332] outline-none focus:border-[#4A6FA5]" style={{ fontWeight: 600 }} />
          ) : (
            <div className="text-[18px] text-[#1A2332]" style={{ fontWeight: 600 }}>{role.name}</div>
          )}
          <span className="rounded-md bg-[#F1F3F7] px-1.5 py-px text-[11px] text-[#546478]" style={{ fontWeight: 500 }}>{role.builtIn ? "Built-in" : "Custom"}</span>
          <span className="text-[13px] text-[#6B7280]">· {people(count)}</span>
        </div>
        {!viewOnly && (
          <div className="flex gap-2">
            {custom && (
              <button type="button" onClick={() => setConfirm("delete")} className="h-9 rounded-lg border border-[#E5E7EB] px-4 text-[14px] text-[#DC2626] hover:bg-[#FEF2F2]" style={{ fontWeight: 500 }}>Delete</button>
            )}
            <button type="button" onClick={onBack} className="h-9 rounded-lg border border-[#E5E7EB] px-4 text-[14px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>Cancel</button>
            <button type="button" onClick={save} className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 500 }}>Save</button>
          </div>
        )}
      </div>

      {viewOnly && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-[13px] text-[#374151]">
          <span className="material-icons text-[#6B7280]" style={{ fontSize: 18 }}>lock</span>
          {mine
            ? "You can't change your own role — ask the Owner or another admin."
            : `${role.name} is a built-in role and can only be viewed. For different rights, create a new role from it.`}
        </div>
      )}

      <fieldset disabled={viewOnly} className={viewOnly ? "pointer-events-none opacity-70" : ""}>
        <PermissionsEditor hidePresets showHomeTiles homeTilesNote={<ChangedForPeople roleName={role.name} />} perms={perms} setPerms={setPerms} {...extras} />
      </fieldset>

      <div className="mt-6 border-t border-[#E5E7EB] pt-5">
        <h4 className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Activity</h4>
        {log.length === 0 ? (
          <div className="mt-2 text-[13px] text-[#6B7280]">No changes to this role yet.</div>
        ) : (
          <ul className="mt-2 divide-y divide-[#F1F3F7]">
            {log.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-[13px]">
                <span className="text-[#1A2332]"><span style={{ fontWeight: 600 }}>{a.actor}</span> {a.text}</span>
                <span className="text-[12px] text-[#6B7280]">{fmtActivityAt(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {confirm === "save" && (
        <Confirm
          title={`Save ${name.trim()}?`}
          body={`This changes the rights of ${people(count)} in ${role.name}. Save?`}
          detail={changes}
          action="Save" onCancel={() => setConfirm(null)} onConfirm={doSave}
        />
      )}
      {confirm === "delete" && (count > 0 ? (
        <Confirm
          title={`${role.name} can't be deleted yet`}
          body={`${people(count)} ${count === 1 ? "has" : "have"} this role. Give ${count === 1 ? "them" : "each of them"} another role in Users first.`}
          action="OK" onConfirm={() => setConfirm(null)}
        />
      ) : (
        <Confirm
          title={`Delete ${role.name}?`}
          body="Nobody has this role. It is removed from the list of roles."
          action="Delete" danger onCancel={() => setConfirm(null)} onConfirm={doDelete}
        />
      ))}
    </div>
  );
}

function CreateRole({ roles, onDone }: { roles: TeamRole[]; onDone: (id?: string) => void }) {
  const [fromId, setFromId] = useState(roles.find((r) => r.id === "employee")?.id ?? roles[0].id);
  const from = roles.find((r) => r.id === fromId) ?? roles[0];
  const [perms, setPerms] = useState<PermissionsState>(from.perms);
  const [name, setName] = useState("");
  const extras = useEditorExtras();

  const pick = (id: string) => {
    const r = roles.find((x) => x.id === id);
    if (!r) return;
    setFromId(id);
    setPerms(r.perms);
  };
  const create = () => {
    if (!name.trim()) { toast.error("Give the role a name"); return; }
    if (teamRolesStore.nameTaken(name)) { toast.error(`There is already a role called ${name.trim()}`); return; }
    if (noTiles(perms)) { toast.error("Pick at least 1 Home tile"); return; }
    const role = teamRolesStore.create(name, perms, from.name);
    toast.success(`${role.name} created`);
    onDone(role.id);
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onDone()} aria-label="Back to roles" className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F5F7FA]">
            <span className="material-icons text-[#1A2332]" style={{ fontSize: 18 }}>arrow_back</span>
          </button>
          <div className="text-[18px] text-[#1A2332]" style={{ fontWeight: 600 }}>Create role</div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => onDone()} className="h-9 rounded-lg border border-[#E5E7EB] px-4 text-[14px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>Cancel</button>
          <button type="button" onClick={create} className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 500 }}>Save role</button>
        </div>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-[13px] text-[#374151]" style={{ fontWeight: 500 }}>
          Start from
          <select value={fromId} onChange={(e) => pick(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5]">
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}{r.builtIn ? " (built-in)" : ""}</option>)}
          </select>
          <span className="mt-1 block text-[12px] text-[#6B7280]" style={{ fontWeight: 400 }}>Copies its permissions. {from.name} itself doesn't change.</span>
        </label>
        <label className="block text-[13px] text-[#374151]" style={{ fontWeight: 500 }}>
          Role name *
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Senior Technician"
            className="mt-1.5 h-10 w-full rounded-lg border border-[#E5E7EB] px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5]" />
        </label>
      </div>

      <PermissionsEditor hidePresets showHomeTiles perms={perms} setPerms={setPerms} {...extras} />
    </div>
  );
}

/** Under the role's tiles: who in it has a place changed for him only. Those places stay as set for him. */
function ChangedForPeople({ roleName }: { roleName: string }) {
  const team = useSyncExternalStore(teamStore.subscribe, teamStore.getSnapshot);
  const overrides = useSyncExternalStore(homeTilesStore.subscribe, homeTilesStore.getSnapshot);
  const list = team
    .filter((m) => m.role.toLowerCase() === roleName.toLowerCase())
    .map((m) => ({ name: m.name, places: Object.keys(overrides[m.email.toLowerCase()] ?? {}).sort() }))
    .filter((x) => x.places.length);
  if (!list.length) return null;
  return (
    <div className="mt-2 text-[12px] text-[#B45309]">
      Changed for {list.map((x) => `${x.name} (place ${x.places.join(", ")})`).join(", ")}. Those places stay as set for {list.length === 1 ? "him" : "them"}; change them in Users → Edit.
    </div>
  );
}

function Confirm({ title, body, detail, action, danger, onCancel, onConfirm }: {
  title: string; body: string; detail?: string[]; action: string; danger?: boolean; onCancel?: () => void; onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onCancel ?? onConfirm}>
      <div className="absolute inset-0 bg-black/30" />
      <div className="relative w-[440px] max-w-full rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[18px] text-[#1A2332]" style={{ fontWeight: 600 }}>{title}</h3>
        <p className="mt-2 text-[14px] text-[#374151]">{body}</p>
        {detail && detail.length > 0 && (
          <ul className="mt-3 list-disc space-y-0.5 pl-5 text-[13px] text-[#6B7280]">
            {detail.slice(0, 6).map((d) => <li key={d}>{d[0].toUpperCase() + d.slice(1)}</li>)}
            {detail.length > 6 && <li>and {detail.length - 6} more</li>}
          </ul>
        )}
        <div className="mt-5 flex justify-end gap-2">
          {onCancel && <button type="button" onClick={onCancel} className="h-9 rounded-lg border border-[#E5E7EB] px-4 text-[14px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>Cancel</button>}
          <button type="button" onClick={onConfirm} className={`h-9 rounded-lg px-4 text-[14px] text-white ${danger ? "bg-[#DC2626] hover:bg-[#B91C1C]" : "bg-[#4A6FA5] hover:bg-[#3d5a85]"}`} style={{ fontWeight: 500 }}>{action}</button>
        </div>
      </div>
    </div>
  );
}
