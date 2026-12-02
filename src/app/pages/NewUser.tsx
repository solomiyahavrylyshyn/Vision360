import { useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { allReportNames } from "../components/ReportAccessPanel";
import { teamStore } from "../stores/teamStore";
import { CustomFieldInputs, type CfValues } from "../components/CustomFields";
// Full RBAC editor (FR-2b) — shared with the Edit-user modal on Settings →
// Manage team so both forms present identical permissions + report access.
import {
  PermissionsEditor, Radio,
  type PermissionsState, type CustomPreset, type PresetId,
} from "../components/PermissionsEditor";
// Roles live in Manage team → Roles. Here the admin only picks one; if he changes its
// permissions, he saves them as a new role, and the role he started from stays as it was.
import { teamRolesStore, describeChanges } from "../stores/teamRolesStore";

// ─── Component ───────────────────────────────────────────────────────────────
export function NewUser() {
  const navigate = useNavigate();

  // Personal info
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("United States");
  const [laborCost, setLaborCost] = useState("0.00");

  // Permissions: the role, and its permissions as shown for review.
  const { roles } = useSyncExternalStore(teamRolesStore.subscribe, teamRolesStore.getSnapshot);
  const [roleId, setRoleId] = useState("employee");
  const role = roles.find((r) => r.id === roleId) ?? roles[0];
  const [perms, setPerms] = useState<PermissionsState>(() => teamRolesStore.getSnapshot().roles.find((r) => r.id === "employee")?.perms ?? roles[0].perms);
  const [newRoleName, setNewRoleName] = useState("");
  const changes = describeChanges(role.perms, perms);
  const pickRole = (id: string) => {
    const r = roles.find((x) => x.id === id);
    if (!r) return;
    setRoleId(id);
    setPerms(r.perms);
    setNewRoleName("");
  };
  const saveAsNewRole = () => {
    const name = newRoleName.trim();
    if (!name) { toast.error("Give the new role a name"); return; }
    if (teamRolesStore.nameTaken(name)) { toast.error(`There is already a role called ${name}`); return; }
    const created = teamRolesStore.create(name, perms, role.name);
    setRoleId(created.id);
    setNewRoleName("");
    toast.success(`${created.name} saved as a new role · ${role.name} is unchanged`);
  };
  // PermissionsEditor's preset props, unused here: the role list above replaces the presets.
  const [preset, setPreset] = useState<PresetId>("custom");
  // Per-report access (RPT-2) — revealed when the Reports permission is on.
  const [reportAccess, setReportAccess] = useState<Record<string, boolean>>(
    () => Object.fromEntries(allReportNames.map((n) => [n, true])),
  );
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);

  // Communications
  const [language, setLanguage] = useState<"english" | "spanish">("english");

  // Custom fields (Settings → General → Custom fields → Team).
  const [cfValues, setCfValues] = useState<CfValues>({});

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      toast.error("Full name and email are required");
      return;
    }
    // A person always has his role's rights, so changed permissions must become a role first.
    if (changes.length) {
      toast.error("Save the changed permissions as a new role first");
      document.getElementById("new-role-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    // The invited person shows up in Manage team right away, with their custom fields.
    const roleLabel = role.name;
    const rate = Number(laborCost) > 0 ? `$${Number(laborCost)}/hr` : "$0/hr";
    teamStore.add({
      name: fullName.trim(),
      username: email.trim().split("@")[0] || fullName.trim().toLowerCase().replace(/\s+/g, "."),
      phone: mobile.trim(),
      email: email.trim(),
      role: roleLabel,
      rate,
      status: "Invited",
      customFields: cfValues,
    });
    toast.success(`Invitation sent to ${email}`);
    navigate("/settings?section=team");
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <div className="max-w-[1100px] mx-auto">
        {/* Header */}
        <div className="bg-white border-b border-[#E5E7EB] px-8 py-6">
          <button
            type="button"
            onClick={() => navigate("/settings?section=team")}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#4A6FA5] hover:text-[#3d5a85] transition-colors mb-4"
            style={{ fontWeight: 500 }}
          >
            <span className="material-icons" style={{ fontSize: "18px" }}>arrow_back</span>
            <span>Back to Manage Team</span>
          </button>
          <h1 className="text-[26px] text-[#1A2332]" style={{ fontWeight: 700 }}>New User</h1>
        </div>

        <form onSubmit={handleSave} className="bg-white">
          <div className="px-8 py-8">
            <div className="space-y-10">

              {/* ── Personal Info ─────────────────────────────────── */}
              <section className="border border-[#E5E7EB] rounded-xl p-6">
                <h2 className="text-[18px] text-[#1A2332] mb-5" style={{ fontWeight: 700 }}>Personal info</h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Left column: contact */}
                  <div className="space-y-4">
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Full name *</Label>
                      <Input
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        placeholder="Full name"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Email address *</Label>
                      <Input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Mobile phone number (if applicable)</Label>
                      <Input
                        value={mobile}
                        onChange={e => setMobile(e.target.value)}
                        placeholder="(555) 123-4567"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                  </div>

                  {/* Right column: address */}
                  <div className="space-y-4">
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Street address</Label>
                      <Input
                        value={street}
                        onChange={e => setStreet(e.target.value)}
                        placeholder="123 Main St"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>City</Label>
                      <Input
                        value={city}
                        onChange={e => setCity(e.target.value)}
                        placeholder="City"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                    <div>
                      <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>State / Province</Label>
                      <Input
                        value={state}
                        onChange={e => setState(e.target.value)}
                        placeholder="State"
                        className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Postal code</Label>
                        <Input
                          value={postalCode}
                          onChange={e => setPostalCode(e.target.value)}
                          placeholder="12345"
                          className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                        />
                      </div>
                      <div>
                        <Label className="text-[13px] text-[#374151] mb-1.5 block" style={{ fontWeight: 500 }}>Country</Label>
                        <Input
                          value={country}
                          onChange={e => setCountry(e.target.value)}
                          className="border-[#E5E7EB] bg-white h-10 text-[14px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Labor cost */}
                <div className="mt-6 pt-5 border-t border-[#E5E7EB]">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Labor cost</h3>
                    <span
                      className="material-icons text-[#9CA3AF]"
                      style={{ fontSize: "16px" }}
                      title="Used for job costing calculations"
                    >
                      help_outline
                    </span>
                  </div>
                  <div className="max-w-[260px]">
                    <Label className="text-[11px] text-[#6B7280] mb-1 block">Employee cost</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#546478] text-[14px]">$</span>
                      <Input
                        type="text"
                        value={laborCost}
                        onChange={e => setLaborCost(e.target.value)}
                        className="border-[#E5E7EB] bg-white h-10 text-[14px] pl-7 pr-20"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] text-[12px]">per hour</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* ── Custom fields ─────────────────────────────────── */}
              <section className="border border-[#E5E7EB] rounded-xl p-6">
                <h2 className="text-[18px] text-[#1A2332] mb-5" style={{ fontWeight: 700 }}>Custom fields</h2>
                <CustomFieldInputs entity="team" idPrefix="new-user" values={cfValues} onChange={setCfValues} />
              </section>

              {/* ── Permissions ───────────────────────────────────── */}
              <section className="border border-[#E5E7EB] rounded-xl p-6">
                <h2 className="text-[18px] text-[#1A2332] mb-1" style={{ fontWeight: 700 }}>Role</h2>
                <p className="text-[12px] text-[#6B7280] mb-3">
                  He gets the role's rights. To change a role for everyone in it, go to Manage team → Roles.
                </p>
                <div className="flex flex-col gap-2 pb-5">
                  {roles.map((r) => (
                    <Radio key={r.id} checked={roleId === r.id} onClick={() => pickRole(r.id)} label={r.name} />
                  ))}
                </div>

                {changes.length > 0 && (
                  <div id="new-role-box" className="mb-5 rounded-lg border border-[#F5D08A] bg-[#FFFBEB] px-4 py-3">
                    <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>
                      You changed {changes.length === 1 ? "a permission" : `${changes.length} permissions`} of {role.name}
                    </div>
                    <p className="mt-0.5 text-[13px] text-[#374151]">
                      Save them as a new role to invite him with them. {role.name} itself doesn't change.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Input
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveAsNewRole(); } }}
                        placeholder="New role name, e.g. Senior Technician"
                        className="h-9 w-[280px] border-[#E5E7EB] bg-white text-[14px]"
                      />
                      <Button type="button" onClick={saveAsNewRole} className="h-9 bg-[#4A6FA5] px-4 text-white hover:bg-[#3d5a85]">Save as new role</Button>
                      <button type="button" onClick={() => setPerms(role.perms)} className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>
                        Undo changes
                      </button>
                    </div>
                  </div>
                )}

                <h3 className="text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 600 }}>{role.name}'s permissions</h3>
                <p className="text-[12px] text-[#6B7280] mb-1">Review what he will be able to do.</p>
                <PermissionsEditor
                  hidePresets
                  preset={preset}
                  setPreset={setPreset}
                  perms={perms}
                  setPerms={setPerms}
                  reportAccess={reportAccess}
                  setReportAccess={setReportAccess}
                  customPresets={customPresets}
                  setCustomPresets={setCustomPresets}
                />
              </section>

              {/* ── Communications ────────────────────────────────── */}
              <section className="border border-[#E5E7EB] rounded-xl p-6">
                <h2 className="text-[18px] text-[#1A2332] mb-5" style={{ fontWeight: 700 }}>Communications</h2>

                <div>
                  <h3 className="text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 600 }}>Invitation language</h3>
                  <p className="text-[12px] text-[#6B7280] mb-3">
                    The chosen language <span style={{ fontWeight: 600 }}>only applies to the invitation and cannot be changed once sent.</span>
                  </p>
                  <div className="flex flex-col gap-2">
                    <Radio
                      checked={language === "english"}
                      onClick={() => setLanguage("english")}
                      label="English"
                    />
                    <Radio
                      checked={language === "spanish"}
                      onClick={() => setLanguage("spanish")}
                      label="Spanish"
                      description="The mobile app is available in Spanish only to non-admin users who have their phone language set to Spanish"
                    />
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Footer */}
          <div className="sticky bottom-0 bg-[#F9FAFB] border-t border-[#E5E7EB] px-8 py-4 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/settings?section=team")}
              className="border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5] h-10 px-6"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[#4A6FA5] hover:bg-[#3d5a85] h-10 px-6 text-white"
            >
              Save User
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
