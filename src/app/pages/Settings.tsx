import { FileUploadDropzone } from "../components/FileUploadDropzone";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { ColumnSettingsIcon } from "../components/ui/column-settings-icon";
import { KebabMenu, KebabItem } from "../components/ui/kebab-menu";
import { PaginationFooter } from "../components/ui/pagination-footer";
import { CreateActionButton } from "../components/ui/create-action-button";
import { companyStore } from "../stores/companyStore";
import { setupStore } from "../stores/setupStore";
import { termsStore } from "../stores/termsStore";
import { countiesStore } from "../stores/countiesStore";
import { relationshipsStore } from "../stores/relationshipsStore";
import { customFieldsStore, isFieldOn, type CfEntity, type CfField, type CfFieldType } from "../stores/customFieldsStore";
import { teamStore } from "../stores/teamStore";
import { CustomFieldInputs, formatCustomValue, type CfValues } from "../components/CustomFields";
import { allReportNames } from "../components/ReportAccessPanel";
import {
  PermissionsEditor,
  employeePreset, adminPreset, presetForRole, loadCustomPresets, saveCustomPresets, ensureItemsPerm,
  type PermissionsState, type CustomPreset, type PresetId,
} from "../components/PermissionsEditor";
import { jobTypesStore } from "../stores/jobTypesStore";
import { marketingSourcesStore } from "../stores/marketingSourcesStore";
import { tagsStore } from "../stores/tagsStore";
import { applyBrandTheme, BRAND_PRESETS, DEFAULT_BRAND_THEME, getSidebarColor, getStoredBrandLogo, getStoredBrandTheme, resetBrandLogo, resetBrandTheme, setBrandLogo } from "../utils/brandTheme";
import type { BrandTheme } from "../utils/brandTheme";
import { businessHoursStore, type BusinessHourRow } from "../stores/businessHoursStore";
import { regionalSettingsStore, type RegionalSettings } from "../stores/regionalSettingsStore";
import { estimateSettingsStore } from "../stores/estimateSettingsStore";
import { estimatesStore } from "../stores/estimatesStore";
import { documentTemplateStore, PAPER_SIZES, type DocumentKind, type PaperSize } from "../stores/documentTemplateStore";
import { EstimateOptionsSheet, EstimateSingleSheet, EstimateTermsPage, InvoiceSheet, sheetPixels, useDocCompany, SAMPLE_ESTIMATE_OPTIONS, SAMPLE_ESTIMATE_SINGLE, SAMPLE_INVOICE, SAMPLE_TERMS_SECTIONS, SAMPLE_BOTH_PRICES } from "../components/DocumentSheets";
import { trialStore, isTrialActive, getTrialDaysRemaining } from "../stores/trialStore";
import { categoriesStore } from "../stores/categoriesStore";
import { expenseCategoriesStore, isPreCodedCategory } from "../stores/expenseCategoriesStore";
import { notificationGroups } from "../constants/notificationEvents";
import { notificationDefaultsStore } from "../stores/notificationDefaultsStore";
import { jobSignSettingsStore, MOMENT_LABEL, type SignMoment } from "../stores/jobSignaturesStore";
import { teamRolesStore } from "../stores/teamRolesStore";
import { homeTilesStore, effectiveTiles, type TileOverrides } from "../stores/homeTilesStore";
import { HomeTilesGrid, CATALOG_NOTE } from "../components/HomeTilesGrid";
import { normalizeTiles, defaultTilesForRole, tileCount, TILE_COUNT_HINT } from "../constants/homeTiles";
import { fieldSettingsStore, FIELD_LIMITS } from "../stores/fieldStore";
import { TeamRolesPanel } from "../components/TeamRolesPanel";
import { TeamDevicesPage } from "../components/MemberDevicesPanel";
import { ReportCardBuilder } from "../components/ReportCardBuilder";
import { readOnlinePayments, writeOnlinePayments, type StripeStatus } from "../utils/onlinePayments";

type SettingsSection =
  | "home"
  | "companyInfo"
  | "companyProfile"
  | "team"
  | "billing"
  | "general"
  | "jobs"
  | "estimates"
  | "invoices"
  | "items"
  | "finance"
  | "integrations"
  | "customFields"
  | "profile"
  | "business"
  | "security"
  | "taxes"
  | "localization"
  | "relationships"
  | "reportCards"
  | "counties";

const sectionAliases: Partial<Record<SettingsSection, SettingsSection>> = {
  profile: "companyProfile",
  business: "companyInfo",
  security: "team",
  taxes: "general",
  home: "companyInfo",
  // Counties live on the Localization page (Figma 2952:150467); deep links
  // from CreateClient use ?section=counties.
  counties: "localization",
};

const navGroups: Array<{
  title: string;
  icon: string;
  items: Array<{ id: SettingsSection; label: string; description?: string }>;
}> = [
  {
    title: "Business management",
    icon: "business",
    items: [
      { id: "companyInfo", label: "Company info", description: "Company name, address, contact details" },
      { id: "companyProfile", label: "Company profile", description: "About, branding, taxes, regional" },
      { id: "team", label: "Manage team", description: "Users, roles, employee access" },
      { id: "billing", label: "Billing & plan", description: "Core plan, users, subscription payments" },
    ],
  },
  {
    title: "System preferences",
    icon: "settings",
    items: [
      { id: "general", label: "General", description: "Industry, custom fields, legal texts" },
      { id: "localization", label: "Localization", description: "Language, date / time format, time zone, week start" },
      { id: "jobs", label: "Jobs", description: "Job types, schedule, signatures, notes" },
      { id: "estimates", label: "Estimates", description: "Templates, deposits, terms" },
      { id: "invoices", label: "Invoices", description: "Templates, signatures, receipt notes" },
      { id: "items", label: "Items", description: "Catalog and item settings" },
      { id: "reportCards", label: "Report Cards", description: "Forms technicians fill on a job: fields, who fills it" },
      { id: "relationships", label: "Relationships", description: "Relationship types for additional client contacts" },
    ],
  },
  {
    title: "Finance center",
    icon: "account_balance",
    items: [
      { id: "finance", label: "Payments", description: "Payment gateway, payout bank, methods" },
    ],
  },
  {
    title: "Integrations",
    icon: "extension",
    items: [
      { id: "integrations", label: "Connected apps", description: "QuickBooks, Zapier, Mailchimp, GoHighLevel" },
    ],
  },
];

const taxRates = [
  { name: "Lviv Sales Tax", rate: "23%", jurisdiction: "Lviv Oblast" },
  { name: "Lviv Airport Fee", rate: "0.5%", jurisdiction: "Lviv Airport" },
  { name: "Florida State Tax", rate: "6%", jurisdiction: "Florida" },
];

const taxProfiles = [
  { name: "Lviv Airport Tax Profile", rates: "Lviv Sales Tax, Lviv Airport Fee", total: "23.5%", default: true },
  { name: "Florida Standard", rates: "Florida State Tax", total: "6%", default: false },
];

type AppRole = string;
type PermissionAction = "view" | "create" | "edit" | "delete";
type PermissionRole = { id: string; label: AppRole; locked?: boolean };
type RbacPermission = { area: string; module: string; access: Record<string, PermissionAction[]> };

const defaultPermissionRoles: PermissionRole[] = [
  { id: "admin", label: "Admin", locked: true },
  { id: "employee", label: "Employee", locked: true },
  { id: "dispatcher", label: "Dispatcher" },
];

const permissionActionDefinitions: Record<PermissionAction, { label: string; icon: string; description: string }> = {
  view: { label: "View", icon: "visibility", description: "Open the module and see records." },
  create: { label: "Create", icon: "add_circle_outline", description: "Create new records in the module." },
  edit: { label: "Edit", icon: "edit", description: "Update existing module records." },
  delete: { label: "Delete", icon: "delete_outline", description: "Archive or delete module records." },
};

const permissionActionOptions = Object.keys(permissionActionDefinitions) as PermissionAction[];
const fullAccess: PermissionAction[] = ["view", "create", "edit", "delete"];
const readAccess: PermissionAction[] = ["view"];
const writeAccess: PermissionAction[] = ["view", "create", "edit"];

const createAccess = (admin: PermissionAction[], employee: PermissionAction[], dispatcher: PermissionAction[] = []): Record<string, PermissionAction[]> => ({
  Admin: admin,
  Employee: employee,
  Dispatcher: dispatcher,
});

const defaultRbacPermissions: RbacPermission[] = [
  { area: "Business", module: "Company info", access: createAccess(fullAccess, [], readAccess) },
  { area: "Business", module: "Manage team", access: createAccess(fullAccess, [], readAccess) },
  { area: "Business", module: "Billing & plan", access: createAccess(fullAccess, [], []) },
  { area: "Operations", module: "Clients", access: createAccess(fullAccess, writeAccess, writeAccess) },
  { area: "Operations", module: "Jobs", access: createAccess(fullAccess, writeAccess, writeAccess) },
  { area: "Operations", module: "Schedule", access: createAccess(fullAccess, writeAccess, writeAccess) },
  { area: "Sales", module: "Estimates", access: createAccess(fullAccess, writeAccess, readAccess) },
  { area: "Sales", module: "Invoices", access: createAccess(fullAccess, writeAccess, readAccess) },
  { area: "Sales", module: "Payments", access: createAccess(fullAccess, writeAccess, []) },
  { area: "Finance", module: "Expenses", access: createAccess(fullAccess, ["view", "create", "edit"], readAccess) },
  { area: "Finance", module: "Finance settings", access: createAccess(fullAccess, [], []) },
  { area: "System", module: "Settings", access: createAccess(fullAccess, [], []) },
  { area: "System", module: "Reports", access: createAccess(fullAccess, [], readAccess) },
  { area: "System", module: "Integrations", access: createAccess(fullAccess, [], []) },
];

// Report-access catalog (RPT-2) now lives in components/ReportAccessPanel so the
// Settings role config and the Invite-user form share one source of truth.

const generalIndustryOptions = [
  "Home services",
  "HVAC",
  "Plumbing",
  "Electrical",
  "Landscaping",
  "Cleaning",
  "General contracting",
  "Other",
];

const COMPANY_ABOUT_STORAGE_KEY = "vision360.companyAbout";
const SOCIAL_LINKS_STORAGE_KEY = "vision360.socialLinks";
const DEFAULT_COMPANY_ABOUT = "Omega Home Services is a full-service home maintenance company based in Tampa, FL. We specialize in HVAC, plumbing, and general repairs.";
const DEFAULT_SOCIAL_LINKS = {
  facebook: "",
  instagram: "https://instagram.com/omega-home",
  linkedin: "",
  website: "https://omega-home.com",
};

const readStoredText = (key: string, fallback: string) => {
  if (typeof localStorage === "undefined") return fallback;
  return localStorage.getItem(key) ?? fallback;
};

const readStoredSocialLinks = () => {
  if (typeof localStorage === "undefined") return DEFAULT_SOCIAL_LINKS;
  try {
    return { ...DEFAULT_SOCIAL_LINKS, ...JSON.parse(localStorage.getItem(SOCIAL_LINKS_STORAGE_KEY) || "{}") };
  } catch {
    return DEFAULT_SOCIAL_LINKS;
  }
};

const customFieldEntities: CfEntity[] = ["clients", "jobs", "estimates", "invoices", "items", "team"];
const customFieldEntityLabels: Record<CfEntity, string> = {
  clients: "Clients",
  jobs: "Jobs",
  estimates: "Estimates",
  invoices: "Invoices",
  items: "Items",
  team: "Team",
};

function normalizeSection(section: SettingsSection): SettingsSection {
  return sectionAliases[section] ?? section;
}

function SectionHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-[26px] leading-8 text-[#1A2332]" style={{ fontWeight: 750 }}>{title}</h1>
        {description && <p className="mt-1.5 max-w-[740px] text-[14px] leading-5 text-[#546478]">{description}</p>}
      </div>
      {action && <div className="shrink-0 pt-1">{action}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="mb-1.5 block text-[13px] text-[#374151]" style={{ fontWeight: 500 }}>{label}</Label>
      {children}
    </div>
  );
}

// One custom-field slot in Settings → General → Custom fields (spec "Vision360
// Custom Fields"): label (empty = off), type and dropdown options.
function CustomFieldConfigCard({ entity, idx, field }: { entity: CfEntity; idx: number; field: CfField }) {
  const [optionDraft, setOptionDraft] = useState("");
  const off = field.label.trim() === "";
  const addOption = () => {
    const v = optionDraft.trim();
    if (!v) return;
    if (field.options.includes(v)) { toast.error("That option is already in the list"); return; }
    customFieldsStore.addOption(entity, idx, v);
    setOptionDraft("");
  };
  return (
    <div className={`rounded-lg border border-[#E5E7EB] p-4 ${off ? "bg-[#F9FAFB]" : "bg-white"}`}>
      <div className="grid grid-cols-[1fr_237px] items-end gap-4">
        <Field label={`Field ${idx + 1}`}>
          <Input
            value={field.label}
            onChange={e => customFieldsStore.updateField(entity, idx, { label: e.target.value })}
            placeholder="Field label, e.g. Job category"
            maxLength={40}
            className="h-9 border-[#E5E7EB] text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          />
        </Field>
        <Field label="Type">
          <select
            value={field.type}
            onChange={e => customFieldsStore.updateField(entity, idx, { type: e.target.value as CfFieldType })}
            className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          >
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="date">Date</option>
            <option value="checkbox">Checkbox</option>
            <option value="dropdown">Dropdown</option>
          </select>
        </Field>
      </div>

      {field.type === "dropdown" && (
        <div className="mt-3">
          <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Options</div>
          {field.options.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-2">
              {field.options.map(o => (
                <span key={o} className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] py-1 pl-3 pr-1.5 text-[13px] text-[#1A2332]">
                  {o}
                  <button type="button" onClick={() => customFieldsStore.removeOption(entity, idx, o)} className="flex h-5 w-5 items-center justify-center rounded-full text-[#9AA3AF] hover:bg-[#FEE2E2] hover:text-[#DC2626]" aria-label={`Remove ${o}`}>×</button>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-[12px] text-[#8899AA]">No options yet. The dropdown stays empty until you add some.</p>
          )}
          <div className="mt-2 flex max-w-[420px] gap-2">
            <Input
              value={optionDraft}
              onChange={e => setOptionDraft(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addOption(); } }}
              placeholder="Add an option, e.g. Metal roof"
              className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            />
            <Button type="button" disabled={!optionDraft.trim()} onClick={addOption} className="h-9 bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85] disabled:opacity-50">Add</Button>
          </div>
        </div>
      )}

    </div>
  );
}

function SectionCard({ id, title, description, children, headerAction, className = "" }: { id?: string; title: string; description?: string; children: React.ReactNode; headerAction?: React.ReactNode; className?: string }) {
  return (
    <Card id={id} className={`scroll-mt-4 border border-[#E5E7EB] bg-white p-4 shadow-none ${className}`}>
      <div className="mb-0 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 700 }}>{title}</h2>
          {description && <p className="mt-0.5 text-[13px] leading-5 text-[#6B7280]">{description}</p>}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>
      {children}
    </Card>
  );
}

function DocSection({ label, defaultValue }: { label: string; defaultValue: string }) {
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState("");
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-2">
      <label className="block text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>{label}</label>
      <textarea defaultValue={defaultValue} className="min-h-[80px] w-full rounded-lg border border-[#D8DEE8] px-3 py-2 text-[13px] text-[#374151] leading-relaxed outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20 resize-y" />

      {/* Attachment row */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-1.5 text-[12px] text-[#546478] hover:text-[#1A2332] transition-colors"
        >
          <span className="material-icons" style={{ fontSize: "15px" }}>upload_file</span>
          {fileName ? "Replace file" : "Upload file"}
        </button>
        <div className="w-px h-3.5 bg-[#E5E7EB]" />
        <button
          type="button"
          onClick={() => { setShowLink(v => !v); if (showLink) setLink(""); }}
          className="flex items-center gap-1.5 text-[12px] text-[#546478] hover:text-[#1A2332] transition-colors"
        >
          <span className="material-icons" style={{ fontSize: "15px" }}>link</span>
          {showLink ? "Remove link" : "Add link"}
        </button>
        <input ref={fileRef} type="file" className="hidden" accept=".pdf,.doc,.docx"
          onChange={e => { const f = e.target.files?.[0]; if (f) setFileName(f.name); }} />
      </div>

      {/* Uploaded file chip */}
      {fileName && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2">
          <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "16px" }}>description</span>
          <span className="flex-1 text-[13px] text-[#374151] truncate">{fileName}</span>
          <button type="button" onClick={() => setFileName("")} className="text-[#9CA3AF] hover:text-[#374151] transition-colors">
            <span className="material-icons" style={{ fontSize: "14px" }}>close</span>
          </button>
        </div>
      )}

      {/* Link input */}
      {showLink && (
        <div className="flex items-center gap-2 rounded-lg border border-[#D8DEE8] px-3 py-2 focus-within:border-[#4A6FA5] focus-within:ring-2 focus-within:ring-[#4A6FA5]/20 transition-all">
          <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "16px" }}>link</span>
          <input
            value={link}
            onChange={e => setLink(e.target.value)}
            placeholder="https://yourdomain.com/terms"
            className="flex-1 text-[13px] text-[#374151] outline-none bg-transparent placeholder:text-[#9CA3AF]"
          />
          {link && (
            <button type="button" onClick={() => setLink("")} className="text-[#9CA3AF] hover:text-[#374151] transition-colors">
              <span className="material-icons" style={{ fontSize: "14px" }}>close</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type TaxRateRow = { id: string; name: string; rate: string; description: string };
type TaxProfileRow = { id: string; name: string; description: string; rateIds: string[] };

function TaxSettingsCard() {
  const [taxIdName, setTaxIdName] = useState("GST");
  const [taxIdNumber, setTaxIdNumber] = useState("123456789");
  const [rates, setRates] = useState<TaxRateRow[]>([
    { id: "r1", name: "Florida State Tax", rate: "6.0", description: "Sales Tax" },
    { id: "r3", name: "Tampa Tax",         rate: "0.5", description: "Sales Tax" },
  ]);
  const [profiles, setProfiles] = useState<TaxProfileRow[]>([
    { id: "g1", name: "Hillsborough County", description: "Combined Florida + Tampa", rateIds: ["r1", "r3"] },
  ]);
  const [defaultId, setDefaultId] = useState<string>("r1");
  const [editingProfile, setEditingProfile] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string[]>([]);

  const sumProfileRate = (rateIds: string[]) =>
    rateIds.reduce((acc, rid) => acc + (parseFloat(rates.find(r => r.id === rid)?.rate || "0") || 0), 0);

  const addRate = () => {
    const id = `r${Date.now()}`;
    setRates(prev => [...prev, { id, name: "", rate: "", description: "" }]);
  };
  const addProfile = () => {
    const id = `g${Date.now()}`;
    setProfiles(prev => [...prev, { id, name: "", description: "", rateIds: [] }]);
  };
  const removeRate = (id: string) => {
    setRates(prev => prev.filter(r => r.id !== id));
    setProfiles(prev => prev.map(profile => ({ ...profile, rateIds: profile.rateIds.filter(x => x !== id) })));
    if (defaultId === id) setDefaultId(rates.find(r => r.id !== id)?.id ?? profiles[0]?.id ?? "");
  };
  const removeProfile = (id: string) => {
    setProfiles(prev => prev.filter(profile => profile.id !== id));
    if (defaultId === id) setDefaultId(rates[0]?.id ?? "");
  };
  const updateRate = (id: string, patch: Partial<TaxRateRow>) =>
    setRates(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));

  // Validation: rate must be 0-100, and rate names must be unique across rows.
  const rateErrors: Record<string, string | null> = {};
  const lowerNames = rates.map(r => r.name.trim().toLowerCase()).filter(Boolean);
  rates.forEach(r => {
    const raw = r.rate.trim();
    if (!raw) { rateErrors[r.id] = null; return; }
    const n = Number(raw);
    if (!Number.isFinite(n)) rateErrors[r.id] = "Enter a number";
    else if (n < 0) rateErrors[r.id] = "Cannot be negative";
    else if (n > 100) rateErrors[r.id] = "Cannot exceed 100%";
    else rateErrors[r.id] = null;
  });
  const nameErrors: Record<string, string | null> = {};
  rates.forEach(r => {
    const key = r.name.trim().toLowerCase();
    if (!key) { nameErrors[r.id] = null; return; }
    if (lowerNames.filter(n => n === key).length > 1) nameErrors[r.id] = "Duplicate name";
    else nameErrors[r.id] = null;
  });
  const updateProfile = (id: string, patch: Partial<TaxProfileRow>) =>
    setProfiles(prev => prev.map(profile => profile.id === id ? { ...profile, ...patch } : profile));

  const openEditModal = (profile: TaxProfileRow) => {
    setEditingProfile(profile.id);
    setEditDraft([...profile.rateIds]);
  };
  const saveEditModal = () => {
    if (editingProfile) updateProfile(editingProfile, { rateIds: editDraft });
    setEditingProfile(null);
  };

  const inputCls = "h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

  return (
    <Card className="border border-[#E1E6EF] bg-white shadow-[0_8px_22px_rgba(26,35,50,0.035)]" style={{ padding: 16 }}>
      <div className="flex flex-col gap-4">

        {/* Title */}
        <div className="flex items-center gap-1">
          <span className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Tax settings</span>
        </div>

        {/* Tax ID inputs */}
        <div className="flex flex-col gap-2">
          <div className="flex gap-4">
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Tax ID name (ex: GST)</label>
              <input value={taxIdName} onChange={e => setTaxIdName(e.target.value)} className={inputCls} />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Tax ID number</label>
              <input value={taxIdNumber} onChange={e => setTaxIdNumber(e.target.value)} className={inputCls} />
            </div>
          </div>
          <span className="text-[12px] text-[#6B7280]" style={{ fontWeight: 500 }}>Tax ID name and number will appear on invoices</span>
        </div>

        {/* Divider */}
        <div className="h-px bg-[#E5E7EB]" />

        {/* Default + ? */}
        <div className="flex items-center gap-2">
          <span className="text-[14px] text-[#1A2332]">Default</span>
          <span className="relative group inline-flex">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#9CA3AF] text-[10px] text-[#9CA3AF] cursor-help">?</span>
            <span className="invisible group-hover:visible absolute left-1/2 -translate-x-1/2 top-6 z-20 w-[260px] rounded-lg bg-[#1A2332] text-white text-[12px] leading-snug px-3 py-2 shadow-lg">
              Select the radio button next to a tax rate or tax profile to make it the default applied to new invoices and jobs.
              <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#1A2332] rotate-45" />
            </span>
          </span>
        </div>

        {/* Tax rates sub-section */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Tax rates</span>
            <button
              type="button"
              onClick={addRate}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#4A6FA5] text-white text-[14px] hover:bg-[#3d5a85]"
              style={{ fontWeight: 500 }}
            >
              <span className="material-icons" style={{ fontSize: "16px" }}>add_circle_outline</span>
              Create Tax Rate
            </button>
          </div>
          {rates.map(rate => (
            <TaxRow
              key={rate.id}
              kind="rate"
              checked={defaultId === rate.id}
              onCheck={() => setDefaultId(rate.id)}
              onRemove={() => removeRate(rate.id)}
              nameLabel="Tax name"
              rateLabel="Tax rate (%)"
              name={rate.name}
              rateValue={rate.rate}
              description={rate.description}
              rateError={rateErrors[rate.id] ?? null}
              nameError={nameErrors[rate.id] ?? null}
              onNameChange={v => updateRate(rate.id, { name: v })}
              onRateChange={v => updateRate(rate.id, { rate: v })}
              onDescriptionChange={v => updateRate(rate.id, { description: v })}
            />
          ))}
        </div>

        {/* Divider */}
        <div className="h-px bg-[#E5E7EB]" />

        {/* Tax profiles sub-section */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Tax profiles</span>
            <button
              type="button"
              onClick={addProfile}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#4A6FA5] text-white text-[14px] hover:bg-[#3d5a85]"
              style={{ fontWeight: 500 }}
            >
              <span className="material-icons" style={{ fontSize: "16px" }}>add_circle_outline</span>
              Create Tax Profile
            </button>
          </div>
          {profiles.map(profile => {
            const computed = sumProfileRate(profile.rateIds).toFixed(1);
            const rateItems = profile.rateIds.map(rid => rates.find(r => r.id === rid)).filter(Boolean) as TaxRateRow[];
            return (
              <div key={profile.id} className="flex flex-col gap-0">
                <TaxRow
                  kind="profile"
                  checked={defaultId === profile.id}
                  onCheck={() => setDefaultId(profile.id)}
                  onRemove={() => removeProfile(profile.id)}
                  nameLabel="Tax profile name"
                  rateLabel="Tax profile rate (%)"
                  name={profile.name}
                  rateValue={computed}
                  rateLocked
                  description={profile.description}
                  onNameChange={v => updateProfile(profile.id, { name: v })}
                  onDescriptionChange={v => updateProfile(profile.id, { description: v })}
                />
                <div className="flex items-center gap-2 pl-8 min-h-[36px]">
                  <span className="text-[14px] text-[#6B7280]">Tax rates:</span>
                  {rateItems.length === 0
                    ? <span className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-[13px] text-[#64748B]">No tax rates selected yet. Add rates to calculate this profile.</span>
                    : rateItems.map((r, i) => (
                        <span key={r.id} className="flex items-center gap-2">
                          {i > 0 && <span className="w-px self-stretch bg-[#E5E7EB]" />}
                          <span className="text-[14px] text-[#1A2332]">{r.name} ({r.rate}%)</span>
                        </span>
                      ))
                  }
                  <button
                    type="button"
                    onClick={() => openEditModal(profile)}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors"
                    title="Edit tax profile rates"
                  >
                    <span className="material-icons" style={{ fontSize: "16px" }}>edit</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit tax profile rates modal */}
      {editingProfile && (() => {
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setEditingProfile(null)}>
            <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-2xl w-[380px] p-6" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-5">
                <span className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Edit tax profile rates</span>
                <button onClick={() => setEditingProfile(null)} className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[#F5F7FA] text-[#6B7280]">
                  <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-5">
                {rates.map(rate => {
                  const checked = editDraft.includes(rate.id);
                  return (
                    <label
                      key={rate.id}
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${checked ? "border-[#4A6FA5] bg-[#F0F5FF]" : "border-[#E5E7EB] hover:border-[#C8D5E8]"}`}
                      onClick={() => setEditDraft(checked ? editDraft.filter(id => id !== rate.id) : [...editDraft, rate.id])}
                    >
                      <div className={`mt-0.5 h-4 w-4 shrink-0 rounded border flex items-center justify-center transition-colors ${checked ? "border-[#4A6FA5] bg-[#4A6FA5]" : "border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"}`}>
                        {checked && <span className="material-icons text-white" style={{ fontSize: "11px" }}>check</span>}
                      </div>
                      <div>
                        <div className="text-[14px] text-[#1A2332]">{rate.name || "(unnamed)"}</div>
                        <div className="text-[14px] text-[#6B7280]">{rate.rate}%</div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button variant="outline" className="h-9 border-[#E5E7EB] px-4 text-[14px] text-[#1A2332]" onClick={() => setEditingProfile(null)}>Cancel</Button>
                <Button className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4 text-[14px]" onClick={saveEditModal}>Save</Button>
              </div>
            </div>
          </div>
        );
      })()}
    </Card>
  );
}

function TaxRow({
  kind, checked, onCheck, onRemove,
  nameLabel, rateLabel, name, rateValue, description, rateLocked,
  rateError, nameError,
  onNameChange, onRateChange, onDescriptionChange,
}: {
  kind: "rate" | "profile";
  checked: boolean;
  onCheck: () => void;
  onRemove: () => void;
  nameLabel: string;
  rateLabel: string;
  name: string;
  rateValue: string;
  description: string;
  rateLocked?: boolean;
  rateError?: string | null;
  nameError?: string | null;
  onNameChange: (v: string) => void;
  onRateChange?: (v: string) => void;
  onDescriptionChange: (v: string) => void;
}) {
  const inputCls = "h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";
  return (
    <div className="flex items-start gap-4 rounded-lg border border-[#E5E7EB] p-4">
      {/* Square radio */}
      <button
        type="button"
        onClick={onCheck}
        aria-pressed={checked}
        className={`mt-[22px] h-4 w-4 shrink-0 rounded border flex items-center justify-center transition-colors ${checked ? "border-[#4A6FA5] bg-white" : "border-[#E5E7EB] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"}`}
      >
        {checked && <span className="h-2 w-2 rounded-[2px] bg-[#4A6FA5]" />}
      </button>

      {/* Fields */}
      <div className="flex flex-1 items-end gap-4">
        <div className="flex flex-col gap-1" style={{ width: 246 }}>
          <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{nameLabel}</span>
          <input
            value={name}
            onChange={e => onNameChange(e.target.value)}
            className={`${inputCls} ${nameError ? "border-[#DC2626] focus:border-[#DC2626]" : ""}`}
          />
          {nameError && <span className="text-[12px] text-[#DC2626] mt-0.5">{nameError}</span>}
        </div>
        <div className="flex flex-col gap-1" style={{ width: 118 }}>
          <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{rateLabel}</span>
          <input
            value={rateValue}
            readOnly={rateLocked}
            onChange={e => onRateChange?.(e.target.value)}
            inputMode="decimal"
            min={0}
            max={100}
            className={`${inputCls} ${rateLocked ? "bg-[#F9FAFB]" : ""} ${rateError ? "border-[#DC2626] focus:border-[#DC2626]" : ""}`}
          />
          {rateError && <span className="text-[12px] text-[#DC2626] mt-0.5">{rateError}</span>}
        </div>
        <div className="flex flex-col gap-1 flex-1">
          <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Internal tax description</span>
          <input value={description} onChange={e => onDescriptionChange(e.target.value)} className={inputCls} />
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="h-9 w-9 flex items-center justify-center rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors"
          style={{ opacity: checked ? 0.5 : 1 }}
          title="Remove"
        >
          <span className="material-icons" style={{ fontSize: "16px" }}>delete_outline</span>
        </button>
      </div>
    </div>
  );
}

// Regional settings dropdowns: Country / Language / Timezone / Date format / Time format / First day
function RegionalSettingsCard() {
  const regionalSettings = useSyncExternalStore(regionalSettingsStore.subscribe, regionalSettingsStore.getSnapshot);
  const selectCls =
    "h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-8 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)] appearance-none cursor-pointer";
  const labelCls = "block text-[14px] text-[#1A2332] mb-1" as const;

  function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
    return (
      <div className="flex flex-col gap-1">
        <span className={labelCls} style={{ fontWeight: 500 }}>{label}</span>
        <div className="relative">
          <select className={selectCls} value={value} onChange={e => onChange(e.target.value)}>{children}</select>
          <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]" style={{ fontSize: "16px" }}>expand_more</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
      <div className="flex flex-col gap-1">
        <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Regional settings</span>
        <span className="text-[12px] leading-4 text-[#6B7280]">Country, language, time zone, date / time format, and week start. These apply across the app — calendar, documents, and any timestamp the user sees.</span>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex gap-4">
          <div className="flex-1">
            <SelectField label="Country" value={regionalSettings.country} onChange={value => regionalSettingsStore.setSettings({ country: value })}>
              <option>United States</option>
              <option>Canada</option>
              <option>Mexico</option>
              <option>Ukraine</option>
              <option>Cyprus</option>
            </SelectField>
          </div>
          <div className="flex-1">
            <SelectField label="Language" value={regionalSettings.language} onChange={value => regionalSettingsStore.setSettings({ language: value })}>
              <option>English</option>
              <option>Spanish</option>
              <option>Portuguese</option>
              <option>French</option>
              <option>German</option>
              <option>Danish</option>
              <option>Dutch</option>
              <option>Polish</option>
            </SelectField>
          </div>
        </div>

        <div className="flex gap-4">
          <div className="flex-1">
            <SelectField label="Time zone" value={regionalSettings.timeZone} onChange={value => regionalSettingsStore.setSettings({ timeZone: value })}>
              <option value="America/New_York">EST - America/New_York</option>
              <option value="America/Chicago">CST - America/Chicago</option>
              <option value="America/Denver">MST - America/Denver</option>
              <option value="America/Los_Angeles">PST - America/Los_Angeles</option>
              <option value="Europe/Kyiv">EET - Europe/Kyiv</option>
            </SelectField>
          </div>
          <div className="flex-1">
            <SelectField label="Date format" value={regionalSettings.dateFormat} onChange={value => regionalSettingsStore.setSettings({ dateFormat: value as RegionalSettings["dateFormat"] })}>
              <option value="MM-DD-YYYY">MM-DD-YYYY</option>
              <option value="DD-MM-YYYY">DD-MM-YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="MMM D, YYYY">MMM D, YYYY</option>
            </SelectField>
          </div>
        </div>

        <div className="flex gap-4">
          <div className="flex-1">
            <SelectField label="Time format" value={regionalSettings.timeFormat} onChange={value => regionalSettingsStore.setSettings({ timeFormat: value as RegionalSettings["timeFormat"] })}>
              <option value="12h">12h</option>
              <option value="24h">24h</option>
            </SelectField>
          </div>
          <div className="flex-1">
            <SelectField label="First day of week" value={regionalSettings.firstDayOfWeek} onChange={value => regionalSettingsStore.setSettings({ firstDayOfWeek: value as RegionalSettings["firstDayOfWeek"] })}>
              <option>Sunday</option>
              <option>Monday</option>
            </SelectField>
          </div>
        </div>
      </div>
    </div>
  );
}

// Business hours — day rows with checkbox + time inputs
function BusinessHoursCard({ footer }: { footer?: React.ReactNode }) {
  const rows = useSyncExternalStore(businessHoursStore.subscribe, businessHoursStore.getSnapshot);
  const updateRow = (i: number, patch: Partial<BusinessHourRow>) =>
    businessHoursStore.setRows(rows.map((r, idx) => idx === i ? { ...r, ...patch } : r));

  const inputCls = "h-9 w-[90px] rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Business hours</span>
        <p className="text-[14px] leading-5 text-[#6B7280]">
          Business hours set your default availability for{" "}
          <a className="text-[#4A6FA5] hover:underline" href="#online-booking">online booking</a>, team members, and{" "}
          <a className="text-[#4A6FA5] hover:underline" href="#request">request forms</a>.
        </p>
      </div>

      {/* Day rows */}
      {rows.map((r, i) => (
        <div key={r.day} className="flex items-center gap-4 rounded-lg border border-[#E5E7EB] p-4">
          {/* Day name */}
          <span className="shrink-0 text-[14px] text-[#1A2332]" style={{ width: 80, fontWeight: 600 }}>{r.day}</span>
          {/* Divider */}
          <div className="shrink-0 w-px h-6 bg-[#E5E7EB]" />
          {/* Checkbox + label */}
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => updateRow(i, { open: !r.open })}
              className="shrink-0 h-4 w-4 rounded flex items-center justify-center transition-colors"
              style={{
                background: r.open ? "#4A6FA5" : "#FFFFFF",
                border: `1px solid ${r.open ? "#4A6FA5" : "#E5E7EB"}`,
                boxShadow: r.open ? "none" : "0px 1px 2px rgba(0,0,0,0.05)",
                borderRadius: 4,
              }}
              aria-pressed={r.open}
            >
              {r.open && (
                <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                  <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </button>
            <span className="text-[14px] text-[#1A2332]">Open</span>
          </div>
          {/* Time inputs */}
          <div className="flex items-center gap-3" style={{ opacity: r.open ? 1 : 0.5 }}>
            <input
              value={r.from}
              onChange={e => updateRow(i, { from: e.target.value })}
              disabled={!r.open}
              className={inputCls}
            />
            <span className="text-[14px] text-[#1A2332]">-</span>
            <input
              value={r.to}
              onChange={e => updateRow(i, { to: e.target.value })}
              disabled={!r.open}
              className={inputCls}
            />
          </div>
        </div>
      ))}

      {/* Footer */}
      {footer && (
        <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-end gap-3">
          {footer}
        </div>
      )}
    </div>
  );
}

function BillingAndPlanSection() {
  const BASE_PRICE = 49;
  const PER_USER = 15;
  const userCount = 3;
  const monthly = BASE_PRICE + PER_USER * userCount;

  // Trial vs active subscription (Figma 2483:8431 — the empty/trial state):
  // Trial badge, "Set up subscription" CTA, no card on file, no payments yet.
  const trial = useSyncExternalStore(trialStore.subscribe, trialStore.getSnapshot);
  const trialActive = isTrialActive(trial);
  const trialDaysLeft = getTrialDaysRemaining(trial);
  const [hasCard, setHasCard] = useState(!trialActive);

  const [card, setCard] = useState({
    brand: "Visa",
    last4: "4242",
    expiry: "12/2026",
    holder: "Peter Novak",
    billingEmail: "billing@omega-home.com",
    billingZip: "33606",
    country: "United States",
  });
  const [editCardOpen, setEditCardOpen] = useState(false);
  const [draftCard, setDraftCard] = useState(card);

  const history = [
    { id: "INV-2026-05", label: "May 2026",      amount: 94, status: "Paid", date: "May 1, 2026"  },
    { id: "INV-2026-04", label: "April 2026",    amount: 94, status: "Paid", date: "Apr 1, 2026"  },
    { id: "INV-2026-03", label: "March 2026",    amount: 94, status: "Paid", date: "Mar 1, 2026"  },
    { id: "INV-2026-02", label: "February 2026", amount: 94, status: "Paid", date: "Feb 1, 2026"  },
    { id: "INV-2026-01", label: "January 2026",  amount: 94, status: "Paid", date: "Jan 1, 2026"  },
  ];

  return (
    <div className="flex w-full flex-col">
      {/* Page header */}
      <div className="flex h-[60px] items-start justify-between">
        <h2 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>Billing &amp; plan</h2>
      </div>

      <div className="flex flex-col gap-4">

      {/* 2-column layout */}
      <div className="grid grid-cols-2 gap-4">
        {/* Left column */}
        <div className="flex flex-col gap-4">
          {/* Plan card */}
          <div className="flex h-[389px] flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="flex h-[112px] items-start justify-between gap-6">
              <div className="flex flex-col gap-1 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Vision360 Core</span>
                  {trialActive ? (
                    <span className="inline-flex items-center rounded-lg px-2 py-0.5 text-[12px] leading-4 text-[#B45309]" style={{ fontWeight: 500, background: "#FEF3C7" }}>Trial</span>
                  ) : (
                    <span className="inline-flex items-center rounded-lg px-2 py-0.5 text-[12px] leading-4 text-[#16A34A]" style={{ fontWeight: 500, background: "rgba(22,163,74,0.15)" }}>Active</span>
                  )}
                </div>
                <span className="text-[14px] leading-5 text-[#6B7280]">Core module — schedule, clients, jobs, estimates, invoices, payments, expenses, items.</span>
                <span className="text-[14px] leading-5 text-[#6B7280]">MVP ships with one plan only. Plan switching opens up when Pro and Enterprise launch.</span>
              </div>
              <div className="flex flex-col items-start gap-0.5 shrink-0">
                <span className="text-[28px] leading-[120%] text-[#1A2332]" style={{ fontWeight: 600 }}>${monthly}</span>
                <span className="text-[12px] leading-4 text-[#6B7280]">per month</span>
              </div>
            </div>
            {/* What's included inner card */}
            <div className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] p-4">
              <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>What's included</span>
              <div className="flex items-center justify-between">
                <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>Base subscription</span>
                <span className="text-[12px] leading-4 text-[#1A2332]" style={{ fontWeight: 600 }}>${BASE_PRICE}.00</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>{userCount} users × ${PER_USER} / user</span>
                <span className="text-[12px] leading-4 text-[#1A2332]" style={{ fontWeight: 600 }}>${PER_USER * userCount}.00</span>
              </div>
              <div className="h-px bg-[#E5E7EB]" />
              <div className="flex items-center justify-between">
                <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Total monthly</span>
                <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 600 }}>${monthly}.00</span>
              </div>
              <p className="text-[12px] leading-4 text-[#6B7280]">Adding or removing users in Manage Team prorates this total on the next billing cycle.</p>
            </div>
            {trialActive ? (
              <>
                <p className="text-[12px] leading-4 text-[#6B7280]">
                  Your free trial ends in {trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"}. Set up billing now to keep Vision360 after the trial — you won't be charged until it ends.
                </p>
                <button
                  type="button"
                  onClick={() => { trialStore.activateSubscription(); setHasCard(true); toast.success("Subscription set up — it starts when your trial ends"); }}
                  className="flex h-9 min-h-9 w-full items-center justify-center rounded-lg bg-[#4A6FA5] px-4 text-[14px] leading-5 text-white transition-colors hover:bg-[#3d5a85]"
                  style={{ fontWeight: 600 }}
                >
                  Set up subscription
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => toast.info("Subscription changes are handled by your account manager")}
                className="flex h-9 min-h-9 w-full items-center justify-center rounded-lg border border-[#E5E7EB] bg-white px-4 text-[14px] leading-5 text-[#1A2332] transition-colors hover:bg-[#F5F7FA]"
                style={{ fontWeight: 500 }}
              >
                Cancel subscription
              </button>
            )}
          </div>

          {/* Payment method card */}
          <div className="flex min-h-[246px] flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="flex flex-col gap-1">
              <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Subscription payment method</span>
              <span className="text-[14px] leading-5 text-[#6B7280]">Stripe-hosted card fields used for monthly Vision360 subscription charges.</span>
            </div>
            {hasCard ? (
              <div className="flex items-center gap-4 rounded-lg border border-[#E5E7EB] p-4">
                <div className="flex items-center justify-center rounded-lg shrink-0" style={{ width: 80, height: 48, background: "#1C2B3A" }}>
                  <span className="text-white text-[13px]" style={{ fontWeight: 800, letterSpacing: "0.08em" }}>VISA</span>
                </div>
                <div className="flex flex-col gap-1 flex-1">
                  <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>•••• •••• •••• {card.last4}</span>
                  <span className="text-[14px] leading-5 text-[#6B7280]">{card.holder} · Expires {card.expiry}</span>
                  <span className="text-[12px] leading-4 text-[#6B7280]">{card.billingEmail} · ZIP {card.billingZip}</span>
                </div>
                <button
                  type="button"
                  onClick={() => { setDraftCard(card); setEditCardOpen(true); }}
                  className="w-9 h-9 flex items-center justify-center rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors shrink-0"
                >
                  <span className="material-icons" style={{ fontSize: "16px" }}>edit</span>
                </button>
              </div>
            ) : (
              /* Trial empty state (Figma 2483:8431): no card on file yet */
              <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[#E5E7EB] px-6 py-8 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7FA]">
                  <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "20px" }}>credit_card</span>
                </span>
                <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>No payment method on file</span>
                <span className="max-w-[280px] text-[12px] leading-4 text-[#6B7280]">Add a card so we can start your subscription when the free trial ends.</span>
                <button
                  type="button"
                  onClick={() => { setDraftCard(card); setEditCardOpen(true); setHasCard(true); }}
                  className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#4A6FA5] px-3 text-[13px] text-white transition-colors hover:bg-[#3d5a85]"
                  style={{ fontWeight: 600 }}
                >
                  <span className="material-icons" style={{ fontSize: "15px" }}>add</span> Add card
                </button>
              </div>
            )}
            <p className="text-[12px] leading-4 text-[#6B7280]">Card number, expiration, CVC, billing ZIP, country, and billing email map to Stripe. Vision360 stores only Stripe IDs and safe card metadata.</p>
          </div>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-4">
          {/* Account manager card */}
          <div className="flex h-[228px] flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Your account manager</span>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-[#4A6FA5] text-white flex items-center justify-center text-[14px] shrink-0" style={{ fontWeight: 600 }}>SH</div>
              <div className="flex flex-col gap-1">
                <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Solomiia Havrylyshyn</span>
                <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>solomiia@vision360.com</span>
              </div>
            </div>
            <p className="text-[14px] leading-5 text-[#6B7280]">Direct email support for MVP customers — Solomiia answers personally. A full support center launches with Pro.</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => toast.info("Schedule-a-call coming soon")}
                className="h-9 flex-1 rounded-lg border border-[#E5E7EB] bg-white text-[14px] text-[#1A2332] hover:bg-[#F5F7FA] transition-colors"
                style={{ fontWeight: 500 }}
              >
                Schedule a call
              </button>
              <button
                type="button"
                onClick={() => { window.location.href = "mailto:solomiia@vision360.com?subject=Vision360%20support"; }}
                className="h-9 flex-1 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors"
                style={{ fontWeight: 500 }}
              >
                Email Solomiia
              </button>
            </div>
          </div>

          {/* Payment history card */}
          <div className="flex h-[369px] flex-col gap-4 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="flex flex-col gap-1">
              <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Payment history</span>
              <span className="text-[14px] leading-5 text-[#6B7280]">Last invoices for your subscription.</span>
            </div>
            {trialActive ? (
              /* Trial empty state (Figma 2483:8431): no payments yet */
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] px-6 py-10 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F7FA]">
                  <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "20px" }}>receipt_long</span>
                </span>
                <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>No payments yet</span>
                <span className="max-w-[300px] text-[12px] leading-4 text-[#6B7280]">Your first invoice will appear here once the trial converts to a paid subscription.</span>
              </div>
            ) : (
            <div className="relative min-h-0 flex-1">
              <div className="flex h-full flex-col gap-2 overflow-y-auto rounded-lg border border-[#E5E7EB] p-3 pr-2 isolate [scrollbar-gutter:stable]">
                {history.map(row => (
                  <div key={row.id} className="flex h-[76px] shrink-0 items-center gap-4 rounded-lg border border-[#E5E7EB] p-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>{row.label}</span>
                        <span className="inline-flex items-center rounded-lg px-2 py-0.5 text-[12px] leading-4 text-[#16A34A]" style={{ fontWeight: 500, background: "rgba(22,163,74,0.15)" }}>{row.status}</span>
                      </div>
                      <span className="text-[14px] leading-5 text-[#6B7280]">{row.date} · {row.id}</span>
                    </div>
                    <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 600 }}>${row.amount}.00</span>
                    <button
                      type="button"
                      onClick={() => toast.success(`Receipt ${row.id} downloaded`)}
                      className="w-9 h-9 flex items-center justify-center rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors shrink-0"
                      title="Download receipt"
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path d="M8 2V8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M4.7 6.7L8 10L11.3 6.7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M2 11.5V14H14V11.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
              {/* Gradient fade overlay */}
              <div
                className="absolute bottom-0 left-0 right-0 pointer-events-none rounded-b-lg"
                style={{ height: 93, background: "linear-gradient(180deg, rgba(255,255,255,0) 0%, #FFFFFF 100%)" }}
              />
            </div>
            )}
          </div>
        </div>
      </div>

      {/* Advanced plans coming soon — full width */}
      <div className="flex h-[264px] flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-col gap-1">
          <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Advanced plans coming soon</span>
          <span className="text-[14px] leading-5 text-[#6B7280]">Vision360 Pro and Enterprise are on the roadmap. They add route optimization, dispatching, advanced reporting, multi-location and white-label.</span>
        </div>
        <div className="grid h-[96px] grid-cols-2 gap-4">
          {/* Enterprise card */}
          <div className="flex h-[96px] items-start gap-4 rounded-lg border border-[#E5E7EB] p-4">
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[14px] leading-5 text-[#4A6FA5]" style={{ fontWeight: 500 }}>Vision360 Enterprise</span>
              <p className="text-[14px] leading-5 text-[#1A2332]">Multi-location, custom permissions, white-label, dedicated success manager.</p>
            </div>
            <span className="inline-flex items-center shrink-0 rounded-lg px-2 py-0.5 text-[12px] leading-4 text-[#BD800E]" style={{ fontWeight: 500, background: "rgba(189,128,14,0.15)" }}>Coming soon</span>
          </div>
          {/* Pro card */}
          <div className="flex h-[96px] items-start gap-4 rounded-lg border border-[#E5E7EB] p-4">
            <div className="flex flex-col gap-1 flex-1">
              <span className="text-[14px] leading-5 text-[#4A6FA5]" style={{ fontWeight: 500 }}>Vision360 Pro</span>
              <p className="text-[14px] leading-5 text-[#1A2332]">Route optimization, dispatch board, call tracking, conversion analytics.</p>
            </div>
            <span className="inline-flex items-center shrink-0 rounded-lg px-2 py-0.5 text-[12px] leading-4 text-[#BD800E]" style={{ fontWeight: 500, background: "rgba(189,128,14,0.15)" }}>Coming soon</span>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => toast.success("You'll be notified when Pro launches")}
            className="h-9 px-4 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors"
            style={{ fontWeight: 500 }}
          >
            Notify me about Pro
          </button>
        </div>
      </div>

      </div>

      {/* Edit card modal */}
      {editCardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#1C2B3A]/20 pr-[86px] backdrop-blur-[2px]"
          onClick={() => setEditCardOpen(false)}
        >
          <div
            className="w-[440px] bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
              <span className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Edit payment method</span>
              <button type="button" onClick={() => setEditCardOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#F5F7FA] hover:text-[#1A2332] transition-colors">
                <span className="material-icons" style={{ fontSize: "20px" }}>close</span>
              </button>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Cardholder name</label>
                <Input value={draftCard.holder} onChange={e => setDraftCard({ ...draftCard, holder: e.target.value })} className="h-9 border-[#E5E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Card number</label>
                <Input value={draftCard.last4} onChange={e => setDraftCard({ ...draftCard, last4: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="4242" className="h-9 border-[#E5E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
                <span className="text-[11px] leading-4 text-[#6B7280]">Prototype shows last 4 only; production uses Stripe Elements.</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Brand</label>
                  <div className="relative">
                    <select value={draftCard.brand} onChange={e => setDraftCard({ ...draftCard, brand: e.target.value })} className="h-9 w-full appearance-none rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-8 text-[14px] text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-[#4A6FA5]">
                      {["Visa", "Mastercard", "Amex", "Discover"].map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9CA3AF]" style={{ fontSize: "18px" }}>expand_more</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Expiry (MM/YYYY)</label>
                  <Input value={draftCard.expiry} onChange={e => setDraftCard({ ...draftCard, expiry: e.target.value })} placeholder="12/2026" className="h-9 border-[#E5E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>CVC</label>
                  <Input value="•••" readOnly className="h-9 border-[#E5E7EB] bg-[#F9FAFB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Billing ZIP</label>
                  <Input value={draftCard.billingZip} onChange={e => setDraftCard({ ...draftCard, billingZip: e.target.value })} placeholder="33606" className="h-9 border-[#E5E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Country</label>
                  <select value={draftCard.country} onChange={e => setDraftCard({ ...draftCard, country: e.target.value })} className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-[#4A6FA5]">
                    <option>United States</option>
                    <option>Canada</option>
                    <option>Spain</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[13px] leading-4 text-[#1A2332]" style={{ fontWeight: 500 }}>Billing email</label>
                  <Input value={draftCard.billingEmail} onChange={e => setDraftCard({ ...draftCard, billingEmail: e.target.value })} placeholder="billing@company.com" className="h-9 border-[#E5E7EB] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[#E5E7EB] flex items-center justify-end gap-2">
              <button type="button" onClick={() => setEditCardOpen(false)} className="h-9 px-4 rounded-lg border border-[#D8DEE8] text-[#546478] hover:bg-[#F5F7FA] text-[14px] transition-colors" style={{ fontWeight: 500 }}>Cancel</button>
              <button type="button" onClick={() => { setCard(draftCard); setEditCardOpen(false); toast.success("Payment method updated"); }} className="h-9 px-4 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors" style={{ fontWeight: 500 }}>Save card</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Document templates (FR-5.15): the estimate and invoice PDFs come in Letter and
// Legal. Colours follow Brand assets and the fields never move, so the choice is
// the paper — the cards show the real sheet at thumbnail size, and Preview opens
// it at reading size. For estimates the preview carries both layouts the document
// can take: one option on a portrait card, two to four options side by side.
function DocumentTemplatesCard({ kind }: { kind: DocumentKind }) {
  const chosen = useSyncExternalStore(documentTemplateStore.subscribe, documentTemplateStore.getSnapshot)[kind];
  const company = useDocCompany();
  const [previewPaper, setPreviewPaper] = useState<PaperSize | null>(null);
  const [previewLayout, setPreviewLayout] = useState<"single" | "options">("single");
  const isEstimate = kind === "estimate";
  const docLabel = isEstimate ? "estimate" : "invoice";

  const choose = (size: PaperSize) => {
    documentTemplateStore.setPaperSize(kind, size);
    toast.success(`${PAPER_SIZES.find((p) => p.id === size)?.name} selected for ${docLabel}s`);
  };

  // Thumbnails share one scale so Legal reads as the taller sheet next to Letter
  // (Figma: the Legal page is 165px tall inside the 190px frame).
  const THUMB_H = 165;

  const renderSheet = (paper: PaperSize, layout: "single" | "options", scale: number) => {
    const px = sheetPixels(paper, layout === "options" ? "landscape" : "portrait");
    const body = !isEstimate
      ? <InvoiceSheet data={SAMPLE_INVOICE} company={company} paper={paper} />
      : layout === "options"
        ? <EstimateOptionsSheet data={SAMPLE_ESTIMATE_OPTIONS} company={company} paper={paper} />
        : <EstimateSingleSheet data={SAMPLE_ESTIMATE_SINGLE} company={company} paper={paper} />;
    return (
      <div style={{ width: px.width * scale, height: px.height * scale, position: "relative", flexShrink: 0 }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}>{body}</div>
      </div>
    );
  };

  const modalWidth = 920;
  const previewScale = (paper: PaperSize, layout: "single" | "options") =>
    Math.min(1, (modalWidth - 48) / sheetPixels(paper, layout === "options" ? "landscape" : "portrait").width);

  return (
    <SectionCard
      title={isEstimate ? "Estimate templates" : "Invoice templates"}
      className="gap-4"
      description={`Paper size for every ${docLabel} PDF. Colors and logo come from Company profile → Brand assets; the fields stay the same on both sizes.`}
    >
      <div className="flex flex-wrap gap-3">
        {PAPER_SIZES.map((size) => {
          const selected = chosen === size.id;
          const scale = THUMB_H / sheetPixels("legal", "portrait").height;
          return (
            <div
              key={size.id}
              onClick={() => choose(size.id)}
              className={`flex w-[260px] flex-col rounded-lg border bg-white p-4 transition-colors cursor-pointer ${
                selected ? "border-[#4A6FA5]" : "border-[#E5E7EB] hover:border-[#C8D5E8]"
              }`}
            >
              <div className="flex h-[190px] items-center justify-center overflow-hidden rounded-lg bg-[#F5F7FA] shadow-[0_1px_2px_rgba(0,0,0,0.06)] pointer-events-none select-none">
                <div className="shadow-[0_1px_3px_rgba(0,0,0,0.08)]">{renderSheet(size.id, "single", scale)}</div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>{size.name}</div>
                {selected && <span className="text-[12px] leading-4 text-[#4A6FA5]">In use</span>}
              </div>
              <p className="mt-1 text-[12px] leading-4 text-[#546478]">{size.description}</p>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setPreviewLayout("single"); setPreviewPaper(size.id); }}
                className="mt-3 h-8 w-full rounded-lg border border-[#E5E7EB] bg-white text-[14px] text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors hover:bg-[#F9FAFB]"
                style={{ fontWeight: 500 }}
              >
                Preview
              </button>
            </div>
          );
        })}
      </div>

      {previewPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={() => setPreviewPaper(null)}>
          <div className="bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col" style={{ width: modalWidth, maxWidth: "94vw", maxHeight: "88vh" }} onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-4">
              <div>
                <h3 className="text-[16px] text-[#1A2332]" style={{ fontWeight: 700 }}>{PAPER_SIZES.find((p) => p.id === previewPaper)?.name} · {isEstimate ? "estimate" : "invoice"}</h3>
                <p className="text-[12px] text-[#6B7280]">{PAPER_SIZES.find((p) => p.id === previewPaper)?.description}</p>
              </div>
              {isEstimate && (
                <div className="flex rounded-lg border border-[#E5E7EB] p-0.5 text-[13px]" role="tablist">
                  {([["single", "One option"], ["options", "Four options"]] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={previewLayout === id}
                      onClick={() => setPreviewLayout(id)}
                      className={`rounded-md px-3 py-1.5 transition-colors ${previewLayout === id ? "bg-[#4A6FA5] text-white" : "text-[#546478] hover:bg-[#F5F7FA]"}`}
                      style={{ fontWeight: 600 }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <button onClick={() => setPreviewPaper(null)} className="text-[#9CA3AF] hover:text-[#1A2332]">
                <span className="material-icons" style={{ fontSize: "20px" }}>close</span>
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#F5F7FA] p-6 flex flex-col items-center gap-6">
              {renderSheet(previewPaper, previewLayout, previewScale(previewPaper, previewLayout))}
              {isEstimate && (
                <div style={{ width: sheetPixels(previewPaper, previewLayout === "options" ? "landscape" : "portrait").width * previewScale(previewPaper, previewLayout), height: sheetPixels(previewPaper, previewLayout === "options" ? "landscape" : "portrait").height * previewScale(previewPaper, previewLayout), position: "relative", flexShrink: 0 }}>
                  <div style={{ transform: `scale(${previewScale(previewPaper, previewLayout)})`, transformOrigin: "top left", position: "absolute", top: 0, left: 0 }}>
                    <EstimateTermsPage
                      data={{
                        number: previewLayout === "options" ? SAMPLE_ESTIMATE_OPTIONS.number : SAMPLE_ESTIMATE_SINGLE.number,
                        customerLine: `${SAMPLE_ESTIMATE_SINGLE.customer.name} · ${SAMPLE_ESTIMATE_SINGLE.customer.address}`,
                        optionCount: previewLayout === "options" ? SAMPLE_ESTIMATE_OPTIONS.options.length : 1,
                        sections: SAMPLE_TERMS_SECTIONS,
                        bothPrices: previewLayout === "options" ? SAMPLE_BOTH_PRICES : undefined,
                        preparedBy: "Gary W.",
                        issued: SAMPLE_ESTIMATE_SINGLE.issued,
                      }}
                      company={company}
                      paper={previewPaper}
                      orientation={previewLayout === "options" ? "landscape" : "portrait"}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-[#E5E7EB] flex items-center justify-end gap-3 bg-white">
              <Button type="button" variant="outline" onClick={() => setPreviewPaper(null)} className="border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5] h-10 px-6">Close</Button>
              <Button type="button" onClick={() => { choose(previewPaper); setPreviewPaper(null); }} className="bg-[#4A6FA5] hover:bg-[#3d5a85] text-white h-10 px-6" style={{ fontWeight: 600 }}>Use this template</Button>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}

// Items Preferences — Marek's spec
// Rotating tint palette for user-created labels (custom types + categories).
const LABEL_COLORS = [
  { color: "#DC2626", bg: "#FEE2E2" },
  { color: "#7C3AED", bg: "#EDE9FE" },
  { color: "#4A6FA5", bg: "#EBF0F8" },
  { color: "#16A34A", bg: "#DCFCE7" },
  { color: "#D97706", bg: "#FEF3C7" },
];

function ItemsPreferences() {
  // Figma "finance center"-era Items settings frame 287:18401. The 5th core
  // type is labeled "Admin" (the frame predates the Fees→Admin rename — see
  // items-taxonomy-v2); everything else mirrors the design.
  type TypeRow = { id: string; label: string; color: string; bg: string; core?: boolean };
  const [itemTypes, setItemTypes] = useState<TypeRow[]>([
    { id: "service",   label: "Service",   color: "#16A34A", bg: "#DCFCE7", core: true },
    { id: "material",  label: "Material",  color: "#7C3AED", bg: "#EDE9FE", core: true },
    { id: "equipment", label: "Equipment", color: "#DB2777", bg: "#FCE7F3", core: true },
    { id: "asset",     label: "Asset",     color: "#0891B2", bg: "#CFFAFE", core: true },
    { id: "admin",     label: "Admin",     color: "#EA580C", bg: "#FFEDD5", core: true },
    { id: "custom-bundle", label: "Bundle", color: "#DC2626", bg: "#FEE2E2" },
  ]);
  const [newItemType, setNewItemType] = useState("");
  const addItemType = () => {
    const v = newItemType.trim();
    if (!v || itemTypes.some(t => t.label.toLowerCase() === v.toLowerCase())) return;
    const c = LABEL_COLORS[itemTypes.filter(t => !t.core).length % LABEL_COLORS.length];
    setItemTypes([...itemTypes, { id: `it${Date.now()}`, label: v, ...c }]);
    setNewItemType("");
  };
  // Categories — ONE company-wide list (FR-16.6: "a single customizable list,
  // not scoped to item type"), shared with the Create-item form and the
  // Item-detail edit modal via categoriesStore.
  const categories = useSyncExternalStore(categoriesStore.subscribe, categoriesStore.getSnapshot);
  const [newCategory, setNewCategory] = useState("");
  const addCategory = () => {
    const v = newCategory.trim();
    if (!v) return;
    categoriesStore.add(v);
    setNewCategory("");
  };
  const [vendors, setVendors] = useState([
    { id: "v1",  name: "HVAC Supply Co.",      code: "HVS", contact: "orders@hvac-supply.com" },
    { id: "v2",  name: "Equipment Depot",      code: "EQD", contact: "sales@equipdepot.com" },
    { id: "v3",  name: "Square D",             code: "SQD", contact: "support@squared.com" },
    { id: "v4",  name: "Ferguson Enterprises", code: "FRG", contact: "orders@ferguson.com" },
    { id: "v5",  name: "Johnstone Supply",     code: "JHS", contact: "sales@johnstone.com" },
    { id: "v6",  name: "Grainger",             code: "GRA", contact: "service@grainger.com" },
    { id: "v7",  name: "Carrier Direct",       code: "CAR", contact: "dealer@carrier.com" },
    { id: "v8",  name: "Trane Supply",         code: "TRN", contact: "parts@trane.com" },
    { id: "v9",  name: "Lennox Pro",           code: "LNX", contact: "pro@lennox.com" },
    { id: "v10", name: "HD Supply",            code: "HDS", contact: "orders@hdsupply.com" },
    { id: "v11", name: "Ecobee Direct",        code: "ECO", contact: "partners@ecobee.com" },
    { id: "v12", name: "Rheem Parts",          code: "RHM", contact: "parts@rheem.com" },
  ]);
  const [vendorPage, setVendorPage] = useState(1);
  const [vendorPerPage, setVendorPerPage] = useState(5);
  const pagedVendors = vendors.slice((vendorPage - 1) * vendorPerPage, vendorPage * vendorPerPage);
  // Add/Edit vendor modal (design has an "Add vendor" button; kebab rows edit).
  const [vendorModal, setVendorModal] = useState<null | { id?: string; name: string; code: string; contact: string }>(null);
  const saveVendor = () => {
    if (!vendorModal || !vendorModal.name.trim()) return;
    if (vendorModal.id) {
      setVendors(vs => vs.map(v => v.id === vendorModal.id ? { ...v, name: vendorModal.name.trim(), code: vendorModal.code.trim(), contact: vendorModal.contact.trim() } : v));
      toast.success("Vendor updated");
    } else {
      setVendors(vs => [...vs, { id: `v${Date.now()}`, name: vendorModal.name.trim(), code: vendorModal.code.trim(), contact: vendorModal.contact.trim() }]);
      toast.success("Vendor added");
    }
    setVendorModal(null);
  };
  const [requireDeposit, setRequireDeposit] = useState(true);
  const [trackInventory, setTrackInventory] = useState(true);
  const [lowStockAlerts, setLowStockAlerts] = useState(false);
  const [defaultMarkup, setDefaultMarkup] = useState("20");

  const subLabel = "text-[13px] text-[#6B7280]";
  const rowBox = "flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2";
  const trashBtn = "shrink-0 h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] flex items-center justify-center";

  return (
    <>
      {/* Item types (Figma 287:18401: Core types grid + Custom types add/list) */}
      <SectionCard title="Item types" description="Categorize everything you sell. Five core types ship with MVP; add your own as needed.">
        <div className="mt-3">
          <div className={subLabel}>Core types</div>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {itemTypes.filter(t => t.core).map(t => (
              <div key={t.id} className={rowBox}>
                <div className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: t.bg }}>
                  <span className="text-[12px]" style={{ color: t.color, fontWeight: 700 }}>{t.label[0]}</span>
                </div>
                <input
                  value={t.label}
                  onChange={e => setItemTypes(itemTypes.map(x => x.id === t.id ? { ...x, label: e.target.value } : x))}
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                  style={{ fontWeight: 500 }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <div className={subLabel}>Custom types</div>
          <div className="mt-2 flex w-[422px] gap-3">
            <Input
              value={newItemType}
              onChange={e => setNewItemType(e.target.value)}
              placeholder="Add item type (e.g. Bundle, Membership)"
              className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addItemType(); } }}
            />
            <Button disabled={!newItemType.trim()} className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85]" onClick={addItemType}>Add</Button>
          </div>
          {itemTypes.some(t => !t.core) && (
            <div className="mt-2 grid grid-cols-3 gap-3">
              {itemTypes.filter(t => !t.core).map(t => (
                <div key={t.id} className={rowBox}>
                  <div className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: t.bg }}>
                    <span className="material-icons" style={{ fontSize: "15px", color: t.color }}>edit</span>
                  </div>
                  <input
                    value={t.label}
                    onChange={e => setItemTypes(itemTypes.map(x => x.id === t.id ? { ...x, label: e.target.value } : x))}
                    className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                    style={{ fontWeight: 500 }}
                  />
                  <button
                    type="button"
                    onClick={() => setItemTypes(itemTypes.filter(x => x.id !== t.id))}
                    className={trashBtn}
                    title="Remove type"
                  >
                    <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Categories (Figma 287:18401: add row on top + editable grid with colored icons).
          id anchors the "Manage categories in Settings > Items > Categories" links. */}
      <SectionCard id="item-categories" title="Categories" description="One company-wide list used to group items in the catalog — these are the options offered in the Create-item and Edit-item Category dropdowns.">
        <div className="mt-3 flex w-[422px] gap-3">
          <Input
            value={newCategory}
            onChange={e => setNewCategory(e.target.value)}
            placeholder="Add category"
            className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCategory(); } }}
          />
          <Button disabled={!newCategory.trim()} className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85]" onClick={addCategory}>Add</Button>
        </div>
        {categories.length === 0 ? (
          <div className="mt-3 text-[13px] text-[#9CA3AF]">No categories yet.</div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-3">
            {categories.map((c, idx) => {
              const clr = LABEL_COLORS[idx % LABEL_COLORS.length];
              return (
                <div key={idx} className={rowBox}>
                  <div className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: clr.bg }}>
                    <span className="material-icons" style={{ fontSize: "15px", color: clr.color }}>edit</span>
                  </div>
                  <input
                    value={c}
                    onChange={e => categoriesStore.rename(c, e.target.value)}
                    onBlur={e => { const v = e.target.value.trim(); if (!v) categoriesStore.remove(e.target.value); else if (v !== e.target.value) categoriesStore.rename(e.target.value, v); }}
                    className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                    style={{ fontWeight: 500 }}
                  />
                  <button
                    type="button"
                    onClick={() => categoriesStore.remove(c)}
                    className={trashBtn}
                    title="Remove category"
                  >
                    <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Pricebook (Figma 287:18401 — copy reproduced verbatim from the frame) */}
      <SectionCard title="Pricebook" description="Flat-rate items grouped into a service price guide for the field tech.">
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-3">
          <div>
            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Require deposit before scheduling</div>
            <div className="mt-0.5 text-[12px] text-[#6B7280]">When enabled, techs pick from pre-priced items instead of typing prices manually.</div>
          </div>
          <Switch checked={requireDeposit} onCheckedChange={setRequireDeposit} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] text-[#1A2332] mb-1.5" style={{ fontWeight: 600 }}>Default markup on materials</label>
            <div className="relative">
              <Input value={defaultMarkup} onChange={e => setDefaultMarkup(e.target.value.replace(/\D/g, "").slice(0, 3))} className="h-9 border-[#E5E7EB] pr-24 text-[14px]" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-[#6B7280]">% over cost</span>
            </div>
          </div>
          <div>
            <label className="block text-[13px] text-[#1A2332] mb-1.5" style={{ fontWeight: 600 }}>Price display on customer-facing docs</label>
            <select className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-[#4A6FA5]">
              <option>Show total only</option>
              <option>Show line-item prices</option>
            </select>
          </div>
        </div>
      </SectionCard>

      {/* Equipment Settings */}
      <SectionCard title="Equipment Settings" description="Inventory and equipment-specific behavior.">
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-3">
            <div>
              <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Track inventory quantities</div>
              <div className="mt-0.5 text-[12px] text-[#6B7280]">Decrement quantity-on-hand each time an item is added to a job or invoice.</div>
            </div>
            <Switch checked={trackInventory} onCheckedChange={setTrackInventory} />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-3">
            <div>
              <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Low-stock alerts</div>
              <div className="mt-0.5 text-[12px] text-[#6B7280]">Notify Owner / Admin when a tracked item drops below its reorder threshold.</div>
            </div>
            <Switch checked={lowStockAlerts} onCheckedChange={setLowStockAlerts} />
          </div>
        </div>
      </SectionCard>

      {/* Vendors (Figma 287:18401: Add vendor button + table + pagination) */}
      <SectionCard
        title="Vendors"
        description="Suppliers attached to items for cost tracking and reorder."
        headerAction={
          <CreateActionButton onClick={() => setVendorModal({ name: "", code: "", contact: "" })}>
            Add vendor
          </CreateActionButton>
        }
      >
        <div className="mt-3 overflow-hidden rounded-xl border border-[#E5E7EB]">
          <table className="w-full text-[13px]">
            <thead className="bg-[#F5F7FA]">
              <tr>
                <th className="px-3 py-2.5 text-left text-[13px] text-[#546478]" style={{ fontWeight: 500 }}>Vendor</th>
                <th className="px-3 py-2.5 text-left text-[13px] text-[#546478] w-[140px]" style={{ fontWeight: 500 }}>Code</th>
                <th className="px-3 py-2.5 text-left text-[13px] text-[#546478]" style={{ fontWeight: 500 }}>Contact</th>
                <th className="px-3 py-2.5 w-12" />
              </tr>
            </thead>
            <tbody>
              {pagedVendors.map(v => (
                <tr key={v.id} className="border-t border-[#E5E7EB]">
                  <td className="px-3 py-2.5 text-[#1A2332]" style={{ fontWeight: 500 }}>{v.name}</td>
                  <td className="px-3 py-2.5 text-[#546478]">{v.code}</td>
                  <td className="px-3 py-2.5 text-[#546478]">{v.contact}</td>
                  <td className="px-3 py-1.5 text-right">
                    <KebabMenu>
                      <KebabItem icon="edit" onClick={() => setVendorModal({ id: v.id, name: v.name, code: v.code, contact: v.contact })}>Edit vendor</KebabItem>
                      <KebabItem icon="delete_outline" destructive onClick={() => { setVendors(vs => vs.filter(x => x.id !== v.id)); toast.info(`Removed "${v.name}"`); }}>Remove vendor</KebabItem>
                    </KebabMenu>
                  </td>
                </tr>
              ))}
              {pagedVendors.length === 0 && (
                <tr className="border-t border-[#E5E7EB]">
                  <td colSpan={4} className="px-3 py-8 text-center text-[13px] text-[#9CA3AF]">No vendors yet.</td>
                </tr>
              )}
            </tbody>
          </table>
          <PaginationFooter
            page={vendorPage}
            perPage={vendorPerPage}
            total={vendors.length}
            onPageChange={setVendorPage}
            onPerPageChange={setVendorPerPage}
            perPageOptions={[5, 10, 25]}
          />
        </div>
      </SectionCard>

      {/* Save changes (page bottom, right-aligned per design) */}
      <div className="flex justify-end pt-1">
        <Button
          type="button"
          onClick={() => toast.success("Item preferences saved")}
          className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4"
          style={{ fontWeight: 600 }}
        >
          Save changes
        </Button>
      </div>

      {/* Add / Edit vendor modal */}
      {vendorModal && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/30 p-4" onClick={() => setVendorModal(null)}>
          <div className="w-full max-w-[440px] rounded-xl bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[16px] text-[#1A2332]" style={{ fontWeight: 700 }}>{vendorModal.id ? "Edit vendor" : "Add vendor"}</h3>
              <button onClick={() => setVendorModal(null)} aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6]">
                <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>
            <div className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>Vendor name *</label>
                <Input value={vendorModal.name} onChange={e => setVendorModal({ ...vendorModal, name: e.target.value })} placeholder="e.g. HVAC Supply Co." className="h-9 border-[#E5E7EB]" />
              </div>
              <div className="grid grid-cols-[120px_1fr] gap-3.5">
                <div>
                  <label className="mb-1.5 block text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>Code</label>
                  <Input value={vendorModal.code} onChange={e => setVendorModal({ ...vendorModal, code: e.target.value.toUpperCase().slice(0, 6) })} placeholder="HVS" className="h-9 border-[#E5E7EB]" />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>Contact</label>
                  <Input value={vendorModal.contact} onChange={e => setVendorModal({ ...vendorModal, contact: e.target.value })} placeholder="orders@vendor.com" className="h-9 border-[#E5E7EB]" />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVendorModal(null)} className="h-9 border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5]">Cancel</Button>
              <Button disabled={!vendorModal.name.trim()} onClick={saveVendor} className="h-9 bg-[#4A6FA5] px-4 text-white hover:bg-[#3d5a85]" style={{ fontWeight: 600 }}>
                {vendorModal.id ? "Save" : "Add vendor"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Estimate validity — the default expiration window applied on Create Estimate
// (Marek, Jun 11: default 30 days, configurable; salespeople drop it to 2–3 days).
function EstimateValidityCard() {
  const settings = useSyncExternalStore(estimateSettingsStore.subscribe, estimateSettingsStore.getSnapshot);
  return (
    <SectionCard className="gap-4" title="Estimate validity" description="How long a new estimate stays valid. The expiration date on Create Estimate defaults to the creation date plus this many days.">
      <div className="flex items-center gap-3">
        <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Default validity</span>
        <Input
          type="number"
          min={0}
          max={365}
          value={String(settings.defaultValidityDays)}
          onChange={(e) => estimateSettingsStore.setDefaultValidityDays(Number(e.target.value))}
          className="h-9 w-[75px] border-[#E5E7EB] text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
        />
        <span className="text-[14px] text-[#6B7280]">days after creation</span>
      </div>
    </SectionCard>
  );
}

// Expense categories (FR-16.8) — the category dropdown on the expense form and
// the Categories quick filter on the Expenses list both read this list.
function ExpenseCategoriesCard() {
  const cats = useSyncExternalStore(expenseCategoriesStore.subscribe, expenseCategoriesStore.getSnapshot);
  const [newCat, setNewCat] = useState("");
  const add = () => {
    const v = newCat.trim();
    if (!v) return;
    if (cats.some(c => c.toLowerCase() === v.toLowerCase())) { toast.error("That category already exists"); return; }
    expenseCategoriesStore.add(v);
    setNewCat("");
  };
  return (
    <SectionCard title="Expense categories" description="Used on the expense form and as the Categories filter on the Expenses list. Labor and Commission are built in — they are what the job's Compensation figure is made of, so they cannot be renamed or removed.">
      <div className="mt-1 flex w-[422px] gap-3">
        <Input
          value={newCat}
          onChange={e => setNewCat(e.target.value)}
          placeholder="Add category (e.g. Permits, Insurance)"
          className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <Button disabled={!newCat.trim()} className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85] disabled:opacity-50" onClick={add}>Add</Button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {cats.map((c, idx) => {
          const clr = LABEL_COLORS[idx % LABEL_COLORS.length];
          const builtIn = isPreCodedCategory(c);
          return (
            <div key={idx} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2">
              <div className="shrink-0 h-8 w-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: clr.bg }}>
                <span className="material-icons" style={{ fontSize: "15px", color: clr.color }}>receipt_long</span>
              </div>
              {builtIn ? (
                <>
                  <div className="min-w-0 flex-1 text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>
                    {c}
                    <div className="text-[11px] text-[#8899AA]" style={{ fontWeight: 400 }}>Counts as compensation</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] text-[#546478]" style={{ fontWeight: 600 }}>Built-in</span>
                </>
              ) : (
                <>
                  <input
                    value={c}
                    onChange={e => expenseCategoriesStore.rename(c, e.target.value)}
                    onBlur={e => { const v = e.target.value.trim(); if (!v) expenseCategoriesStore.remove(e.target.value); else if (v !== e.target.value) expenseCategoriesStore.rename(e.target.value, v); }}
                    className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                    style={{ fontWeight: 500 }}
                  />
                  <button
                    type="button"
                    onClick={() => { expenseCategoriesStore.remove(c); toast.success("Category removed"); }}
                    className="shrink-0 h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] flex items-center justify-center"
                    title="Remove category"
                  >
                    <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
                  </button>
                </>
              )}
            </div>
          );
        })}
        {cats.length === 0 && <div className="col-span-3 text-[13px] text-[#9CA3AF]">No expense categories yet.</div>}
      </div>
    </SectionCard>
  );
}

// Deposits (Figma 261:15834, section 287:17468) — whether this company asks for
// a deposit on an estimate. Off hides the deposit switch on estimates that have
// none; estimates that already carry a deposit keep it.
function EstimateDepositsCard() {
  const settings = useSyncExternalStore(estimateSettingsStore.subscribe, estimateSettingsStore.getSnapshot);
  return (
    <SectionCard className="gap-4" title="Deposits" description="Whether this company asks for a deposit on an estimate.">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] p-4">
        <div className="min-w-0 flex-1">
          <div className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Use deposits</div>
          <div className="mt-1 text-[12px] leading-4 text-[#6B7280]">Turning this off stops new deposits on estimates. Estimates that already have a deposit keep it.</div>
        </div>
        <Switch
          checked={settings.usesDeposits}
          onCheckedChange={(on) => {
            estimateSettingsStore.setUsesDeposits(on);
            toast.success(on ? "Deposits turned on for estimates" : "Deposits turned off for new estimates");
          }}
        />
      </div>
    </SectionCard>
  );
}

// Finance plans (Marek, Oct 12: "We need to bring this to the settings — create
// finance plans"). A plan is a name and a formula: the monthly payment is the
// option's full price (tax and deposit included) × the plan's percent. "Full
// amount" isn't a plan — it's always offered, so it sits fixed at the top.
function EstimateFinancePlansCard() {
  const settings = useSyncExternalStore(estimateSettingsStore.subscribe, estimateSettingsStore.getSnapshot);
  const estimates = useSyncExternalStore(estimatesStore.subscribe, estimatesStore.getSnapshot);
  const plans = settings.financingPlans;
  const [draft, setDraft] = useState<{ name: string; percent: string } | null>(null);
  const usedBy = (id: string) => estimates.reduce((n, e) => n + (e.options?.length ? e.options.filter((op) => op.financingPlanId === id).length : e.financingPlanId === id ? 1 : 0), 0);
  const field = "h-9 border-[#E5E7EB] text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]";
  const ROW = "grid grid-cols-[minmax(0,1fr)_200px_72px] items-center gap-3 px-4";
  const addDraft = () => {
    const pct = Number(draft?.percent);
    if (!draft || !(pct > 0) || pct > 100) { toast.error("Enter a percent between 0 and 100"); return; }
    const name = draft.name.trim() || `${pct}% payment plan`;
    estimateSettingsStore.addFinancingPlan({ name, percent: pct });
    setDraft(null);
    toast.success(`"${name}" added`);
  };
  return (
    <SectionCard className="gap-4" title="Finance plans"
      description="How an option's price can be shown to the client. The monthly payment is the option's full price (tax and deposit included) × the plan's percent.">
      {/* One grid for every row; static text sits at the inputs' text inset (pl-3)
          so names and numbers line up down the columns. */}
      <div className="overflow-hidden rounded-lg border border-[#E5E7EB]">
        <div className={`${ROW} border-b border-[#E5E7EB] bg-[#F9FAFB] py-2.5 text-[11px] uppercase tracking-[0.06em] text-[#6B7280]`} style={{ fontWeight: 600 }}>
          <span className="pl-3">Plan name</span><span className="pl-3">Monthly payment</span><span />
        </div>
        {/* fixed first row */}
        <div className={`${ROW} border-b border-[#EDF0F5] py-2.5`}>
          <span className="flex h-9 items-center pl-3 text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>Full amount</span>
          <span className="flex h-9 items-center pl-3 text-[13px] text-[#9CA3AF]">— full price shown</span>
          <span className="flex h-8 w-8 items-center justify-center justify-self-end text-[#B4BCC8]" title="Always offered — can't be removed">
            <span className="material-icons" style={{ fontSize: "17px" }}>lock</span>
          </span>
        </div>
        {plans.map((p) => (
          <div key={p.id} className={`${ROW} border-b border-[#EDF0F5] py-2.5 transition-colors last:border-b-0 hover:bg-[#FAFBFD]`}>
            <Input value={p.name} maxLength={40} onChange={(e) => estimateSettingsStore.updateFinancingPlan(p.id, { name: e.target.value })}
              placeholder={`${p.percent ?? 0}% payment plan`} className={field} aria-label="Plan name" />
            <div className="relative">
              <Input type="number" min={0} max={100} step={0.01} value={String(p.percent ?? "")}
                onChange={(e) => estimateSettingsStore.updateFinancingPlan(p.id, { percent: Number(e.target.value) || 0 })}
                className={`${field} pr-[96px] tabular-nums`} aria-label="Percent of the full price per month" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-[#9CA3AF]">% of price / mo</span>
            </div>
            <button type="button" aria-label={`Delete ${p.name}`} title="Delete plan"
              onClick={() => {
                const n = usedBy(p.id);
                estimateSettingsStore.removeFinancingPlan(p.id);
                toast.success(n ? `"${p.name}" deleted — ${n} option${n === 1 ? "" : "s"} now show the full amount` : `"${p.name}" deleted`);
              }}
              className="flex h-8 w-8 items-center justify-center justify-self-end rounded-md text-[#9CA3AF] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]">
              <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
            </button>
          </div>
        ))}
        {draft && (
          <div className={`${ROW} border-t border-[#EDF0F5] bg-[#F5F8FC] py-2.5`}>
            <Input autoFocus value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. 1.5% payment plan" className={field} aria-label="New plan name"
              onKeyDown={(e) => { if (e.key === "Enter") addDraft(); if (e.key === "Escape") setDraft(null); }} />
            <div className="relative">
              <Input type="number" min={0} max={100} step={0.01} value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })}
                placeholder="1.5" className={`${field} pr-[96px] tabular-nums`} aria-label="New plan percent"
                onKeyDown={(e) => { if (e.key === "Enter") addDraft(); if (e.key === "Escape") setDraft(null); }} />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-[#9CA3AF]">% of price / mo</span>
            </div>
            <div className="flex items-center justify-end gap-1">
              <button type="button" onClick={addDraft} title="Add plan" aria-label="Add plan"
                className="flex h-8 w-8 items-center justify-center rounded-md bg-[#4A6FA5] text-white hover:bg-[#3d5a85]">
                <span className="material-icons" style={{ fontSize: "18px" }}>check</span>
              </button>
              <button type="button" onClick={() => setDraft(null)} title="Cancel" aria-label="Cancel"
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#EEF1F5]">
                <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>
          </div>
        )}
      </div>
      {!draft && (
        <button type="button" onClick={() => setDraft({ name: "", percent: "" })}
          className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg px-2 text-[13px] text-[#4A6FA5] transition-colors hover:bg-[#F5F8FC]" style={{ fontWeight: 600 }}>
          <span className="material-icons" style={{ fontSize: "18px" }}>add_circle_outline</span> Add plan
        </button>
      )}
    </SectionCard>
  );
}

// Estimate rules (Figma 261:15834) — Signature toggle, Payment terms and the
// Default expiration field. Expiration is the same value as the Estimate
// validity card (estimateSettingsStore), so the two stay in sync.
function EstimateRulesCard() {
  const settings = useSyncExternalStore(estimateSettingsStore.subscribe, estimateSettingsStore.getSnapshot);
  return (
    <SectionCard className="gap-4" title="Estimate rules">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Signature</div>
          <div className="flex h-9 items-center gap-2">
            <Switch defaultChecked />
            <span className="text-[14px] text-[#1A2332]">Require client signature before proceeding</span>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Payment terms</div>
          <Input defaultValue="Payment is due within 15 days of approval." className="h-9 border-[#E5E7EB] text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]" />
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Default expiration (days)</div>
          <Input
            type="number"
            min={0}
            max={365}
            value={String(settings.defaultValidityDays)}
            onChange={(e) => estimateSettingsStore.setDefaultValidityDays(Number(e.target.value))}
            className="h-9 w-[414px] max-w-full border-[#E5E7EB] text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
          />
          <p className="mt-5 text-[12px] leading-4 text-[#6B7280]">Estimates default to this many days after creation (e.g. 30). Editable per estimate.</p>
        </div>
      </div>
    </SectionCard>
  );
}

// Invoices Preferences — Marek's spec
function InvoicesPreferences() {
  const [paymentTerms, setPaymentTerms] = useState(["Due on receipt", "Net 15", "Net 30", "Net 60"]);
  const [newPaymentTerm, setNewPaymentTerm] = useState("");

  return (
    <>
      <DocumentTemplatesCard kind="invoice" />

      {/* Payment Terms (Figma 264:5793): add-input on top, chips below */}
      <SectionCard title="Payment Terms" description="Selectable terms shown on invoice creation.">
        <div className="flex gap-2">
          <Input value={newPaymentTerm} onChange={e => setNewPaymentTerm(e.target.value)} placeholder="Add term (e.g. Net 45)" className="h-9 max-w-[350px] border-[#D8DEE8] text-[13px]"
            onKeyDown={e => { if (e.key === "Enter") { const v = newPaymentTerm.trim(); if (!v || paymentTerms.includes(v)) return; setPaymentTerms([...paymentTerms, v]); setNewPaymentTerm(""); }}}
          />
          <Button disabled={!newPaymentTerm.trim()} className="h-9 bg-[#4A6FA5] px-4 text-[13px] hover:bg-[#3d5a85] disabled:opacity-50"
            onClick={() => { const v = newPaymentTerm.trim(); if (!v || paymentTerms.includes(v)) return; setPaymentTerms([...paymentTerms, v]); setNewPaymentTerm(""); }}>Add</Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {paymentTerms.map(t => (
            <span key={t} className="flex items-center gap-1 rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[13px] text-[#1A2332]">
              {t}
              <button onClick={() => setPaymentTerms(paymentTerms.filter(x => x !== t))} className="ml-1 text-[#9AA3AF] hover:text-[#DC2626]">×</button>
            </span>
          ))}
        </div>
      </SectionCard>


      {/* Notes on invoice */}
      <SectionCard title="Notes on invoice" description="Default fine print printed at the bottom of every invoice and receipt.">
        <div className="grid grid-cols-2 gap-4 mt-2">
          <div>
            <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Invoice fine print</label>
            <textarea defaultValue="Equipment remains property of Omega Home Services until invoice is paid in full." className="min-h-[76px] w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20 resize-y" />
          </div>
          <div>
            <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Receipt note</label>
            <textarea defaultValue="Paid in full. Thank you for your business." className="min-h-[76px] w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-[14px] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20 resize-y" />
          </div>
        </div>
      </SectionCard>

      {/* Page-level save (Figma: bottom-right, mirrors the header button) */}
      <div className="flex justify-end">
        <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
          Save changes
        </Button>
      </div>
    </>
  );
}

// Settings → Jobs → In the field: start a job only at the address (M3-4; D5/D6,
// Nov 2 — off for a new company) and the "hasn't tapped En route" reminder (M3-8).
function NumberSetting({ label, value, min, max, unit, disabled, onCommit }: { label: string; value: number; min: number; max: number; unit?: string; disabled?: boolean; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const n = Number(draft);
  const ok = /^\d+$/.test(draft.trim()) && n >= min && n <= max;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-[#E5E7EB] px-4 py-3 ${disabled ? "opacity-60" : ""}`}>
      <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>{label}</div>
      <div className="flex items-center gap-3">
        <span className={`text-[12px] ${ok ? "text-[#6B7280]" : "text-[#DC2626]"}`}>Enter a whole number from {min.toLocaleString("en-US")} to {max.toLocaleString("en-US")}</span>
        <input
          value={draft} disabled={disabled} inputMode="numeric" aria-label={label}
          onChange={e => setDraft(e.target.value)}
          onBlur={() => { if (ok) onCommit(n); else setDraft(String(value)); }}
          className={`h-9 w-[84px] rounded-lg border px-3 text-right text-[14px] tabular-nums outline-none ${ok ? "border-[#E5E7EB] focus:border-[#4A6FA5]" : "border-[#DC2626]"}`}
        />
        {unit && <span className="text-[13px] text-[#6B7280]">{unit}</span>}
      </div>
    </div>
  );
}

function FieldRulesCard() {
  const f = useSyncExternalStore(fieldSettingsStore.subscribe, fieldSettingsStore.getSnapshot);
  return (
    <SectionCard title="In the field" description="Rules for the technician app.">
      <div className="mt-2 space-y-2">
        <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-4">
          <div className="flex-1">
            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Start a job only at the address</div>
            <div className="mt-0.5 text-[12px] text-[#6B7280]">When a technician has no GPS signal, start the job for him from the schedule board.</div>
          </div>
          <Switch checked={f.startAtAddressOnly} onCheckedChange={v => fieldSettingsStore.update({ startAtAddressOnly: v })} />
        </div>
        <NumberSetting label="Distance (ft)" value={f.startRadiusFt} min={FIELD_LIMITS.radius[0]} max={FIELD_LIMITS.radius[1]} disabled={!f.startAtAddressOnly} onCommit={n => fieldSettingsStore.update({ startRadiusFt: n })} />
        <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-4">
          <div className="flex-1">
            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Remind technicians who haven't tapped En route</div>
          </div>
          <Switch checked={f.remindEnRoute} onCheckedChange={v => fieldSettingsStore.update({ remindEnRoute: v })} />
        </div>
        <NumberSetting label="Minutes after the job's start time" value={f.remindAfterMin} min={FIELD_LIMITS.remind[0]} max={FIELD_LIMITS.remind[1]} disabled={!f.remindEnRoute} onCommit={n => fieldSettingsStore.update({ remindAfterMin: n })} />
      </div>
    </SectionCard>
  );
}

// Company notification defaults (task 9253, Figma 178:14957): the backend's 9
// events; per event "On by default" and "Locked". A locked event is what every
// person gets — their profile shows it read-only with "Set by your company".
function CompanyNotificationsCard() {
  const defaults = useSyncExternalStore(notificationDefaultsStore.subscribe, notificationDefaultsStore.getSnapshot);
  const get = (k: string) => defaults[k] ?? { enabled: true, locked: false };
  const ROW = "grid grid-cols-[minmax(0,1fr)_120px_90px] items-center gap-4 px-4";
  return (
    <SectionCard title="Notifications" description="Defaults for your team. Each person can change these in their profile, unless you lock an event — then everyone gets it as set here.">
      <div className="mt-2 overflow-hidden rounded-lg border border-[#E5E7EB]">
        <div className={`${ROW} bg-[#F9FAFB] py-2 text-[11px] uppercase tracking-wide text-[#6B7280]`} style={{ fontWeight: 500 }}>
          <span>Event</span><span className="text-center">On by default</span><span className="text-center">Locked</span>
        </div>
        {notificationGroups.map(g => (
          <div key={g.title}>
            <div className="border-t border-[#EEF0F4] bg-[#F5F7FA] px-4 py-2 text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>{g.title}</div>
            {g.events.map(e => {
              const d = get(e.key);
              return (
                <div key={e.key} className={`${ROW} border-t border-[#EEF0F4] py-3`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{e.label}</span>
                      {d.locked && <span className="rounded-md bg-[#EEF3FA] px-1.5 py-px text-[11px] text-[#3B5B8A]" style={{ fontWeight: 500 }}>Everyone gets it</span>}
                    </div>
                    <div className="text-[12px] text-[#6B7280]">{e.description}</div>
                  </div>
                  <div className="flex justify-center"><Switch checked={d.enabled} onCheckedChange={v => notificationDefaultsStore.set(e.key, { enabled: v })} aria-label={`${e.label} on by default`} /></div>
                  <div className="flex justify-center"><input type="checkbox" checked={d.locked} onChange={ev => notificationDefaultsStore.set(e.key, { locked: ev.target.checked })} aria-label={`Lock ${e.label}`} className="h-4 w-4 accent-[#4A6FA5]" /></div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-[#6B7280]">Locked: people see this event in their profile but can't switch it. Unlocked: the setting here is where a new team member starts.</p>
    </SectionCard>
  );
}

// Finance Center — Marek's spec

function FinanceCenterSection() {
  const [stripeStatus, setStripeStatus] = useState<StripeStatus>(() => readOnlinePayments().stripe);
  const [stripeEmail, setStripeEmail] = useState("billing@vision360.com");
  const [stripeAcctId, setStripeAcctId] = useState("acct_1RkP2mB7xQ9wL3Ce");
  const [stripeOnboardOpen, setStripeOnboardOpen] = useState(false);
  const [stripeDisconnectOpen, setStripeDisconnectOpen] = useState(false);
  const [methods, setMethods] = useState(() => ({
    creditCard: readOnlinePayments().cards,
    cash: true,
    check: true,
  }));
  // The client's pay-link page reads these ("This invoice can't be paid online").
  useEffect(() => { writeOnlinePayments({ stripe: stripeStatus, cards: methods.creditCard }); }, [stripeStatus, methods.creditCard]);
  const [bankName] = useState("Bank of America");
  const [bankAcct] = useState("8821");
  const [routing] = useState("026009593");

  // Simulated Stripe verification — a submitted account clears review after a
  // short delay (as in Stripe test mode); "Refresh status" completes it early.
  useEffect(() => {
    if (stripeStatus !== "pending") return;
    const t = setTimeout(() => {
      setStripeStatus("connected");
      toast.success("Stripe verification complete — you can now accept online payments");
    }, 9000);
    return () => clearTimeout(t);
  }, [stripeStatus]);

  const handleOnboardComplete = (email: string) => {
    setStripeOnboardOpen(false);
    setStripeEmail(email);
    setStripeAcctId("acct_1" + Math.random().toString(36).slice(2, 12).toUpperCase());
    setStripeStatus("pending");
    toast.success("Details submitted — Stripe is verifying your account");
  };

  const completeVerification = () => {
    setStripeStatus("connected");
    toast.success("Stripe verification complete — you can now accept online payments");
  };

  const confirmDisconnect = () => {
    setStripeDisconnectOpen(false);
    setStripeStatus("disconnected");
    setMethods(m => ({ ...m, creditCard: false }));
    toast.info("Stripe disconnected — online card payments are off");
  };

  return (
    <>
      <SectionHeader
        title="Payments"
        action={
          <Button
            type="button"
            onClick={() => toast.success("Finance settings saved")}
            className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4"
            style={{ fontWeight: 600 }}
          >
            Save changes
          </Button>
        }
      />

      <div className="space-y-4">
        {/* Payments / Gateways */}
        <SectionCard title="Payments" description="Connect a payment processor so customers can pay invoices online.">
          <div>
            {/* Stripe */}
            <div className="rounded-xl border border-[#E5E7EB]">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#635BFF] text-white" style={{ fontWeight: 800 }}>S</div>
                  <div>
                    <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 700 }}>Stripe</div>
                    <div className="text-[12px] text-[#6B7280]">Credit and debit cards</div>
                  </div>
                </div>
                {stripeStatus === "connected" && (
                  <Button variant="outline" className="h-8 border-[#E5E7EB] text-[#1A2332] hover:bg-[#EDF0F5]" onClick={() => setStripeDisconnectOpen(true)}>Disconnect</Button>
                )}
                {stripeStatus === "pending" && (
                  <Button variant="outline" className="h-8 border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5]" onClick={completeVerification}>Refresh status</Button>
                )}
                {stripeStatus === "disconnected" && (
                  <Button className="h-8 bg-[#635BFF] hover:bg-[#5048d8] text-white" onClick={() => setStripeOnboardOpen(true)}>Connect Stripe</Button>
                )}
              </div>

              {stripeStatus === "connected" && (
                <div className="flex items-center justify-between gap-4 border-t border-[#F3F4F6] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#6B7280]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                      Charges &amp; payouts enabled
                    </span>
                    <span className="text-[#D1D5DB]">·</span>
                    <span>{stripeEmail}</span>
                    <span className="text-[#D1D5DB]">·</span>
                    <span className="font-mono text-[11px]">{stripeAcctId}</span>
                    <span className="text-[#D1D5DB]">·</span>
                    <span>Daily payouts</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toast.info("Opens dashboard.stripe.com in production")}
                    className="shrink-0 text-[12px] text-[#4A6FA5] hover:underline"
                    style={{ fontWeight: 500 }}
                  >
                    Open Stripe dashboard
                  </button>
                </div>
              )}

              {stripeStatus === "pending" && (
                <div className="flex items-center gap-2.5 rounded-b-xl border-t border-[#F3F4F6] bg-[#FFF8EB] px-4 py-2.5 text-[12px] text-[#8A6D3B]">
                  <span className="material-icons animate-spin text-[#D97706]" style={{ fontSize: 14 }}>autorenew</span>
                  Stripe is verifying your business details — card payments stay off until verification completes (usually under a minute in test mode).
                </div>
              )}

              {stripeStatus === "disconnected" && (
                <div className="rounded-b-xl border-t border-[#F3F4F6] px-4 py-2.5 text-[12px] text-[#6B7280]">
                  No processor connected — customers can't pay invoices online until Stripe onboarding is complete.
                </div>
              )}
            </div>
          </div>
        </SectionCard>

        {/* Bank Information */}
        {/* Read-only: the payout bank lives in Stripe (Oct 8) — no typed fields, no Plaid. */}
        <SectionCard title="Bank Information" description="Where Stripe sends your payouts.">
          <div className="mt-2 rounded-lg border border-[#E5E7EB] px-4 py-3">
            {stripeStatus === "connected" ? (
              <>
                <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{bankName} ···· {bankAcct}</div>
                <div className="mt-0.5 text-[12px] text-[#6B7280]">From your Stripe account. To change it, open the Stripe dashboard.</div>
              </>
            ) : (
              <>
                <div className="text-[14px] text-[#6B7280]" style={{ fontWeight: 500 }}>No bank yet</div>
                <div className="mt-0.5 text-[12px] text-[#6B7280]">
                  {stripeStatus === "pending" ? "Appears here once Stripe verifies your business." : "Appears here once Stripe is connected — you add it in Stripe onboarding."}
                </div>
              </>
            )}
          </div>
        </SectionCard>

        {/* Payment Methods */}
        <SectionCard title="Payment Methods" description="Which methods appear when an invoice is sent to a customer.">
          <div className="grid grid-cols-3 gap-2 mt-2">
            {[
              { id: "creditCard", label: "Credit / Debit cards", desc: "Stripe required.",              requiresStripe: true },
              { id: "cash",       label: "Cash",                 desc: "Mark paid manually in the app." },
              { id: "check",      label: "Check",                desc: "Track check number on payment." },
            ].map(m => {
              const locked = !!(m as any).requiresStripe && stripeStatus !== "connected";
              return (
                <div key={m.id} className={`flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-4 ${locked ? "opacity-60" : ""}`}>
                  <div className="flex-1">
                    <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{m.label}</div>
                    <div className="text-[12px] text-[#6B7280] mt-0.5">{locked ? "Connect Stripe to enable this method." : m.desc}</div>
                  </div>
                  <Switch
                    checked={(methods as any)[m.id]}
                    disabled={locked}
                    onCheckedChange={v => {
                      if (locked) { toast.error("Connect Stripe to enable this method"); return; }
                      setMethods({ ...methods, [m.id]: v });
                    }}
                  />
                </div>
              );
            })}
          </div>
        </SectionCard>

        {/* Expense categories (FR-16.8) — feeds the expense form's category
            dropdown and the Categories quick filter on the Expenses list. */}
        <ExpenseCategoriesCard />

        {/* Save changes */}
        <div className="flex justify-end pt-1">
          <Button
            type="button"
            onClick={() => toast.success("Finance settings saved")}
            className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4"
            style={{ fontWeight: 600 }}
          >
            Save changes
          </Button>
        </div>
      </div>

      <StripeOnboardingModal
        open={stripeOnboardOpen}
        onClose={() => setStripeOnboardOpen(false)}
        onComplete={handleOnboardComplete}
        defaultEmail={stripeEmail}
        defaultRouting={routing}
      />
      <StripeDisconnectModal
        open={stripeDisconnectOpen}
        onClose={() => setStripeDisconnectOpen(false)}
        onConfirm={confirmDisconnect}
      />
    </>
  );
}

/* Simulated Stripe hosted onboarding (connect.stripe.com). Backend is out of
   scope for the MVP prototype, so the redirect is rendered as an in-app modal
   with the same three steps Stripe walks a new connected account through. */
const STRIPE_STEPS = ["Business details", "Payout bank", "Review & submit"];

function StripeOnboardingModal({ open, onClose, onComplete, defaultEmail, defaultRouting }: {
  open: boolean;
  onClose: () => void;
  onComplete: (email: string) => void;
  defaultEmail: string;
  defaultRouting: string;
}) {
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState(defaultEmail);
  const [bizName, setBizName] = useState("Vision360 Field Services LLC");
  const [bizType, setBizType] = useState("company");
  const [routingNum, setRoutingNum] = useState(defaultRouting);
  const [acctNum, setAcctNum] = useState("");
  const [acctNum2, setAcctNum2] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Fresh form every time the flow is opened.
  useEffect(() => {
    if (open) {
      setStep(0); setError(""); setSubmitting(false);
      setEmail(defaultEmail); setRoutingNum(defaultRouting);
      setAcctNum(""); setAcctNum2("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const inputCls = "h-9 border-[#D8DEE8]";
  const labelCls = "block text-[13px] text-[#1A2332] mb-1.5";

  const next = () => {
    setError("");
    if (step === 0) {
      if (!email.includes("@")) { setError("Enter a valid business email."); return; }
      if (!bizName.trim()) { setError("Legal business name is required."); return; }
      setStep(1);
    } else if (step === 1) {
      if (routingNum.replace(/\D/g, "").length !== 9) { setError("Routing number must be 9 digits."); return; }
      if (acctNum.replace(/\D/g, "").length < 6) { setError("Enter a valid account number."); return; }
      if (acctNum !== acctNum2) { setError("Account numbers don't match."); return; }
      setStep(2);
    } else {
      setSubmitting(true);
      setTimeout(() => onComplete(email), 1400);
    }
  };

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4" onClick={submitting ? undefined : onClose}>
      <div className="w-full max-w-[520px] overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        {/* Faux hosted-page chrome */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F5F7FA] px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-[12px] text-[#6B7280]">
            <span className="material-icons" style={{ fontSize: 13 }}>lock</span>
            connect.stripe.com
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#B45309]" style={{ fontWeight: 700 }}>TEST MODE</span>
            <button
              type="button"
              aria-label="Close"
              onClick={submitting ? undefined : onClose}
              className="flex h-6 w-6 items-center justify-center rounded text-[#6B7280] hover:bg-[#E5E7EB]"
            >
              <span className="material-icons" style={{ fontSize: 16 }}>close</span>
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="px-6 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#635BFF] text-white" style={{ fontWeight: 800 }}>S</div>
            <div>
              <div className="text-[15px] text-[#1A2332]" style={{ fontWeight: 700 }}>Set up payments with Stripe</div>
              <div className="text-[12px] text-[#6B7280]">Vision360 partners with Stripe for secure payments and payouts.</div>
            </div>
          </div>

          {/* Step indicator */}
          <div className="mt-4 flex items-center gap-2">
            {STRIPE_STEPS.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                <div
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ${
                    i === step ? "bg-[#635BFF] text-white" : i < step ? "bg-[#EEF2FF] text-[#635BFF]" : "bg-[#F3F4F6] text-[#9CA3AF]"
                  }`}
                  style={{ fontWeight: 600 }}
                >
                  {i < step && <span className="material-icons" style={{ fontSize: 12 }}>check</span>}
                  {s}
                </div>
                {i < STRIPE_STEPS.length - 1 && <div className="h-px w-4 bg-[#E5E7EB]" />}
              </div>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          {step === 0 && (
            <div className="space-y-3.5">
              <div>
                <label className={labelCls} style={{ fontWeight: 600 }}>Business email</label>
                <Input value={email} onChange={e => setEmail(e.target.value)} className={inputCls} placeholder="you@company.com" />
              </div>
              <div>
                <label className={labelCls} style={{ fontWeight: 600 }}>Legal business name</label>
                <Input value={bizName} onChange={e => setBizName(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} style={{ fontWeight: 600 }}>Country</label>
                  <Input value="United States" readOnly className={`${inputCls} bg-[#F9FAFB] text-[#6B7280]`} />
                </div>
                <div>
                  <label className={labelCls} style={{ fontWeight: 600 }}>Business type</label>
                  <div className="relative">
                    <select
                      value={bizType}
                      onChange={e => setBizType(e.target.value)}
                      className="h-9 w-full appearance-none rounded-md border border-[#D8DEE8] bg-white px-3 pr-8 text-[14px] text-[#1A2332] outline-none focus:border-[#635BFF]"
                    >
                      <option value="company">Company (LLC)</option>
                      <option value="sole_prop">Sole proprietor</option>
                      <option value="nonprofit">Nonprofit</option>
                    </select>
                    <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]" style={{ fontSize: 18 }}>expand_more</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <p className="text-[12px] text-[#6B7280]">Payouts from Stripe will be deposited to this bank account.</p>
              <div>
                <label className={labelCls} style={{ fontWeight: 600 }}>Routing number</label>
                <Input value={routingNum} onChange={e => setRoutingNum(e.target.value.replace(/\D/g, "").slice(0, 9))} className={inputCls} placeholder="9 digits" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} style={{ fontWeight: 600 }}>Account number</label>
                  <Input value={acctNum} onChange={e => setAcctNum(e.target.value.replace(/\D/g, "").slice(0, 17))} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls} style={{ fontWeight: 600 }}>Confirm account number</label>
                  <Input value={acctNum2} onChange={e => setAcctNum2(e.target.value.replace(/\D/g, "").slice(0, 17))} className={inputCls} />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              {[
                { k: "Business", v: `${bizName} · ${bizType === "company" ? "Company (LLC)" : bizType === "sole_prop" ? "Sole proprietor" : "Nonprofit"}` },
                { k: "Email", v: email },
                { k: "Payout bank", v: `Routing •••••${routingNum.slice(-4)} · Account ending ${acctNum.slice(-4)}` },
              ].map(row => (
                <div key={row.k} className="flex items-start justify-between gap-4 rounded-lg border border-[#E5E7EB] px-3.5 py-2.5">
                  <span className="text-[12px] text-[#6B7280]" style={{ fontWeight: 600 }}>{row.k}</span>
                  <span className="text-right text-[13px] text-[#1A2332]">{row.v}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-4 text-[#9CA3AF]">
                By submitting, you agree to the Stripe Connected Account Agreement and confirm the information above is accurate.
              </p>
            </div>
          )}

          {error && (
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[#DC2626]">
              <span className="material-icons" style={{ fontSize: 14 }}>error_outline</span>
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E5E7EB] px-6 py-4">
          <div className="text-[11px] text-[#9CA3AF]">
            Powered by <span style={{ fontWeight: 700 }}>Stripe</span>
          </div>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="outline" disabled={submitting} onClick={() => { setError(""); setStep(step - 1); }} className="h-9 border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5]">
                Back
              </Button>
            )}
            <Button onClick={next} disabled={submitting} className="h-9 bg-[#635BFF] px-4 text-white hover:bg-[#5048d8]" style={{ fontWeight: 600 }}>
              {submitting ? (
                <span className="flex items-center gap-2">
                  <span className="material-icons animate-spin" style={{ fontSize: 14 }}>autorenew</span>
                  Submitting…
                </span>
              ) : step < 2 ? "Continue" : "Agree & submit"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StripeDisconnectModal({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FEE2E2]">
            <span className="material-icons text-[#DC2626]" style={{ fontSize: 20 }}>warning_amber</span>
          </div>
          <div>
            <div className="text-[16px] text-[#1A2332]" style={{ fontWeight: 700 }}>Disconnect Stripe?</div>
            <p className="mt-1 text-[13px] leading-5 text-[#6B7280]">Customers will no longer be able to pay invoices online.</p>
          </div>
        </div>
        <ul className="mt-4 space-y-2">
          {[
            "Credit / Debit card payments turn off for new invoices.",
            "Payouts already on the way still reach your bank account.",
            "Your Stripe account isn't deleted — you can reconnect anytime.",
          ].map(line => (
            <li key={line} className="flex items-start gap-2 text-[13px] leading-5 text-[#374151]">
              <span className="material-icons mt-0.5 text-[#9CA3AF]" style={{ fontSize: 15 }}>chevron_right</span>
              {line}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="h-9 border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5]">Cancel</Button>
          <Button onClick={onConfirm} className="h-9 bg-[#DC2626] px-4 text-white hover:bg-[#B91C1C]" style={{ fontWeight: 600 }}>Disconnect</Button>
        </div>
      </div>
    </div>
  );
}

function EmptyModuleNote({ title, copy }: { title: string; copy: string }) {
  return (
    <div className="rounded-xl border border-[#D8E3F4] bg-[#F8FBFF] p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EBF0F8] text-[#4A6FA5]">
          <span className="material-icons" style={{ fontSize: "20px" }}>pending_actions</span>
        </div>
        <div>
          <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 700 }}>{title}</div>
          <p className="mt-1 text-[13px] leading-5 text-[#546478]">{copy}</p>
        </div>
      </div>
    </div>
  );
}

function AddListSection({
  title,
  description,
  placeholder,
  value,
  onValueChange,
  onAdd,
  rows,
  editing,
  editValue,
  onStartEdit,
  onEditValueChange,
  onSaveEdit,
  onCancelEdit,
  onDelete,
}: {
  title: string;
  description: string;
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  onAdd: () => void;
  rows: string[];
  editing: string | null;
  editValue: string;
  onStartEdit: (row: string) => void;
  onEditValueChange: (value: string) => void;
  onSaveEdit: (row: string) => void;
  onCancelEdit: () => void;
  onDelete: (row: string) => void;
}) {
  return (
    <>
      <SectionHeader title={title} description={description} />
      <SectionCard title={title}>
        <div className="mb-5 flex max-w-[620px] gap-3">
          <Input
            value={value}
            onChange={e => onValueChange(e.target.value)}
            placeholder={placeholder}
            className="h-9 border-[#D8DEE8] text-[14px]"
            onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAdd();
              }
            }}
          />
          <Button className="h-9 bg-[#4A6FA5] px-4 text-[14px] hover:bg-[#3d5a85]" onClick={onAdd}>Add</Button>
        </div>
        <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
          <table className="w-full bg-white">
            <thead className="bg-[#F5F7FA]">
              <tr>
                <th className="px-4 py-3 text-left text-[11px] uppercase tracking-wide text-[#546478]" style={{ fontWeight: 700 }}>Name</th>
                <th className="w-[170px] px-4 py-3 text-right text-[11px] uppercase tracking-wide text-[#546478]" style={{ fontWeight: 700 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row} className="border-t border-[#E5E7EB]">
                  <td className="px-4 py-3 text-[14px] text-[#1A2332]">
                    {editing === row ? (
                      <Input
                        value={editValue}
                        onChange={e => onEditValueChange(e.target.value)}
                        className="h-8 max-w-[360px] border-[#D8DEE8] text-[14px]"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === "Enter") onSaveEdit(row);
                          if (e.key === "Escape") onCancelEdit();
                        }}
                      />
                    ) : row}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editing === row ? (
                      <div className="flex justify-end gap-2">
                        <Button className="h-8 bg-[#4A6FA5] px-3 text-[12px] hover:bg-[#3d5a85]" onClick={() => onSaveEdit(row)}>Save</Button>
                        <Button variant="outline" className="h-8 px-3 text-[12px]" onClick={onCancelEdit}>Cancel</Button>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" className="h-8 px-3 text-[12px]" onClick={() => onStartEdit(row)}>Edit</Button>
                        <Button variant="outline" className="h-8 border-[#FECACA] px-3 text-[12px] text-[#DC2626] hover:bg-[#FEF2F2]" onClick={() => onDelete(row)}>Delete</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}

export function Settings() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  // Land straight on Company Info when /settings opens.
  const [activeSection, setActiveSection] = useState<SettingsSection>("companyInfo");
  const [searchQuery, setSearchQuery] = useState("");
  // Settings nav groups are collapsible accordions. Business Management is opened
  // by default because Company Info is the landing destination.
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["Business management"]));
  const toggleGroupExpanded = (title: string) =>
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  const companyName = useSyncExternalStore(companyStore.subscribe, companyStore.getCompanyName);
  const marketingSources = useSyncExternalStore(marketingSourcesStore.subscribe, marketingSourcesStore.getSources);
  const customerTags = useSyncExternalStore(tagsStore.subscribe, tagsStore.getTags);
  const counties = useSyncExternalStore(countiesStore.subscribe, countiesStore.getCounties);
  const relationships = useSyncExternalStore(relationshipsStore.subscribe, relationshipsStore.getRelationships);
  const [newRelationshipName, setNewRelationshipName] = useState("");
  const jobTypes = useSyncExternalStore(jobTypesStore.subscribe, jobTypesStore.getJobTypes);
  const customFields = useSyncExternalStore(customFieldsStore.subscribe, customFieldsStore.getFields);

  const [newSourceName, setNewSourceName] = useState("");
  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [newTagName, setNewTagName] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [editingTagValue, setEditingTagValue] = useState("");
  const [newCountyName, setNewCountyName] = useState("");
  const [editingCounty, setEditingCounty] = useState<string | null>(null);
  const [editingCountyValue, setEditingCountyValue] = useState("");
  const [newJobTypeName, setNewJobTypeName] = useState("");
  const [editingJobType, setEditingJobType] = useState<string | null>(null);
  const [editingJobTypeValue, setEditingJobTypeValue] = useState("");

  // ── Team / Invite user ──
  // Team list lives in teamStore so the Invite-user page and this table share it.
  const team = useSyncExternalStore(teamStore.subscribe, teamStore.getSnapshot);
  const setTeam = teamStore.set;
  // Team custom fields (Settings → General → Custom fields → Team): extra columns.
  const teamCfColumns = customFields.team.map((f, i) => ({ f, i })).filter(({ f }) => isFieldOn(f));
  const [teamSearch, setTeamSearch] = useState("");
  const [teamTilesChangedOnly, setTeamTilesChangedOnly] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [teamRowMenu, setTeamRowMenu] = useState<string | null>(null);
  const [permissionRoles, setPermissionRoles] = useState<PermissionRole[]>(defaultPermissionRoles);
  const [newPermissionRole, setNewPermissionRole] = useState("");
  const [rbacRows, setRbacRows] = useState<RbacPermission[]>(defaultRbacPermissions);
  // RPT-2 — per-report access, edited inside the Invite/Edit-user modal.
  // `reportAccess` is the modal's working copy; saved grants live in
  // `memberReportAccess` keyed by the member's email.
  const [reportAccess, setReportAccess] = useState<Record<string, boolean>>(
    () => Object.fromEntries(allReportNames.map(name => [name, true]))
  );
  const [memberReportAccess, setMemberReportAccess] = useState<Record<string, Record<string, boolean>>>({});
  // FR-2b — full RBAC in the Invite/Edit-user modal. `editPerms`/`editPreset`
  // are the modal's working copy; saved states live in `memberPerms` by email.
  const [editPreset, setEditPreset] = useState<PresetId>("employee");
  const [editUserPerms, setEditUserPerms] = useState<PermissionsState>(employeePreset);
  // Home tiles in the app: the role's 4 tiles, with places changed for this person only
  // (homeTilesStore). Working copy here; saved with the modal's Save changes / Send invite.
  const { roles: teamRoles } = useSyncExternalStore(teamRolesStore.subscribe, teamRolesStore.getSnapshot);
  const [tileOverrides, setTileOverrides] = useState<TileOverrides>({});
  const [tileOverrideOn, setTileOverrideOn] = useState(false);
  const [teamTab, setTeamTab] = useState<"users" | "roles" | "devices">("users");
  const [devicesMember, setDevicesMember] = useState("all");
  const [memberPerms, setMemberPerms] = useState<Record<string, { preset: PresetId; perms: PermissionsState }>>({});
  const [modalCustomPresets, setModalCustomPresets] = useState<CustomPreset[]>(() =>
    loadCustomPresets().map(cp => ({ ...cp, permissions: ensureItemsPerm(cp.permissions) })),
  );
  useEffect(() => { saveCustomPresets(modalCustomPresets); }, [modalCustomPresets]);
  const emptyInvite = { name: "", email: "", role: "Employee" as AppRole, rate: "", customFields: {} as CfValues };
  const [invite, setInvite] = useState(emptyInvite);
  // When set, the invite modal is in "edit existing member" mode (keyed by the
  // member's original email). Null = inviting a brand-new user.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  // ── Login security & 2FA ──
  const [tempPasswordLink, setTempPasswordLink] = useState(true);
  const [forceChangeOnLogin, setForceChangeOnLogin] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [twoFactorMethod, setTwoFactorMethod] = useState<"email" | "phone" | "either">("either");
  // ── Pay rate type per company default ──
  const [defaultPayType, setDefaultPayType] = useState<"hourly" | "daily" | "salary">("hourly");
  const [payRatesOpen, setPayRatesOpen] = useState(false);

  // ── Jobs Preferences ──
  // Client signatures on jobs (9355 / 8932): the two switches and the notes the
  // client agrees to live in jobSignSettingsStore — the job page, the status
  // checks and the client's /j/:token page read them from there.
  const jobSign = useSyncExternalStore(jobSignSettingsStore.subscribe, jobSignSettingsStore.getSnapshot);
  const requireSigBeforeStart = jobSign.requireBeforeStart;
  const requireSigOnComplete = jobSign.requireOnCompletion;
  const setRequireSigBeforeStart = (v: boolean) => jobSignSettingsStore.update({ requireBeforeStart: v });
  const setRequireSigOnComplete = (v: boolean) => jobSignSettingsStore.update({ requireOnCompletion: v });
  const jobNotes = jobSign.notes;
  const setJobNotes = (notes: typeof jobSign.notes) => jobSignSettingsStore.update({ notes });
  // Job statuses — MVP starts with three core; additional ones can be added
  type JobStatus = { id: string; label: string; color: string; bg: string; icon: string; core?: boolean };
  // Eight built-in system statuses (W-03 / M3-2); En Route is the fourth.
  // Previously: six built-in (Figma 254:21177); Dispatched shipped as a
  // removable custom status.
  const [jobStatuses, setJobStatuses] = useState<JobStatus[]>([
    { id: "unscheduled", label: "Unscheduled", color: "#6B7280", bg: "#F3F4F6", icon: "event_busy",     core: true },
    { id: "scheduled",  label: "Scheduled",   color: "#4A6FA5", bg: "#EBF0F8", icon: "event_note",   core: true },
    { id: "dispatched", label: "Dispatched",  color: "#0891B2", bg: "#CFFAFE", icon: "local_shipping", core: true },
    { id: "enRoute",    label: "En Route",    color: "#0D9488", bg: "#CCFBF1", icon: "directions_car", core: true },
    { id: "inProgress", label: "In Progress", color: "#B45309", bg: "#FEF3C7", icon: "play_circle",  core: true },
    { id: "paused",     label: "Paused",      color: "#475569", bg: "#F1F5F9", icon: "pause_circle", core: true },
    { id: "completed",  label: "Completed",   color: "#15803D", bg: "#DCFCE7", icon: "check_circle", core: true },
    { id: "cancelled",  label: "Cancelled",   color: "#DC2626", bg: "#FEE2E2", icon: "cancel",       core: true },
  ]);
  // Palette for custom statuses
  const STATUS_PALETTE: { color: string; bg: string; icon: string }[] = [
    { color: "#7C3AED", bg: "#EDE9FE", icon: "schedule"          },
    { color: "#DC2626", bg: "#FEE2E2", icon: "cancel"            },
    { color: "#0891B2", bg: "#CFFAFE", icon: "local_shipping"    },
    { color: "#EA580C", bg: "#FFEDD5", icon: "pause_circle"      },
    { color: "#6B7280", bg: "#F3F4F6", icon: "hourglass_empty"   },
    { color: "#0D9488", bg: "#CCFBF1", icon: "near_me"           },
  ];
  const [newStatusLabel, setNewStatusLabel] = useState("");
  const JOB_TYPE_COLORS = [
    { fg: "#DC2626", bg: "rgba(220,38,38,0.12)",  icon: "edit" },
    { fg: "#A856F7", bg: "rgba(168,86,247,0.12)", icon: "edit" },
    { fg: "#4A6FA5", bg: "rgba(74,111,165,0.12)", icon: "edit" },
    { fg: "#16A34A", bg: "rgba(22,163,74,0.12)",  icon: "edit" },
    { fg: "#D97706", bg: "rgba(217,119,6,0.12)",  icon: "edit" },
    { fg: "#0891B2", bg: "rgba(8,145,178,0.12)",  icon: "edit" },
  ];
  const togglePermissionAction = (rowIndex: number, roleLabel: string, action: PermissionAction) => {
    setRbacRows(prev => prev.map((row, i) => (
      i === rowIndex
        ? {
            ...row,
            access: {
              ...row.access,
              [roleLabel]: row.access[roleLabel]?.includes(action)
                ? row.access[roleLabel].filter(item => item !== action)
                : [...(row.access[roleLabel] ?? []), action],
            },
          }
        : row
    )));
  };
  const clearPermissionAccess = (rowIndex: number, roleLabel: string) => {
    setRbacRows(prev => prev.map((row, i) => (
      i === rowIndex ? { ...row, access: { ...row.access, [roleLabel]: [] } } : row
    )));
  };
  const addPermissionRole = () => {
    const label = newPermissionRole.trim();
    if (!label) return;
    if (permissionRoles.some(role => role.label.toLowerCase() === label.toLowerCase())) {
      toast.error("That role already exists");
      return;
    }
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "role";
    const id = `${slug}-${Date.now()}`;
    setPermissionRoles(prev => [...prev, { id, label }]);
    setRbacRows(prev => prev.map(row => ({ ...row, access: { ...row.access, [label]: [] } })));
    setNewPermissionRole("");
  };
  const removePermissionRole = (roleLabel: string) => {
    const role = permissionRoles.find(item => item.label === roleLabel);
    if (!role || role.locked) return;
    setPermissionRoles(prev => prev.filter(item => item.label !== roleLabel));
    setRbacRows(prev => prev.map(row => {
      const { [roleLabel]: _removed, ...access } = row.access;
      return { ...row, access };
    }));
    setTeam(prev => prev.map(member => member.role === roleLabel ? { ...member, role: "Employee" } : member));
    setInvite(prev => prev.role === roleLabel ? { ...prev, role: "Employee" } : prev);
  };
  // Users list: a person whose Home tiles differ from his role's gets a mark, so the one
  // changed person stands out among many in the same role (Marek, 03.12).
  const tileOverridesAll = useSyncExternalStore(homeTilesStore.subscribe, homeTilesStore.getSnapshot);
  const tilesChangedFor = (email: string, roleName: string) => {
    const own = tileOverridesAll[email.trim().toLowerCase()];
    if (!own || !Object.keys(own).length) return false;
    const role = teamRoles.find(r => r.name.toLowerCase() === roleName.toLowerCase());
    const base = normalizeTiles(role?.perms.mobileApp?.homeTiles, defaultTilesForRole(roleName));
    return effectiveTiles(base, own).some((t, i) => t !== base[i]);
  };
  const tilesChangedCount = team.filter(m => tilesChangedFor(m.email, m.role)).length;
  const filteredTeam = team.filter(m => {
    if (teamTilesChangedOnly && !tilesChangedFor(m.email, m.role)) return false;
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.username.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.role.toLowerCase().includes(q)
    );
  });
  const permissionGroups = rbacRows.reduce<Record<string, Array<{ row: RbacPermission; index: number }>>>((groups, row, index) => {
    groups[row.area] = [...(groups[row.area] ?? []), { row, index }];
    return groups;
  }, {});
  const closeInvite = () => { setInvite(emptyInvite); setEditingKey(null); setInviteOpen(false); setTileOverrides({}); setTileOverrideOn(false); };
  // The invited / edited person's role, for its Home tiles and the Role list.
  const inviteRole = teamRoles.find(r => r.name.toLowerCase() === invite.role.toLowerCase());
  const inviteRoleTiles = normalizeTiles(inviteRole?.perms.mobileApp?.homeTiles, defaultTilesForRole(invite.role));
  const inviteUsesApp = inviteRole?.perms.mobileApp?.enabled ?? true;
  const roleOptions = [...teamRoles.map(r => r.name), ...(teamRoles.some(r => r.name.toLowerCase() === invite.role.toLowerCase()) ? [] : [invite.role])];
  const setPersonTile = (place: number, tile: number | null) => {
    const next = { ...tileOverrides };
    if (tile === inviteRoleTiles[place]) delete next[String(place + 1)];
    else next[String(place + 1)] = tile;
    // A person has 1 to 4 tiles.
    if (tileCount(effectiveTiles(inviteRoleTiles, next)) === 0) { toast.error("Keep at least 1 tile"); return; }
    setTileOverrides(next);
  };
  const resetPersonTile = (place: number) => {
    const { [String(place + 1)]: _gone, ...rest } = tileOverrides;
    if (tileCount(effectiveTiles(inviteRoleTiles, rest)) === 0) { toast.error("Keep at least 1 tile"); return; }
    setTileOverrides(rest);
  };
  const editMember = (member: { name: string; email: string; role: AppRole; rate: string; customFields?: CfValues }) => {
    setEditingKey(member.email);
    setInvite({ name: member.name, email: member.email, role: member.role, rate: member.rate, customFields: member.customFields ?? {} });
    setReportAccess(memberReportAccess[member.email] ?? Object.fromEntries(allReportNames.map(name => [name, true])));
    // Seed RBAC from the saved per-member state, else default by role.
    const saved = memberPerms[member.email];
    if (saved) { setEditPreset(saved.preset); setEditUserPerms(ensureItemsPerm(saved.perms)); }
    else {
      // Start from the role's permissions (Manage team → Roles), else the built-in preset.
      const role = teamRolesStore.byName(member.role);
      const d = presetForRole(member.role);
      setEditPreset(d.preset); setEditUserPerms(role ? role.perms : d.perms);
    }
    const own = homeTilesStore.of(member.email);
    setTileOverrides(own); setTileOverrideOn(Object.keys(own).length > 0);
    setInviteOpen(true);
  };
  const submitInvite = () => {
    if (!invite.name.trim() || !invite.email.trim()) {
      toast.error("Name and email are required");
      return;
    }
    const rate = invite.rate.trim() ? (invite.rate.includes("/") ? invite.rate : `$${invite.rate}/hr`) : "$0/hr";
    // Persist the modal's report-access grants under the member's (new) email.
    setMemberReportAccess(prev => {
      const next = { ...prev };
      if (editingKey && editingKey !== invite.email.trim()) delete next[editingKey];
      next[invite.email.trim()] = reportAccess;
      return next;
    });
    // Persist the RBAC state the same way (FR-2b).
    setMemberPerms(prev => {
      const next = { ...prev };
      if (editingKey && editingKey !== invite.email.trim()) delete next[editingKey];
      next[invite.email.trim()] = { preset: editPreset, perms: editUserPerms };
      return next;
    });
    // Home tiles changed for this person only (none = he follows his role).
    homeTilesStore.set(invite.email.trim(), tileOverrideOn ? tileOverrides : {}, editingKey ?? undefined);
    if (editingKey) {
      // Edit existing member — update by original email, preserving username/phone/status.
      setTeam(prev => prev.map(m => m.email === editingKey
        ? { ...m, name: invite.name.trim(), email: invite.email.trim(), role: invite.role, rate, customFields: invite.customFields }
        : m));
      toast.success(`${invite.name.trim()} updated`);
    } else {
      setTeam(prev => [
        ...prev,
        {
          name: invite.name.trim(),
          username: invite.email.trim().split("@")[0] || invite.name.trim().toLowerCase().replace(/\s+/g, "."),
          phone: "",
          email: invite.email.trim(),
          role: invite.role,
          rate,
          status: "Invited",
          customFields: invite.customFields,
        },
      ]);
      toast.success(`Invitation sent to ${invite.email}`);
    }
    closeInvite();
  };
  const [cfEntity, setCfEntity] = useState<CfEntity>("clients");
  const [companyInfoTab, setCompanyInfoTab] = useState<"profile" | "branding">("profile");
  // ── Company info: validation + dirty-state ──
  const [companyNameDraft, setCompanyNameDraft] = useState(companyName);
  const [companyEmailDraft, setCompanyEmailDraft] = useState("office@omega-home.com");
  const [companyEmailSaved, setCompanyEmailSaved] = useState("office@omega-home.com");
  const [companyInfoErrors, setCompanyInfoErrors] = useState<{ name?: string; email?: string }>({});
  // Keep the draft in sync if the store changes from another tab/page.
  useEffect(() => { setCompanyNameDraft(companyName); }, [companyName]);
  const companyInfoDirty =
    companyNameDraft.trim() !== companyName.trim() ||
    companyEmailDraft.trim() !== companyEmailSaved.trim();
  const handleCompanyInfoSave = () => {
    const errs: { name?: string; email?: string } = {};
    const trimmedName = companyNameDraft.trim();
    const trimmedEmail = companyEmailDraft.trim();
    if (!trimmedName) errs.name = "Company name is required";
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = "Enter a valid email address";
    }
    setCompanyInfoErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error("Please fix the highlighted fields");
      return;
    }
    if (!companyInfoDirty) {
      toast.message("No changes to save");
      return;
    }
    companyStore.setCompanyName(trimmedName);
    setCompanyEmailSaved(trimmedEmail);
    // Saving company info counts as finishing onboarding (AUTH-3): clears the
    // "Finish setup" bell item + banner for users who skipped Company Setup.
    setupStore.markComplete();
    toast.success("Company info saved");
  };
  const [brandPrimary, setBrandPrimary] = useState(() => getStoredBrandTheme().primary);
  const [brandAccent, setBrandAccent] = useState(() => getStoredBrandTheme().accent);
  // Empty string = no custom navigation colour, so it follows the brand colour.
  const [brandSidebar, setBrandSidebar] = useState(() => getStoredBrandTheme().sidebar ?? "");
  const [brandLogoPreview, setBrandLogoPreview] = useState(() => getStoredBrandLogo());
  const [resetBrandDialogOpen, setResetBrandDialogOpen] = useState(false);

  // Brand colours repaint the whole app (buttons, links, page background,
  // navigation), so every edit applies live — there is nothing to "save".
  const brandTheme: BrandTheme = {
    primary: brandPrimary,
    accent: brandAccent,
    ...(brandSidebar ? { sidebar: brandSidebar } : {}),
  };
  const brandSidebarColor = getSidebarColor(brandTheme);
  const updateBrandTheme = (patch: Partial<BrandTheme>) => {
    const next: BrandTheme = { ...brandTheme, ...patch };
    if (patch.primary !== undefined) setBrandPrimary(patch.primary);
    if (patch.accent !== undefined) setBrandAccent(patch.accent);
    if (patch.sidebar !== undefined) setBrandSidebar(patch.sidebar ?? "");
    applyBrandTheme(next);
  };
  const applyBrandPreset = (preset: (typeof BRAND_PRESETS)[number]) => {
    setBrandPrimary(preset.theme.primary);
    setBrandAccent(preset.theme.accent);
    setBrandSidebar(preset.theme.sidebar ?? "");
    applyBrandTheme(preset.theme);
    toast.success(`${preset.name} colors applied`);
  };
  const isPresetActive = (preset: (typeof BRAND_PRESETS)[number]) =>
    preset.theme.primary.toUpperCase() === brandPrimary.toUpperCase() &&
    preset.theme.accent.toUpperCase() === brandAccent.toUpperCase() &&
    getSidebarColor(preset.theme).toUpperCase() === brandSidebarColor.toUpperCase();
  const [companyAbout, setCompanyAbout] = useState(() => readStoredText(COMPANY_ABOUT_STORAGE_KEY, DEFAULT_COMPANY_ABOUT));
  const [socialLinks, setSocialLinks] = useState(() => readStoredSocialLinks());
  // Legal docs (Terms / Policies / Privacy) are persisted in termsStore so the
  // configuration survives refresh AND feeds the estimate/invoice T&C banner.
  const [tcFile, setTcFile] = useState<string | null>(() => termsStore.getSnapshot().terms.fileName);
  const [policiesFile, setPoliciesFile] = useState<string | null>(() => termsStore.getSnapshot().policies.fileName);
  const [privacyFile, setPrivacyFile] = useState<string | null>(() => termsStore.getSnapshot().privacy.fileName);
  type LegalDocId = "terms" | "policies" | "privacy";
  type LegalMode = "file" | "text";
  const [industry, setIndustry] = useState("Other");
  const [legalModes, setLegalModes] = useState<Record<LegalDocId, LegalMode>>(() => {
    const s = termsStore.getSnapshot();
    return { terms: s.terms.mode, policies: s.policies.mode, privacy: s.privacy.mode };
  });
  const [legalText, setLegalText] = useState<Record<LegalDocId, string>>(() => {
    const s = termsStore.getSnapshot();
    return { terms: s.terms.text, policies: s.policies.text, privacy: s.privacy.text };
  });
  // Persist legal-doc edits to the store (live) so they flow to estimates/invoices.
  useEffect(() => {
    termsStore.set({
      terms: { mode: legalModes.terms, text: legalText.terms, fileName: tcFile, fileData: null },
      policies: { mode: legalModes.policies, text: legalText.policies, fileName: policiesFile, fileData: null },
      privacy: { mode: legalModes.privacy, text: legalText.privacy, fileName: privacyFile, fileData: null },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legalModes, legalText, tcFile, policiesFile, privacyFile]);
  const [pendingLegalMode, setPendingLegalMode] = useState<{ id: LegalDocId; mode: LegalMode } | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const legalFiles: Record<LegalDocId, string | null> = {
    terms: tcFile,
    policies: policiesFile,
    privacy: privacyFile,
  };
  const legalFileSetters: Record<LegalDocId, (value: string | null) => void> = {
    terms: setTcFile,
    policies: setPoliciesFile,
    privacy: setPrivacyFile,
  };

  const requestLegalMode = (id: LegalDocId, mode: LegalMode) => {
    if (legalModes[id] === mode) return;
    const hasFile = Boolean(legalFiles[id]);
    const hasText = legalText[id].trim().length > 0;
    if ((legalModes[id] === "file" && hasFile) || (legalModes[id] === "text" && hasText)) {
      setPendingLegalMode({ id, mode });
      return;
    }
    setLegalModes(prev => ({ ...prev, [id]: mode }));
  };

  const confirmLegalMode = () => {
    if (!pendingLegalMode) return;
    const { id, mode } = pendingLegalMode;
    if (mode === "text") legalFileSetters[id](null);
    else setLegalText(prev => ({ ...prev, [id]: "" }));
    setLegalModes(prev => ({ ...prev, [id]: mode }));
    setPendingLegalMode(null);
  };

  useEffect(() => {
    const section = searchParams.get("section") as SettingsSection | null;
    setActiveSection(section ? normalizeSection(section) : "companyInfo");
  }, [searchParams]);

  // Auto-expand the nav group that contains the currently active section so the
  // user can see where they are after navigating in (otherwise the active item
  // would be hidden inside a collapsed accordion).
  useEffect(() => {
    if (activeSection === "home") return;
    const owning = navGroups.find(g => g.items.some(i => i.id === activeSection));
    if (owning) {
      setExpandedGroups(prev => (prev.has(owning.title) ? prev : new Set(prev).add(owning.title)));
    }
  }, [activeSection]);

  useEffect(() => {
    if (!location.hash) return;
    // setTimeout (not rAF — rAF never fires in throttled/background tabs) and
    // retry briefly: on cross-page navigation the target card renders a tick
    // after the section switches.
    const id = location.hash.slice(1);
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tryScroll = () => {
      const el = document.getElementById(id);
      if (el) {
        // "auto" (instant), not "smooth" — smooth scrolling is rAF-driven and
        // stalls in throttled/background tabs; for a cross-page deep link the
        // instant jump is also the expected UX.
        el.scrollIntoView({ block: "start" });
      } else if (++attempts < 10) {
        timer = setTimeout(tryScroll, 50);
      }
    };
    timer = setTimeout(tryScroll, 50);
    return () => clearTimeout(timer);
  }, [activeSection, location.hash]);

  const filteredNavGroups = navGroups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return `${group.title} ${item.label} ${item.description ?? ""}`.toLowerCase().includes(q);
    }),
  })).filter(group => group.items.length > 0);

  const navItemClass = (section: SettingsSection) => (
    `w-full rounded-lg px-6 py-2 text-left transition-colors ${
      activeSection === section
        ? "bg-[#F0F4FB] text-[#4A6FA5]"
        : "text-[#546478] hover:bg-[#F5F7FA] hover:text-[#1A2332]"
    }`
  );

  const addSource = () => {
    if (!newSourceName.trim()) return;
    marketingSourcesStore.addSource(newSourceName);
    setNewSourceName("");
    toast.success("Source added");
  };

  const addTag = () => {
    if (!newTagName.trim()) return;
    tagsStore.addTag(newTagName);
    setNewTagName("");
    toast.success("Tag added");
  };

  const addCounty = () => {
    if (!newCountyName.trim()) return;
    countiesStore.addCounty(newCountyName);
    setNewCountyName("");
    toast.success("County added");
  };

  const addRelationship = () => {
    const trimmed = newRelationshipName.trim();
    if (!trimmed) return;
    if (relationships.includes(trimmed)) {
      toast.error("Relationship already exists");
      return;
    }
    relationshipsStore.addRelationship(trimmed);
    setNewRelationshipName("");
    toast.success("Relationship added");
  };

  const addJobType = () => {
    if (!newJobTypeName.trim()) return;
    jobTypesStore.addJobType(newJobTypeName);
    setNewJobTypeName("");
    toast.success("Job type added");
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) return;

    const supportedTypes = ["image/svg+xml", "image/png", "image/jpeg", "image/gif"];
    if (!supportedTypes.includes(file.type)) {
      toast.error("Upload an SVG, PNG, JPG or GIF logo");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Logo must be under 3 MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      setBrandLogo(dataUrl);
      setBrandLogoPreview(dataUrl);
      toast.success("Logo applied");
    };
    reader.onerror = () => toast.error("Logo upload failed");
    reader.readAsDataURL(file);
  };

  const updateSocialLink = (key: keyof typeof DEFAULT_SOCIAL_LINKS, value: string) => {
    setSocialLinks(prev => ({ ...prev, [key]: value }));
  };

  const isValidSocialUrl = (value: string) => {
    if (!value.trim()) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const handleCompanyProfileSave = () => {
    const invalid = Object.entries(socialLinks).find(([, value]) => !isValidSocialUrl(value));
    if (invalid) {
      toast.error(`${invalid[0][0].toUpperCase()}${invalid[0].slice(1)} must be a valid URL`);
      return;
    }
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(COMPANY_ABOUT_STORAGE_KEY, companyAbout);
      localStorage.setItem(SOCIAL_LINKS_STORAGE_KEY, JSON.stringify(socialLinks));
    }
    toast.success("Changes saved");
  };

  return (
    <div className="flex h-full bg-[#F5F7FA]" style={{ height: "calc(100vh - 64px)" }}>
      <aside className="flex w-[300px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white px-4 py-6">
        <div className="pb-4">
          <div className="relative">
            <span className="material-icons absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9AA3AF]" style={{ fontSize: "16px" }}>search</span>
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="h-9 border-[#E5E7EB] bg-white pl-8 text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto">
          {filteredNavGroups.map(group => {
            // When the user is searching, force-expand so matches are visible.
            const isSearching = searchQuery.trim().length > 0;
            const expanded = isSearching || expandedGroups.has(group.title);
            return (
              <div key={group.title} className="mb-3">
                <button
                  type="button"
                  onClick={() => toggleGroupExpanded(group.title)}
                  className="mb-1 flex h-8 w-full items-center gap-2 px-0 text-[14px] text-[#1A2332] hover:text-[#4A6FA5] transition-colors"
                  style={{ fontWeight: 600 }}
                  aria-expanded={expanded}
                >
                  <span className="material-icons" style={{ fontSize: "16px" }}>{group.icon}</span>
                  <span className="flex-1 text-left">{group.title}</span>
                  <span
                    className="material-icons text-[#9CA3AF] transition-transform"
                    style={{ fontSize: "16px", transform: expanded ? "rotate(0deg)" : "rotate(-90deg)" }}
                  >
                    expand_more
                  </span>
                </button>
                {expanded && (
                  <div className="space-y-1">
                    {group.items.map(item => (
                      <button key={item.id} onClick={() => setActiveSection(item.id)} className={navItemClass(item.id)}>
                        <div className="text-[14px]" style={{ fontWeight: activeSection === item.id ? 500 : 500 }}>{item.label}</div>
                        {item.description && <div className="mt-1 truncate text-[12px] leading-4 text-[#6B7280]">{item.description}</div>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className={`w-full px-4 py-6 ${activeSection === "reportCards" ? "max-w-none" : "max-w-[900px]"}`}>
          {activeSection === "companyInfo" && (
            <>
              <SectionHeader title="Company info" />
              <div className="space-y-4">
                <SectionCard title="Company info" description="Core business information shown on documents, emails, and customer-facing records.">
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Company name">
                      <Input
                        value={companyNameDraft}
                        onChange={e => { setCompanyNameDraft(e.target.value); if (companyInfoErrors.name) setCompanyInfoErrors({ ...companyInfoErrors, name: undefined }); }}
                        className={`h-9 ${companyInfoErrors.name ? "border-[#DC2626] focus-visible:border-[#DC2626] focus-visible:ring-[#DC2626]/30" : "border-[#D8DEE8]"}`}
                        aria-invalid={!!companyInfoErrors.name}
                      />
                      {companyInfoErrors.name && (
                        <span className="mt-1 block text-[12px] text-[#DC2626]">{companyInfoErrors.name}</span>
                      )}
                    </Field>
                    <Field label="Legal entity name"><Input defaultValue="Omega Home Services" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Business owner name"><Input defaultValue="Peter Novak" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Address"><Input defaultValue="123 Main Street, Suite 100, Tampa, FL 33606" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Phone number"><Input defaultValue="(813) 286-7572" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Website"><Input defaultValue="https://omega-home.com" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Email">
                      <Input
                        type="email"
                        value={companyEmailDraft}
                        onChange={e => { setCompanyEmailDraft(e.target.value); if (companyInfoErrors.email) setCompanyInfoErrors({ ...companyInfoErrors, email: undefined }); }}
                        className={`h-9 ${companyInfoErrors.email ? "border-[#DC2626] focus-visible:border-[#DC2626] focus-visible:ring-[#DC2626]/30" : "border-[#D8DEE8]"}`}
                        aria-invalid={!!companyInfoErrors.email}
                      />
                      {companyInfoErrors.email && (
                        <span className="mt-1 block text-[12px] text-[#DC2626]">{companyInfoErrors.email}</span>
                      )}
                    </Field>
                    <Field label="EIN / tax ID"><Input defaultValue="12-3456789" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="License number"><Input defaultValue="LIC-2486-FL" className="h-9 border-[#D8DEE8]" /></Field>
                  </div>
                </SectionCard>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    disabled={!companyInfoDirty}
                    className="bg-[#4A6FA5] hover:bg-[#3d5a85] text-white h-9 px-4 disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ fontWeight: 500 }}
                    onClick={handleCompanyInfoSave}
                  >
                    Save changes
                  </Button>
                </div>
              </div>
            </>
          )}

          {activeSection === "companyProfile" && (
            <>
              <SectionHeader
                title="Company profile"
                action={
                  <Button
                    className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4 text-[13px]"
                    style={{ fontWeight: 600 }}
                    onClick={handleCompanyProfileSave}
                  >
                    Save changes
                  </Button>
                }
              />
              <div className="space-y-4">

                <SectionCard
                  id="branding"
                  title="Brand assets"
                  description="Your company branding is shown in Client Hub, email messages, and on all PDFs."
                  headerAction={
                    <Button
                      variant="outline"
                      className="h-8 rounded-lg border-[#D8DEE8] px-3 text-[12px] text-[#546478] hover:bg-[#F5F7FA]"
                      style={{ fontWeight: 600 }}
                      onClick={() => setResetBrandDialogOpen(true)}
                    >
                      Reset to default
                    </Button>
                  }
                >
                  {/* Ready-made palettes. Picking one repaints the app straight
                      away so the choice can be judged on the real screens. */}
                  <div className="mb-5">
                    <div className="mb-2.5 text-[13px] text-[#7A8799]" style={{ fontWeight: 600 }}>Color theme</div>
                    <div className="flex flex-wrap gap-2">
                      {BRAND_PRESETS.map(preset => {
                        const active = isPresetActive(preset);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => applyBrandPreset(preset)}
                            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${active ? "border-[#4A6FA5] bg-[#EBF0F8]" : "border-[#E5E7EB] hover:border-[#C8D5E8]"}`}
                          >
                            <span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-black/10">
                              <span className="h-full w-1/2" style={{ backgroundColor: preset.theme.primary }} />
                              <span className="h-full w-1/2" style={{ backgroundColor: getSidebarColor(preset.theme) }} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>{preset.name}</span>
                              <span className="block text-[11px] text-[#9AA3AF]">{preset.description}</span>
                            </span>
                            {active && <span className="material-icons ml-1 text-[#4A6FA5]" style={{ fontSize: "18px" }}>check_circle</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-[#E1E6EF]">

                    {/* Brand Colors */}
                    <div className="pr-6">
                      <div className="mb-3 text-[13px] text-[#7A8799]" style={{ fontWeight: 600 }}>Brand colors</div>
                      <div className="space-y-3">
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5E7EB] px-3 py-2.5 hover:border-[#C8D5E8]">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg" style={{ backgroundColor: brandPrimary }}>
                            <input
                              type="color"
                              value={/^#[0-9a-f]{6}$/i.test(brandPrimary) ? brandPrimary : "#4A6FA5"}
                              onChange={e => updateBrandTheme({ primary: e.target.value })}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                          </div>
                          <div>
                            <div className="text-[11px] text-[#9AA3AF]" style={{ fontWeight: 600 }}>Main brand color</div>
                            <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 700 }}>{brandPrimary.toUpperCase()}</div>
                          </div>
                          <span className="material-icons ml-auto text-[#C8D5E8] hover:text-[#546478]" style={{ fontSize: "16px" }}>edit</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5E7EB] px-3 py-2.5 hover:border-[#C8D5E8]">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg" style={{ backgroundColor: brandAccent }}>
                            <input
                              type="color"
                              value={/^#[0-9a-f]{6}$/i.test(brandAccent) ? brandAccent : "#F97316"}
                              onChange={e => updateBrandTheme({ accent: e.target.value })}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                          </div>
                          <div>
                            <div className="text-[11px] text-[#9AA3AF]" style={{ fontWeight: 600 }}>Accent color</div>
                            <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 700 }}>{brandAccent.toUpperCase()}</div>
                          </div>
                          <span className="material-icons ml-auto text-[#C8D5E8] hover:text-[#546478]" style={{ fontSize: "16px" }}>edit</span>
                        </label>
                        {/* A warm or light brand colour cannot simply be darkened
                            into a navigation bar, so it can be set on its own. */}
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5E7EB] px-3 py-2.5 hover:border-[#C8D5E8]">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg" style={{ backgroundColor: brandSidebarColor }}>
                            <input
                              type="color"
                              value={brandSidebarColor}
                              onChange={e => updateBrandTheme({ sidebar: e.target.value })}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                          </div>
                          <div>
                            <div className="text-[11px] text-[#9AA3AF]" style={{ fontWeight: 600 }}>Navigation bar</div>
                            <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 700 }}>{brandSidebarColor.toUpperCase()}</div>
                          </div>
                          {brandSidebar ? (
                            <button
                              type="button"
                              title="Match brand color"
                              aria-label="Match brand color"
                              className="ml-auto shrink-0 text-[#C8D5E8] hover:text-[#546478]"
                              onClick={e => { e.preventDefault(); updateBrandTheme({ sidebar: "" }); }}
                            >
                              <span className="material-icons" style={{ fontSize: "16px" }}>undo</span>
                            </button>
                          ) : (
                            <span className="material-icons ml-auto text-[#C8D5E8] hover:text-[#546478]" style={{ fontSize: "16px" }}>edit</span>
                          )}
                        </label>
                      </div>
                    </div>

                    {/* Logo */}
                    <div className="pl-6">
                      <div className="mb-3 text-[13px] text-[#7A8799]" style={{ fontWeight: 600 }}>Logo</div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={e => handleLogoUpload(e.target.files?.[0])}
                      />
                      {brandLogoPreview ? (
                        <div
                          className="group flex h-[130px] cursor-pointer flex-col items-center justify-center rounded-xl border border-[#E5E7EB] bg-white transition-colors hover:border-[#C8D5E8]"
                          onClick={() => logoInputRef.current?.click()}
                          onDragOver={e => e.preventDefault()}
                          onDrop={e => {
                            e.preventDefault();
                            handleLogoUpload(e.dataTransfer.files?.[0]);
                          }}
                        >
                          <img src={brandLogoPreview} alt="Company logo" className="max-h-[110px] max-w-full object-contain p-3" />
                        </div>
                      ) : (
                        <FileUploadDropzone
                          accept=".svg,.png,.jpg,.jpeg,.gif"
                          hint="SVG, PNG, JPG or GIF (max. 3MB)"
                          onFilesSelected={(files) => handleLogoUpload(files[0])}
                        />
                      )}
                      {brandLogoPreview && (
                        <div className="mt-3 flex gap-2">
                          <Button
                            variant="outline"
                            className="h-8 rounded-lg border-[#C8D5E8] px-4 text-[12px] text-[#4A6FA5] hover:bg-[#EBF3FF]"
                            style={{ fontWeight: 700 }}
                            onClick={() => logoInputRef.current?.click()}
                          >
                            Change logo
                          </Button>
                          <Button
                            variant="outline"
                            className="h-8 rounded-lg border-[#FECACA] px-3 text-[12px] text-[#DC2626] hover:bg-[#FEF2F2]"
                            style={{ fontWeight: 600 }}
                            onClick={() => {
                              resetBrandLogo();
                              setBrandLogoPreview("");
                              if (logoInputRef.current) logoInputRef.current.value = "";
                              toast.success("Logo removed");
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      )}
                    </div>

                  </div>
                </SectionCard>

                <SectionCard title="About" description="A short note about your business, visible to your team.">
                  <textarea
                    value={companyAbout}
                    onChange={e => setCompanyAbout(e.target.value)}
                    className="min-h-[90px] w-full rounded-lg border border-[#D8DEE8] bg-white px-3 py-2 text-[14px] leading-5 text-[#1A2332] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20"
                  />
                </SectionCard>

                <SectionCard title="Social network links" description="Links shown on your Client Hub and customer-facing pages.">
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Facebook"><Input value={socialLinks.facebook} onChange={e => updateSocialLink("facebook", e.target.value)} placeholder="https://facebook.com/your-page" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Instagram"><Input value={socialLinks.instagram} onChange={e => updateSocialLink("instagram", e.target.value)} placeholder="https://instagram.com/your-page" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="LinkedIn"><Input value={socialLinks.linkedin} onChange={e => updateSocialLink("linkedin", e.target.value)} placeholder="https://linkedin.com/company/your-page" className="h-9 border-[#D8DEE8]" /></Field>
                    <Field label="Website"><Input value={socialLinks.website} onChange={e => updateSocialLink("website", e.target.value)} placeholder="https://omega-home.com" className="h-9 border-[#D8DEE8]" /></Field>
                  </div>
                </SectionCard>

                {/* Company-level notification defaults (FR-13.3/13.5) — users
                    override these per person in Profile → Notifications. The
                    event catalog is shared so both lists stay in step. */}
                <CompanyNotificationsCard />

                <TaxSettingsCard />


                <RegionalSettingsCard />
                <BusinessHoursCard
                  footer={
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => toast.info("Changes discarded")}
                        className="border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5] h-10 px-6"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={handleCompanyProfileSave}
                        className="bg-[#4A6FA5] hover:bg-[#3d5a85] text-white h-10 px-6"
                        style={{ fontWeight: 600 }}
                      >
                        Save changes
                      </Button>
                    </>
                  }
                />

              </div>
            </>
          )}

          {activeSection === "team" && (
            <div className="flex flex-col gap-4" onClick={() => setTeamRowMenu(null)}>

              {/* Page header */}
              <div className="flex items-center justify-between gap-3 py-2">
                <h2 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>Manage team</h2>
                <button
                  type="button"
                  disabled
                  className="h-9 px-4 rounded-lg bg-[#4A6FA5] text-white text-[14px] opacity-50 cursor-not-allowed"
                  style={{ fontWeight: 500 }}
                >
                  Save changes
                </button>
              </div>

              {/* Users / Roles (M1-19) / Devices */}
              <div className="flex gap-1 rounded-lg bg-[#EDF0F5] p-1 self-start">
                {(["users", "roles", "devices"] as const).map(t => (
                  <button key={t} type="button" onClick={() => { setTeamTab(t); if (t === "devices") setDevicesMember("all"); }}
                    className={`h-8 rounded-md px-4 text-[14px] transition-colors ${teamTab === t ? "bg-white text-[#1A2332] shadow-sm" : "text-[#546478] hover:text-[#1A2332]"}`}
                    style={{ fontWeight: 500 }}>
                    {t === "users" ? "Users" : t === "roles" ? "Roles" : "Devices"}
                  </button>
                ))}
              </div>

              {teamTab === "devices" && (
                <TeamDevicesPage team={team} member={devicesMember} onMemberChange={setDevicesMember} />
              )}

              {teamTab === "roles" && (
                <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
                  <TeamRolesPanel />
                </div>
              )}

              {/* Users table card */}
              {teamTab === "users" && (
              <div className="flex flex-col rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
                {/* Toolbar */}
                <div className="flex items-center justify-between gap-3 px-3 py-3 bg-white">
                  <div className="relative w-[300px]">
                    <span className="material-icons absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none" style={{ fontSize: "16px" }}>search</span>
                    <input
                      placeholder="Search users"
                      value={teamSearch}
                      onChange={e => setTeamSearch(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pl-8 pr-3 text-[14px] text-[#1A2332] placeholder:text-[#6B7280] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                    />
                  </div>
                  <button
                    type="button"
                    aria-pressed={teamTilesChangedOnly}
                    onClick={() => setTeamTilesChangedOnly(v => !v)}
                    title="Show only people whose Home tiles differ from their role's"
                    className={`h-9 px-3 flex items-center gap-1.5 rounded-lg border text-[14px] transition-colors shrink-0 ${teamTilesChangedOnly ? "border-[#D97706] bg-[#FEF3E2] text-[#8A6114]" : "border-[#E5E7EB] bg-white text-[#1A2332] hover:bg-[#F5F7FA]"}`}
                    style={{ fontWeight: 500 }}
                  >
                    <span className="material-icons text-[#D97706]" style={{ fontSize: "16px" }}>error_outline</span>
                    Changed from role default
                    <span className="ml-0.5 rounded-full bg-[#F3F4F6] px-1.5 text-[12px] text-[#546478]">{tilesChangedCount}</span>
                    {teamTilesChangedOnly && <span className="material-icons" style={{ fontSize: "15px" }}>close</span>}
                  </button>
                  <div className="flex-1" />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setPayRatesOpen(true); }}
                      className="h-9 px-4 flex items-center rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F7FA] text-[14px] text-[#1A2332] transition-colors shrink-0"
                      style={{ fontWeight: 500 }}
                    >
                      Pay rates settings
                    </button>
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); navigate("/settings/team/new"); }}
                      className="h-9 px-4 flex items-center gap-2 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors shrink-0"
                      style={{ fontWeight: 500 }}
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                        <circle cx="8" cy="8" r="6.67" stroke="currentColor" strokeWidth="1.2"/>
                        <path d="M5.33 8h5.34M8 5.33v5.34" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                      </svg>
                      Invite user
                    </button>
                  </div>
                </div>

                {/* Table */}
                <table className="w-full">
                  <thead>
                    <tr className="bg-[#F5F7FA] border-b border-[#E5E7EB]">
                      {["Full Name", "User Name", "Phone", "Email", "Role", ...teamCfColumns.map(({ f }) => f.label)].map((h, i) => (
                        <th
                          key={i}
                          className="px-2 text-left text-[14px] text-[#1A2332]"
                          style={{ fontWeight: 500, height: 40, whiteSpace: "nowrap" }}
                        >
                          {h}
                        </th>
                      ))}
                      <th className="px-2" style={{ height: 40, width: 52 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTeam.length === 0 ? (
                      <tr>
                        <td colSpan={6 + teamCfColumns.length} className="px-4 py-8 text-center text-[13px] text-[#9CA3AF]">
                          {teamTilesChangedOnly && !teamSearch.trim() ? "Nobody's Home tiles differ from their role's." : `No users match "${teamSearch}".`}
                        </td>
                      </tr>
                    ) : filteredTeam.map((member, idx) => {
                      const rowKey = `${member.email}-${idx}`;
                      return (
                        <tr key={rowKey} className="border-b border-[#E5E7EB] last:border-b-0">
                          <td className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }}>
                            <span className="inline-flex items-center gap-1.5">
                              {member.name}
                              {tilesChangedFor(member.email, member.role) && (
                                <span
                                  className="material-icons leading-none text-[#D97706] cursor-help" style={{ fontSize: "16px" }}
                                  title="Home tiles changed from role default"
                                  aria-label="Home tiles changed from role default"
                                >
                                  error_outline
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }}>{member.username}</td>
                          <td className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }}>{member.phone}</td>
                          <td className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }}>{member.email}</td>
                          <td className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }}>{member.role}</td>
                          {teamCfColumns.map(({ f, i }) => {
                            const { text, hint } = formatCustomValue(f, member.customFields?.[String(i)]);
                            return (
                              <td key={`cf-${i}`} className="px-2 text-[14px] text-[#1A2332]" style={{ height: 36 }} title={hint}>
                                {text ?? <span className="text-[#9CA3AF]">—</span>}
                              </td>
                            );
                          })}
                          <td className="px-2 relative" style={{ height: 36, width: 52 }}>
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); setTeamRowMenu(teamRowMenu === rowKey ? null : rowKey); }}
                              className="w-9 h-9 flex items-center justify-center rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors"
                            >
                              <span className="material-icons" style={{ fontSize: "16px" }}>more_vert</span>
                            </button>
                            {teamRowMenu === rowKey && (
                              <div
                                className="absolute right-0 top-9 z-20 w-[140px] rounded-lg border border-[#E5E7EB] bg-white shadow-lg overflow-hidden"
                                onClick={e => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => { setTeamRowMenu(null); editMember(member); }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-[13px] text-[#374151] hover:bg-[#F5F7FA] transition-colors"
                                  style={{ fontWeight: 500 }}
                                >
                                  <span className="material-icons text-[#6B7280]" style={{ fontSize: "16px" }}>edit</span>
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setTeamRowMenu(null); setDevicesMember(member.email); setTeamTab("devices"); }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-[13px] text-[#374151] hover:bg-[#F5F7FA] transition-colors"
                                  style={{ fontWeight: 500 }}
                                >
                                  <span className="material-icons text-[#6B7280]" style={{ fontSize: "16px" }}>smartphone</span>
                                  Devices
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setTeamRowMenu(null); setTeam(prev => prev.map(m => m.email === member.email ? { ...m, status: "Inactive" } : m)); toast.success(`${member.name} deactivated`); }}
                                  className="flex w-full items-center gap-2 px-3 py-2 text-[13px] text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                                  style={{ fontWeight: 500 }}
                                >
                                  <span className="material-icons" style={{ fontSize: "16px" }}>block</span>
                                  Deactivate
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Pagination footer */}
                <div className="flex items-center justify-between gap-3 px-4 py-4 border-t border-[#E5E7EB] bg-white">
                  <div className="flex items-center gap-3 text-[14px] text-[#6B7280]">
                    <span>Rows per page:</span>
                    <div className="relative">
                      <select className="h-9 rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-8 text-[14px] text-[#1A2332] outline-none appearance-none cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
                        <option>5</option>
                        <option>10</option>
                        <option>25</option>
                      </select>
                      <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]" style={{ fontSize: "16px" }}>expand_more</span>
                    </div>
                    <span>1-{filteredTeam.length} of 50</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" disabled className="w-9 h-9 flex items-center justify-center rounded-lg text-[#1A2332] opacity-50">
                      <span className="material-icons" style={{ fontSize: "16px" }}>chevron_left</span>
                    </button>
                    <button type="button" className="w-9 h-9 flex items-center justify-center rounded-lg text-[#1A2332] hover:bg-[#F5F7FA] transition-colors">
                      <span className="material-icons" style={{ fontSize: "16px" }}>chevron_right</span>
                    </button>
                  </div>
                </div>

                {/* Manage Custom Fields inline card */}
                <div className="px-3 pb-3 pt-0 bg-white">
                  <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] p-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Manage Custom Fields in General &gt; Custom Fields</span>
                      <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>All custom fields are configured in one place across Clients, Jobs, Estimates, Invoices, Items and Team.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("general")}
                      className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F7FA] text-[14px] text-[#1A2332] transition-colors shrink-0"
                      style={{ fontWeight: 500 }}
                    >
                      Manage Custom Fields
                    </button>
                  </div>
                </div>
              </div>
              )}

              {/* Invite user modal */}
              {inviteOpen && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
                  onClick={closeInvite}
                >
                  <div
                    className="w-[640px] max-w-[calc(100vw-32px)] bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between shrink-0">
                      <h3 className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>{editingKey ? "Edit user" : "Invite user"}</h3>
                      <button
                        onClick={closeInvite}
                        className="w-8 h-8 flex items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#F5F7FA] hover:text-[#374151] transition-colors"
                      >
                        <span className="material-icons" style={{ fontSize: "20px" }}>close</span>
                      </button>
                    </div>
                    <div className="p-6 flex flex-col gap-4 overflow-y-auto">
                      <div>
                        <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Name</label>
                        <input
                          value={invite.name}
                          onChange={e => setInvite({ ...invite, name: e.target.value })}
                          placeholder="Full name"
                          className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                          autoFocus
                        />
                      </div>
                      <div>
                        <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Email</label>
                        <input
                          type="email"
                          value={invite.email}
                          onChange={e => setInvite({ ...invite, email: e.target.value })}
                          placeholder="name@company.com"
                          className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Role</label>
                          <div className="relative">
                            <select
                              value={invite.role}
                              onChange={e => setInvite({ ...invite, role: e.target.value as AppRole })}
                              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pl-3 pr-8 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)] appearance-none cursor-pointer"
                            >
                              {/* Roles from Manage team → Roles. */}
                              {roleOptions.map(name => (
                                <option key={name} value={name}>{name}</option>
                              ))}
                            </select>
                            <span className="material-icons pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280]" style={{ fontSize: "16px" }}>expand_more</span>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[14px] text-[#1A2332] mb-1" style={{ fontWeight: 500 }}>Pay rate</label>
                          <input
                            value={invite.rate}
                            onChange={e => setInvite({ ...invite, rate: e.target.value })}
                            placeholder="25"
                            className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-[14px] text-[#1A2332] outline-none focus:border-[#4A6FA5] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                          />
                        </div>
                      </div>
                      {/* Team custom fields (Settings → General → Custom fields → Team). */}
                      {teamCfColumns.length > 0 && (
                        <CustomFieldInputs
                          entity="team"
                          idPrefix="edit-user"
                          values={invite.customFields}
                          onChange={(next) => setInvite({ ...invite, customFields: next })}
                        />
                      )}
                      {/* Home tiles in the app: from the role; a place can be changed for this person only. */}
                      <div className="rounded-xl border border-[#E5E7EB] p-4">
                        <h4 className="text-[15px] text-[#1A2332]" style={{ fontWeight: 700 }}>Home tiles</h4>
                        <p className="mt-0.5 mb-3 text-[12px] text-[#6B7280]">The 4 tiles on the app's Home come from the role, {invite.role}.</p>
                        {!inviteUsesApp ? (
                          <p className="text-[13px] text-[#6B7280]">{invite.role} doesn't use the technician app.</p>
                        ) : (
                          <>
                            <label className="mb-3 flex cursor-pointer items-center gap-2 text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>
                              <input
                                type="checkbox"
                                checked={tileOverrideOn}
                                onChange={e => { setTileOverrideOn(e.target.checked); if (!e.target.checked) setTileOverrides({}); }}
                                className="h-4 w-4 accent-[#4A6FA5]"
                              />
                              Override for this person
                            </label>
                            {tileOverrideOn ? (
                              <HomeTilesGrid
                                tiles={effectiveTiles(inviteRoleTiles, tileOverrides)}
                                onChange={setPersonTile}
                                changed={inviteRoleTiles.map((_, i) => String(i + 1) in tileOverrides)}
                                roleTiles={inviteRoleTiles}
                                onReset={resetPersonTile}
                              />
                            ) : (
                              <HomeTilesGrid tiles={inviteRoleTiles} />
                            )}
                            <p className="mt-2 text-[12px] text-[#6B7280]">
                              {TILE_COUNT_HINT}{tileOverrideOn ? " Places you change here are for this person only; the other places follow the role." : ""}
                            </p>
                            <p className="mt-1 text-[12px] text-[#6B7280]">
                              {CATALOG_NOTE}
                            </p>
                          </>
                        )}
                      </div>
                      {/* Permissions (FR-2b) — the same full RBAC editor as the
                          Invite-user page; Report access appears inside it when
                          the Reports permission is on. */}
                      <div className="rounded-xl border border-[#E5E7EB] p-4">
                        <h4 className="text-[15px] text-[#1A2332] mb-4" style={{ fontWeight: 700 }}>Permissions</h4>
                        <PermissionsEditor
                          preset={editPreset}
                          setPreset={setEditPreset}
                          perms={editUserPerms}
                          setPerms={setEditUserPerms}
                          reportAccess={reportAccess}
                          setReportAccess={setReportAccess}
                          customPresets={modalCustomPresets}
                          setCustomPresets={setModalCustomPresets}
                        />
                      </div>
                    </div>
                    <div className="px-6 py-4 border-t border-[#E5E7EB] flex items-center justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={closeInvite}
                        className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F7FA] text-[14px] text-[#374151] transition-colors"
                        style={{ fontWeight: 500 }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={submitInvite}
                        className="h-9 px-4 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors"
                        style={{ fontWeight: 500 }}
                      >
                        {editingKey ? "Save changes" : "Send invite"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Login Security & Password */}
              <div className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
                <div className="flex flex-col gap-1">
                  <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Login Security &amp; Password</span>
                  <span className="text-[14px] leading-5 text-[#6B7280]">How invitations and password resets work for users you add.</span>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] p-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Send temporary password link on invite</span>
                      <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>Owner receives a one-time link by email instead of typing a password manually.</span>
                    </div>
                    <Switch checked={tempPasswordLink} onCheckedChange={setTempPasswordLink} />
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] p-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Require password change on first login</span>
                      <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>User must set their own password after using the temporary link.</span>
                    </div>
                    <Switch checked={forceChangeOnLogin} onCheckedChange={setForceChangeOnLogin} />
                  </div>
                </div>
              </div>

              {/* Two-Factor Authentication */}
              <div className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
                {/* Title + description */}
                <div className="flex flex-col gap-1">
                  <span className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Two-Factor Authentication</span>
                  <span className="text-[14px] leading-5 text-[#6B7280]">Add a second step to login using email or phone code.</span>
                </div>

                {/* Inner bordered item */}
                <div className="flex flex-col gap-4 rounded-lg border border-[#E5E7EB] p-4">
                  {/* Toggle row */}
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-[14px] leading-5 text-[#1A2332]" style={{ fontWeight: 500 }}>Enable 2FA for the workspace</span>
                      <span className="text-[12px] leading-4 text-[#6B7280]" style={{ fontWeight: 500 }}>When on, all users must complete a second step on every new device.</span>
                    </div>
                    <Switch checked={twoFactorEnabled} onCheckedChange={setTwoFactorEnabled} />
                  </div>

                  {/* Horizontal radio options */}
                  {twoFactorEnabled && (
                    <div className="flex gap-4">
                      {([
                        { id: "email",   label: "Email",        desc: "Send 6-digit code to user's email." },
                        { id: "phone",   label: "Phone (SMS)",   desc: "Send code via SMS." },
                        { id: "either",  label: "Either",        desc: "Let the user choose at login." },
                      ] as const).map(opt => {
                        const selected = twoFactorMethod === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTwoFactorMethod(opt.id)}
                            className="flex flex-1 items-start gap-3 rounded-[10px] border p-3 text-left transition-colors"
                            style={{ borderColor: selected ? "#4A6FA5" : "#E5E7EB", background: "#FFFFFF" }}
                          >
                            {/* Square radio */}
                            <span className="mt-[2.5px] shrink-0 relative flex items-center justify-center" style={{ width: 16, height: 16 }}>
                              <span
                                className="absolute inset-0 flex items-center justify-center"
                                style={{
                                  border: `1px solid ${selected ? "#4A6FA5" : "#E5E7EB"}`,
                                  borderRadius: 3,
                                  background: "#FFFFFF",
                                  boxShadow: selected ? "none" : "0px 1px 2px rgba(0,0,0,0.05)",
                                }}
                              >
                                {selected && (
                                  <span style={{ width: 8, height: 8, background: "#4A6FA5", borderRadius: 2, display: "block" }} />
                                )}
                              </span>
                            </span>
                            <span className="flex flex-col gap-1.5">
                              <span className="text-[14px] leading-5 text-[#1A2332]">{opt.label}</span>
                              <span className="text-[12px] leading-4 text-[#6B7280]">{opt.desc}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Save changes */}
              <div className="flex items-center justify-end pb-2">
                <button
                  type="button"
                  disabled
                  className="h-9 px-4 rounded-lg bg-[#4A6FA5] text-white text-[14px] opacity-50 cursor-not-allowed"
                  style={{ fontWeight: 500 }}
                >
                  Save changes
                </button>
              </div>

              {/* Pay rates settings modal */}
              {payRatesOpen && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
                  onClick={() => setPayRatesOpen(false)}
                >
                  <div
                    className="w-[560px] bg-white rounded-xl border border-[#E5E7EB] shadow-2xl overflow-hidden"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                      <div className="flex flex-col gap-1">
                        <h3 className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 600 }}>Pay rates</h3>
                        <span className="text-[14px] leading-5 text-[#6B7280]">How the company tracks compensation. Affects commission and reporting later.</span>
                      </div>
                      <button
                        onClick={() => setPayRatesOpen(false)}
                        className="w-8 h-8 flex items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#F5F7FA] hover:text-[#374151] transition-colors shrink-0"
                      >
                        <span className="material-icons" style={{ fontSize: "20px" }}>close</span>
                      </button>
                    </div>
                    <div className="p-6 flex flex-col gap-4">
                      <div className="flex gap-4">
                        {([
                          { id: "hourly", label: "Hourly"  },
                          { id: "daily",  label: "Per day" },
                          { id: "salary", label: "Salary"  },
                        ] as const).map(opt => {
                          const selected = defaultPayType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDefaultPayType(opt.id)}
                              className="flex flex-1 items-center gap-3 rounded-[10px] border p-3 text-left transition-colors"
                              style={{ borderColor: selected ? "#4A6FA5" : "#E5E7EB", background: "#FFFFFF" }}
                            >
                              <span className="shrink-0 relative flex items-center justify-center" style={{ width: 16, height: 16 }}>
                                <span
                                  className="absolute inset-0 flex items-center justify-center"
                                  style={{
                                    border: `1px solid ${selected ? "#4A6FA5" : "#E5E7EB"}`,
                                    borderRadius: 3,
                                    background: "#FFFFFF",
                                    boxShadow: selected ? "none" : "0px 1px 2px rgba(0,0,0,0.05)",
                                  }}
                                >
                                  {selected && (
                                    <span style={{ width: 8, height: 8, background: "#4A6FA5", borderRadius: 2, display: "block" }} />
                                  )}
                                </span>
                              </span>
                              <span className="text-[14px] leading-5 text-[#1A2332]">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[12px] leading-4 text-[#6B7280]">
                        Individual users can override this default from their profile (e.g., Lead Installer paid hourly while Salesperson is on commission).
                      </p>
                    </div>
                    <div className="px-6 py-4 border-t border-[#E5E7EB] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setPayRatesOpen(false)}
                        className="h-9 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F7FA] text-[14px] text-[#374151] transition-colors"
                        style={{ fontWeight: 500 }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => { setPayRatesOpen(false); toast.success("Pay rates settings saved"); }}
                        className="h-9 px-4 rounded-lg bg-[#4A6FA5] hover:bg-[#3d5a85] text-white text-[14px] transition-colors"
                        style={{ fontWeight: 500 }}
                      >
                        Save changes
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {activeSection === "billing" && (
            <BillingAndPlanSection />
          )}

          {activeSection === "general" && (
            <>
              <div className="mb-4 flex h-[52px] items-center justify-between">
                <h1 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>General</h1>
                <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                  Save changes
                </Button>
              </div>

              <div className="space-y-4 pb-6">
                <SectionCard title="Industry" description="Helps Vision360 tailor defaults for your type of business." className="min-h-[200px]">
                  <div className="mt-4 grid grid-cols-4 gap-3">
                    {generalIndustryOptions.map(option => {
                      const selected = industry === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setIndustry(option)}
                          className={`flex h-11 items-center gap-3 rounded-[10px] border px-3 text-left transition-colors ${selected ? "border-[#4A6FA5] bg-white" : "border-[#E5E7EB] bg-white hover:border-[#B8C3D5]"}`}
                        >
                          <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${selected ? "border-[#4A6FA5]" : "border-[#E5E7EB]"}`}>
                            {selected && <span className="h-2 w-2 rounded-full bg-[#4A6FA5]" />}
                          </span>
                          <span className="truncate text-[14px] leading-5 text-[#1A2332]">{option}</span>
                        </button>
                      );
                    })}
                  </div>
                </SectionCard>

                <SectionCard title="Custom Fields" description="Two fields per form. Name a field to turn it on; it then appears on that form and on the details page. Custom fields are optional." className="min-h-[367px]">
                  <div className="mt-4 flex w-fit items-center rounded-[10px] p-[3px]">
                    {customFieldEntities.map(entity => (
                      <button
                        key={entity}
                        type="button"
                        onClick={() => setCfEntity(entity)}
                        className={`h-[29px] rounded-lg px-2 text-[14px] leading-5 transition-colors ${cfEntity === entity ? "bg-[#4A6FA5] text-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]" : "text-[#6B7280] hover:bg-[#F5F7FA] hover:text-[#1A2332]"}`}
                        style={{ fontWeight: 500 }}
                      >
                        {customFieldEntityLabels[entity]}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 space-y-3">
                    {customFields[cfEntity].map((field, idx) => (
                      <CustomFieldConfigCard key={`${cfEntity}-${idx}`} entity={cfEntity} idx={idx} field={field} />
                    ))}
                  </div>
                </SectionCard>

                {([
                  { id: "terms" as LegalDocId, title: "Terms & Conditions", description: "Default terms attached to estimates and invoices sent to clients.", placeholder: "Paste or type your terms and conditions here..." },
                  { id: "policies" as LegalDocId, title: "Policies", description: "Internal company policies visible to team members.", placeholder: "Paste or type your company policies here..." },
                  { id: "privacy" as LegalDocId, title: "Privacy Policy", description: "Your company's privacy policy shown on the Client Hub and customer-facing pages.", placeholder: "Paste or type your privacy policy here..." },
                ]).map(({ id, title, description, placeholder }) => {
                  const mode = legalModes[id];
                  const file = legalFiles[id];
                  const setFile = legalFileSetters[id];
                  return (
                    <SectionCard key={id} title={title} description={description} className={id === "policies" ? "min-h-[223px]" : "min-h-[291px]"}>
                      <div className="mt-2 flex items-center gap-2">
                        {(["file", "text"] as LegalMode[]).map(modeOption => (
                          <button
                            key={modeOption}
                            type="button"
                            onClick={() => requestLegalMode(id, modeOption)}
                            className={`h-[29px] rounded-lg px-2 text-[14px] leading-5 transition-colors ${mode === modeOption ? "bg-[#4A6FA5] text-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]" : "text-[#6B7280] hover:bg-[#F5F7FA]"}`}
                            style={{ fontWeight: 500 }}
                          >
                            {modeOption === "file" ? "File upload" : "Free text & Link"}
                          </button>
                        ))}
                      </div>

                      {mode === "file" ? (
                        <div className="mt-3">
                          {file ? (
                            <div className="flex h-14 items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#F5F7FA] px-4">
                              <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "18px" }}>description</span>
                              <span className="flex-1 truncate text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>{file}</span>
                              <button type="button" onClick={() => setFile(null)} className="text-[#9CA3AF] hover:text-[#DC2626]">
                                <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
                              </button>
                            </div>
                          ) : (
                            <FileUploadDropzone
                              accept=".pdf,.docx"
                              descriptionPrefix="Drop your file here, or"
                              hint="PDF or DOCX"
                              onFilesSelected={(files) => setFile(files[0].name)}
                            />
                          )}
                        </div>
                      ) : (
                        <textarea
                          value={legalText[id]}
                          onChange={e => setLegalText(prev => ({ ...prev, [id]: e.target.value }))}
                          placeholder={placeholder}
                          className="mt-3 h-[76px] w-full resize-y rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[14px] leading-5 text-[#1A2332] shadow-[0_1px_2px_rgba(0,0,0,0.05)] outline-none placeholder:text-[#6B7280] focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20"
                        />
                      )}
                    </SectionCard>
                  );
                })}

                <div className="flex h-9 items-center justify-end gap-3">
                  <span className="flex items-center gap-1 text-[12px] text-[#6B7280]" style={{ fontWeight: 500 }}>
                    <span className="material-icons text-[#16A34A]" style={{ fontSize: "15px" }}>check_circle</span>
                    Saved automatically
                  </span>
                  <Button type="button" onClick={() => toast.success("Terms & Conditions saved")} className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 500 }}>
                    Save changes
                  </Button>
                </div>
              </div>

              {pendingLegalMode && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#D3DEE8]/90">
                  <div className="w-[360px] rounded-lg border border-[#E5E7EB] bg-white p-5 shadow-[0_10px_22px_rgba(26,35,50,0.18)]">
                    <h3 className="text-[16px] leading-6 text-[#1A2332]" style={{ fontWeight: 700 }}>
                      {pendingLegalMode.mode === "text" ? "Replace file with text?" : "Replace text with a file?"}
                    </h3>
                    <p className="mt-3 max-w-[285px] text-[12px] leading-4 text-[#6B7280]">
                      {pendingLegalMode.mode === "text"
                        ? "Your uploaded file will be removed. You can upload a new one at any time."
                        : "Your typed terms will be removed. You can type them again at any time."}
                    </p>
                    <div className="mt-5 flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setPendingLegalMode(null)} className="h-8 rounded-md border-[#E5E7EB] px-4 text-[12px] text-[#1A2332]">
                        Cancel
                      </Button>
                      <Button type="button" onClick={confirmLegalMode} className="h-8 rounded-md bg-[#4A6FA5] px-4 text-[12px] text-white hover:bg-[#3d5a85]">
                        Confirm
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {false && activeSection === "general" && (
            <>
              <SectionHeader
                title="General"
                description="Industry type, custom fields, terms & conditions, and company policies."
              />
              <div className="space-y-4">
                <SectionCard title="Industry" description="Helps Vision360 tailor defaults for your type of business.">
                  <Field label="Industry type">
                    <select className="h-9 w-full max-w-[380px] rounded-lg border border-[#D8DEE8] bg-white px-3 text-[14px]">
                      <option>Home Services</option>
                      <option>HVAC</option>
                      <option>Plumbing</option>
                      <option>Electrical</option>
                      <option>Landscaping</option>
                      <option>Cleaning</option>
                      <option>General Contracting</option>
                      <option>Other</option>
                    </select>
                  </Field>
                </SectionCard>

                <SectionCard title="Custom Fields" description="Configure 2 custom fields per entity — clients, jobs, estimates, invoices, items, and team. Team custom fields show up as extra columns on the Users table.">
                  <div className="mb-4 flex flex-wrap gap-2">
                    {(["clients", "jobs", "estimates", "invoices", "items", "team"] as CfEntity[]).map(entity => (
                      <button
                        key={entity}
                        onClick={() => setCfEntity(entity)}
                        className={`h-8 rounded-lg px-3 text-[13px] capitalize ${cfEntity === entity ? "bg-[#4A6FA5] text-white" : "border border-[#E5E7EB] bg-white text-[#546478] hover:bg-[#F5F7FA]"}`}
                        style={{ fontWeight: 700 }}
                      >
                        {entity}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-3">
                    {customFields[cfEntity].map((field, idx) => (
                      <div key={idx} className="rounded-xl border border-[#E5E7EB] p-4">
                        <div className="grid grid-cols-[1fr_180px] items-center gap-3">
                          <Field label={`Field ${idx + 1} label`}>
                            <Input
                              value={field.label}
                              onChange={e => customFieldsStore.updateField(cfEntity, idx, { label: e.target.value })}
                              placeholder="Enter field label..."
                              className="h-9 border-[#D8DEE8] text-[14px]"
                            />
                          </Field>
                          <Field label="Type">
                            <select
                              value={field.type}
                              onChange={e => customFieldsStore.updateField(cfEntity, idx, { type: e.target.value as CfFieldType })}
                              className="h-9 w-full rounded-lg border border-[#D8DEE8] bg-white px-3 text-[14px]"
                            >
                              <option value="text">Text</option>
                              <option value="number">Number</option>
                              <option value="date">Date</option>
                              <option value="checkbox">Checkbox</option>
                              <option value="dropdown">Dropdown</option>
                            </select>
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Footer — Save / Cancel attached to the card */}
                  <div className="mt-5 -mx-5 -mb-5 px-5 py-4 border-t border-[#E1E6EF] flex items-center justify-end gap-3 bg-white rounded-b-xl">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => toast.info("Changes discarded")}
                      className="border-[#E5E7EB] text-[#546478] hover:bg-[#EDF0F5] h-10 px-6"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      onClick={() => toast.success(`Custom fields for ${cfEntity} saved`)}
                      className="bg-[#4A6FA5] hover:bg-[#3d5a85] text-white h-10 px-6"
                      style={{ fontWeight: 600 }}
                    >
                      Save changes
                    </Button>
                  </div>
                </SectionCard>

                {/* ── Reusable legal-text card helper ── */}
                {([
                  { title: "Terms & Conditions", description: "Default terms attached to estimates and invoices sent to clients.", file: tcFile, setFile: setTcFile, placeholder: "Paste or type your terms and conditions here…" },
                  { title: "Policies", description: "Internal company policies visible to team members.", file: policiesFile, setFile: setPoliciesFile, placeholder: "Paste or type your company policies here…" },
                  { title: "Privacy Policy", description: "Your company's privacy policy shown on the Client Hub and customer-facing pages.", file: privacyFile, setFile: setPrivacyFile, placeholder: "Paste or type your privacy policy here…" },
                ] as { title: string; description: string; file: string | null; setFile: (v: string | null) => void; placeholder: string }[]).map(({ title, description, file, setFile, placeholder }) => (
                  <SectionCard key={title} title={title} description={description}>
                    {/* Upload zone */}
                    {file ? (
                      <div className="flex items-center gap-3 rounded-lg border border-[#D8DEE8] bg-[#F5F7FA] px-4 py-3">
                        <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "20px" }}>description</span>
                        <span className="flex-1 text-[13px] text-[#1A2332] truncate" style={{ fontWeight: 500 }}>{file}</span>
                        <button onClick={() => setFile(null)} className="text-[#9CA3AF] hover:text-[#DC2626] transition-colors">
                          <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#D8DEE8] bg-[#F9FAFB] px-4 py-5 cursor-pointer hover:border-[#4A6FA5] hover:bg-[#F0F4FB] transition-colors">
                        <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "28px" }}>upload_file</span>
                        <span className="text-[13px] text-[#6B7280]">
                          <span className="text-[#4A6FA5] font-medium">Upload a file</span> — PDF or DOCX
                        </span>
                        <input type="file" accept=".pdf,.doc,.docx" className="hidden"
                          onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f.name); }} />
                      </label>
                    )}

                    {/* Divider */}
                    <div className="flex items-center gap-3 my-1">
                      <div className="flex-1 h-px bg-[#E5E7EB]" />
                      <span className="text-[12px] text-[#9CA3AF]">or type directly below</span>
                      <div className="flex-1 h-px bg-[#E5E7EB]" />
                    </div>

                    {/* Text area */}
                    <textarea
                      rows={5}
                      placeholder={placeholder}
                      className="w-full rounded-lg border border-[#D8DEE8] bg-white px-3 py-2 text-[14px] leading-5 text-[#1A2332] placeholder:text-[#9CA3AF] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20 resize-y"
                    />
                    <Button className="mt-3 h-8 bg-[#4A6FA5] px-4 text-[13px] hover:bg-[#3d5a85]">Save</Button>
                  </SectionCard>
                ))}
              </div>
            </>
          )}

          {activeSection === "localization" && (
            <>
              {/* Figma 2952:150467 — plain title; the description lives inside the card */}
              <div className="mb-4 flex h-[52px] items-center">
                <h1 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>Localization</h1>
              </div>
              <div className="space-y-4 pb-6">
                <RegionalSettingsCard />

                {/* Counties (Figma 2952:150467) — served by countiesStore; also the
                    target of the "Manage counties" deep link on Create Client. */}
                <SectionCard id="counties" title="Counties" description="Used in the billing address on Create Client and the County filter on the Clients list. Add the counties your company serves.">
                  <div className="mt-1 flex w-[422px] gap-3">
                    <Input
                      value={newCountyName}
                      onChange={e => setNewCountyName(e.target.value)}
                      placeholder="Add county (e.g. Sarasota, Collier)"
                      className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCounty(); } }}
                    />
                    <Button disabled={!newCountyName.trim()} className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85] disabled:opacity-50" onClick={addCounty}>Add</Button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    {counties.map(c => (
                      <div key={c} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2">
                        <input
                          value={c}
                          onChange={e => countiesStore.renameCounty(c, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                          style={{ fontWeight: 500 }}
                        />
                        <button
                          type="button"
                          onClick={() => { countiesStore.removeCounty(c); toast.success("County removed"); }}
                          className="shrink-0 h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] flex items-center justify-center"
                          title="Remove county"
                        >
                          <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
                        </button>
                      </div>
                    ))}
                    {counties.length === 0 && <div className="col-span-3 text-[13px] text-[#9CA3AF]">No counties yet.</div>}
                  </div>
                </SectionCard>

                <div className="flex justify-end">
                  <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                    Save changes
                  </Button>
                </div>
              </div>
            </>
          )}

          {activeSection === "relationships" && (
            <>
              <div className="mb-4 flex h-[52px] items-center justify-between">
                <h1 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>Relationships</h1>
                <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                  Save changes
                </Button>
              </div>
              <div className="space-y-4 pb-6">
                <SectionCard
                  title="Relationship types"
                  description="Used in Additional Contacts on the client intake form. Add custom types if your team uses different terminology."
                >
                  <div className="mt-2 flex w-[422px] gap-3">
                    <Input
                      value={newRelationshipName}
                      onChange={e => setNewRelationshipName(e.target.value)}
                      placeholder="Add relationship (e.g. Spouse, Trustee)"
                      className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addRelationship(); } }}
                    />
                    <Button
                      disabled={!newRelationshipName.trim()}
                      className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85]"
                      onClick={addRelationship}
                    >
                      Add
                    </Button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    {relationships.map(r => (
                      <div key={r} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2">
                        <input
                          value={r}
                          onChange={e => relationshipsStore.renameRelationship(r, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[13px] text-[#1A2332] outline-none focus:border-[#4A6FA5]"
                          style={{ fontWeight: 500 }}
                        />
                        <button
                          onClick={() => { relationshipsStore.removeRelationship(r); toast.success("Relationship removed"); }}
                          className="shrink-0 h-9 w-9 rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] flex items-center justify-center"
                          title="Remove"
                        >
                          <span className="material-icons" style={{ fontSize: 18 }}>delete_outline</span>
                        </button>
                      </div>
                    ))}
                    {relationships.length === 0 && (
                      <div className="col-span-3 text-[13px] text-[#9CA3AF]">No relationships yet.</div>
                    )}
                  </div>
                </SectionCard>

                <div className="flex justify-end">
                  <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                    Save changes
                  </Button>
                </div>
              </div>
            </>
          )}

          {(activeSection === "jobs" || activeSection === "estimates" || activeSection === "invoices" || activeSection === "items") && (
            <>
              {/* Figma settings frames (261:15834, 264:5793 …): every System-preferences
                  module page uses the same header — module name + top-right Save changes. */}
              <div className="mb-4 flex h-[52px] items-center justify-between">
                <h1 className="text-[24px] leading-8 text-[#1A2332]" style={{ fontWeight: 600 }}>
                  {{ jobs: "Jobs", estimates: "Estimates", invoices: "Invoices", items: "Items" }[activeSection as "jobs" | "estimates" | "invoices" | "items"]}
                </h1>
                <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                  Save changes
                </Button>
              </div>
              <div className="space-y-4 pb-6">
                {activeSection === "jobs" && (
                  <>
                    {/* Job Types */}
                    <SectionCard title="Job Types" description="Types used when creating jobs. Helps categorize and filter work orders.">


                      <div className="mt-2 flex w-[422px] gap-3">
                        <Input
                          value={newJobTypeName}
                          onChange={e => setNewJobTypeName(e.target.value)}
                          placeholder="Add custom job type"
                          className="h-9 flex-1 border-[#E5E7EB] text-[13px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addJobType(); } }}
                        />
                        <Button disabled={!newJobTypeName.trim()} className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85]" onClick={addJobType}>Add</Button>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {jobTypes.map((jt, idx) => {
                          const clr = JOB_TYPE_COLORS[idx % JOB_TYPE_COLORS.length];
                          return (
                            <div key={jt} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: clr.bg }}>
                                <span className="material-icons" style={{ fontSize: 16, color: clr.fg }}>{clr.icon}</span>
                              </div>
                              <input
                                value={jt}
                                onChange={e => jobTypesStore.renameJobType(jt, e.target.value)}
                                className="min-w-0 flex-1 bg-transparent text-[13px] text-[#1A2332] outline-none"
                                style={{ fontWeight: 500 }}
                              />
                              <div className="flex shrink-0 items-center gap-1" title="Default duration (hours)">
                                <input
                                  type="number"
                                  min={0}
                                  step={0.5}
                                  value={String(jobTypesStore.getDuration(jt))}
                                  onChange={e => jobTypesStore.setDuration(jt, Number(e.target.value))}
                                  className="w-11 rounded border border-[#E5E7EB] bg-white px-1.5 py-0.5 text-[13px] text-[#1A2332] text-right outline-none focus:border-[#4A6FA5]"
                                />
                                <span className="text-[12px] text-[#9CA3AF]">h</span>
                              </div>
                              <button
                                onClick={() => { jobTypesStore.removeJobType(jt); toast.success("Job type removed"); }}
                                className="shrink-0 text-[#9CA3AF] hover:text-[#DC2626] transition-colors"
                                title="Remove"
                              >
                                <span className="material-icons" style={{ fontSize: 18 }}>delete_outline</span>
                              </button>
                            </div>
                          );
                        })}
                        {jobTypes.length === 0 && (
                          <div className="col-span-3 text-[13px] text-[#9CA3AF]">No job types yet.</div>
                        )}
                      </div>
                    </SectionCard>

                    {/* Job Statuses */}
                    <SectionCard title="Job Statuses" description="Statuses track each job through its lifecycle. Eight system statuses are built in: you can rename them and change their colour, but not delete them. You can add custom statuses to match your workflow.">
                      {/* System statuses — fixed labels, consistent across the app (Figma 254:21177) */}
                      <div className="mt-2">
                        <div className="text-[13px] text-[#1A2332] mb-0.5" style={{ fontWeight: 500 }}>System statuses</div>
                        <div className="text-[12px] text-[#6B7280] mb-2">The eight built-in statuses (Unscheduled / Scheduled / Dispatched / En Route / In Progress / Paused / Completed / Cancelled) cover the full job lifecycle. The app and the schedule board read them by their system key, so a new name or colour shows everywhere and nothing breaks. Click a name to rename it, the icon to change its colour.</div>
                        <div className="grid grid-cols-3 gap-3">
                          {jobStatuses.filter(s => s.core).map(s => (
                            <div key={s.id} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2.5">
                              <button
                                type="button"
                                title="Change colour"
                                onClick={() => {
                                  const palette = [{ color: s.color, bg: s.bg }, ...STATUS_PALETTE.filter(p => p.color !== s.color)];
                                  const i = palette.findIndex(p => p.color === s.color);
                                  const next = palette[(i + 1) % palette.length];
                                  setJobStatuses(jobStatuses.map(x => x.id === s.id ? { ...x, color: next.color, bg: next.bg } : x));
                                }}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                                style={{ background: s.bg }}
                              >
                                <span className="material-icons" style={{ fontSize: 16, color: s.color }}>{s.icon}</span>
                              </button>
                              <input
                                value={s.label}
                                onChange={e => setJobStatuses(jobStatuses.map(x => x.id === s.id ? { ...x, label: e.target.value } : x))}
                                onBlur={e => { if (!e.target.value.trim()) { const def = ({ unscheduled: "Unscheduled", scheduled: "Scheduled", dispatched: "Dispatched", enRoute: "En Route", inProgress: "In Progress", paused: "Paused", completed: "Completed", cancelled: "Cancelled" } as Record<string, string>)[s.id]; setJobStatuses(jobStatuses.map(x => x.id === s.id ? { ...x, label: def ?? x.label } : x)); } }}
                                aria-label={`Rename ${s.label}`}
                                className="min-w-0 flex-1 truncate bg-transparent text-[13px] text-[#1A2332] outline-none"
                                style={{ fontWeight: 500 }}
                              />
                              <span className="material-icons shrink-0 text-[#9CA3AF]" style={{ fontSize: 16 }} title="System status: can't be deleted">lock</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="my-2 h-px bg-[#E5E7EB]" />

                      {/* Custom statuses */}
                      <div>
                        <div className="text-[13px] text-[#1A2332] mb-2" style={{ fontWeight: 500 }}>Custom statuses</div>
                        <div className="flex w-[422px] gap-3 mb-3">
                          <Input
                            value={newStatusLabel}
                            onChange={e => setNewStatusLabel(e.target.value)}
                            placeholder="Add status (e.g. Waiting for parts)"
                            className="h-9 flex-1 border-[#E5E7EB] text-[13px]"
                            onKeyDown={e => {
                              if (e.key === "Enter") {
                                const v = newStatusLabel.trim();
                                if (!v) return;
                                const palette = STATUS_PALETTE[jobStatuses.filter(x => !x.core).length % STATUS_PALETTE.length];
                                setJobStatuses([...jobStatuses, { id: `st${Date.now()}`, label: v, ...palette }]);
                                setNewStatusLabel("");
                              }
                            }}
                          />
                          <Button
                            className="h-9 w-[59px] rounded-lg bg-[#4A6FA5] px-4 text-[13px] text-white hover:bg-[#3d5a85]"
                            onClick={() => {
                              const v = newStatusLabel.trim();
                              if (!v) return;
                              const palette = STATUS_PALETTE[jobStatuses.filter(x => !x.core).length % STATUS_PALETTE.length];
                              setJobStatuses([...jobStatuses, { id: `st${Date.now()}`, label: v, ...palette }]);
                              setNewStatusLabel("");
                            }}
                          >
                            Add
                          </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {jobStatuses.filter(s => !s.core).map(s => (
                            <div key={s.id} className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] px-3 py-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: s.bg }}>
                                <span className="material-icons" style={{ fontSize: 16, color: s.color }}>{s.icon}</span>
                              </div>
                              <input
                                value={s.label}
                                onChange={e => setJobStatuses(jobStatuses.map(x => x.id === s.id ? { ...x, label: e.target.value } : x))}
                                className="min-w-0 flex-1 bg-transparent text-[13px] text-[#1A2332] outline-none"
                                style={{ fontWeight: 500 }}
                              />
                              <button
                                type="button"
                                onClick={() => setJobStatuses(jobStatuses.filter(x => x.id !== s.id))}
                                className="shrink-0 text-[#9CA3AF] hover:text-[#DC2626] transition-colors"
                                title="Remove status"
                              >
                                <span className="material-icons" style={{ fontSize: 18 }}>delete_outline</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </SectionCard>

                    {/* Signature Settings */}
                    <SectionCard title="Signature Settings" description="Ask the client to sign the job through an emailed link. What they agree to is the note picked for that moment in Notes on Jobs below.">
                      <div className="space-y-2 mt-2">
                        <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-4">
                          <div className="flex-1">
                            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Require signature before starting work</div>
                            <div className="text-[12px] text-[#6B7280] mt-0.5">The job can't move to In progress until the client signs.</div>
                          </div>
                          <Switch checked={requireSigBeforeStart} onCheckedChange={setRequireSigBeforeStart} />
                        </div>
                        <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] px-4 py-4">
                          <div className="flex-1">
                            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Require signature on completion</div>
                            <div className="text-[12px] text-[#6B7280] mt-0.5">The job can't be marked Completed until the client signs off the work.</div>
                          </div>
                          <Switch checked={requireSigOnComplete} onCheckedChange={setRequireSigOnComplete} />
                        </div>
                      </div>
                    </SectionCard>

                    {/* In the field (M3-4, M3-8) */}
                    <FieldRulesCard />

                    {/* Notes on Jobs */}
                    <SectionCard
                      title="Notes on Jobs"
                      description="The text the client agrees to when signing the job. Pick for each note when the client sees it."
                      headerAction={
                        <Button
                          className="h-8 bg-[#4A6FA5] px-3 text-[13px] hover:bg-[#3d5a85]"
                          onClick={() => setJobNotes([...jobNotes, { id: `jn${Date.now()}`, title: "New note", body: "", moment: "start" }])}
                        >
                          + Add note
                        </Button>
                      }
                    >
                      <div className="space-y-3 mt-2">
                        {jobNotes.map(note => (
                          <div key={note.id} className="rounded-xl border border-[#E5E7EB] p-3 space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                value={note.title}
                                onChange={e => setJobNotes(jobNotes.map(n => n.id === note.id ? { ...n, title: e.target.value } : n))}
                                placeholder="Note title"
                                className="flex-1 h-8 px-2 text-[13px] text-[#1A2332] border-0 outline-none bg-transparent"
                                style={{ fontWeight: 600 }}
                              />
                              <label className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white pl-2.5 pr-1 text-[13px]">
                                <span className="text-[#6B7280]">Client signs:</span>
                                <select
                                  value={note.moment}
                                  onChange={e => setJobNotes(jobNotes.map(n => n.id === note.id ? { ...n, moment: e.target.value as SignMoment } : n))}
                                  className="h-7 bg-transparent pr-1 text-[13px] text-[#1A2332] outline-none"
                                  aria-label="When the client sees this note"
                                >
                                  {(["start", "completion"] as SignMoment[]).map(m => <option key={m} value={m}>{MOMENT_LABEL[m]}</option>)}
                                </select>
                              </label>
                              <button
                                type="button"
                                onClick={() => setJobNotes(jobNotes.filter(n => n.id !== note.id))}
                                className="shrink-0 h-8 w-8 rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] flex items-center justify-center transition-colors"
                                title="Remove note"
                              >
                                <span className="material-icons" style={{ fontSize: "18px" }}>delete_outline</span>
                              </button>
                            </div>
                            <textarea
                              value={note.body}
                              onChange={e => setJobNotes(jobNotes.map(n => n.id === note.id ? { ...n, body: e.target.value } : n))}
                              rows={3}
                              placeholder="The text the client agrees to…"
                              className="w-full rounded-lg border border-[#E5E7EB] bg-[#FAFBFC] px-3 py-2 text-[13px] leading-5 text-[#1A2332] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20 resize-y"
                            />
                          </div>
                        ))}
                      </div>
                    </SectionCard>

                    {/* Custom Fields shortcut + Save footer */}
                    <SectionCard title="Job Custom Fields" description="Each job form supports 2 custom fields (e.g. job category, materials, reporting tag).">
                      <div className="flex items-center justify-between rounded-lg border border-[#D8E3F4] bg-[#F8FBFF] px-4 py-3">
                        <div className="flex items-center gap-3">
                          <ColumnSettingsIcon className="h-5 w-5 text-[#1A2332]" />
                          <div>
                            <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>Manage in General → Custom Fields</div>
                            <div className="text-[12px] text-[#6B7280]">All custom fields are configured in one place across Clients, Jobs, Estimates, Invoices, Items and Team.</div>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          className="h-9 shrink-0 border-[#E5E7EB] text-[#1A2332] hover:bg-[#F3F4F6] shadow-[0_0_0_3px_#E5E7EB]"
                          onClick={() => { setActiveSection("general"); setCfEntity("jobs"); }}
                        >
                          Manage Custom Fields
                        </Button>
                      </div>
                    </SectionCard>

                    {/* Page-level save (Figma: bottom-right) */}
                    <div className="flex justify-end">
                      <Button type="button" disabled className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white opacity-50" style={{ fontWeight: 500 }}>
                        Save changes
                      </Button>
                    </div>
                  </>
                )}
                {activeSection === "estimates" && (
                  <>
                    {/* Figma 261:15834: Estimate templates · Estimate validity ·
                        Deposits · Estimate rules. */}
                    <DocumentTemplatesCard kind="estimate" />
                    <EstimateValidityCard />
                    <EstimateDepositsCard />
                    <EstimateFinancePlansCard />
                    {/* Estimate rules (Figma 261:15834): Signature toggle, Payment terms,
                        Default expiration (days) — no card-level footer, save lives in
                        the page header. */}
                    <EstimateRulesCard />
                  </>
                )}
                {activeSection === "invoices" && <InvoicesPreferences />}
                {activeSection === "items" && <ItemsPreferences />}
              </div>
            </>
          )}

          {activeSection === "reportCards" && <ReportCardBuilder />}

          {activeSection === "finance" && <FinanceCenterSection />}

          {activeSection === "integrations" && (
            <>
              <SectionHeader title="Connected apps" />
              {/* Figma 299:7373 — the app cards live inside an "Advanced plans
                  coming soon" container card. */}
              <SectionCard title="Advanced plans coming soon" description="Vision360 Pro and Enterprise are on the roadmap. They add route optimization, dispatching, advanced reporting, multi-location and white-label.">
                <div className="mt-4 grid grid-cols-2 gap-4">
                  {[
                    ["QuickBooks", "Sync clients, invoices, payments, and accounting data.", "account_balance"],
                    ["Zapier", "Connect Vision360 events to outside automation.", "bolt"],
                    ["Mailchimp", "Send customer segments into marketing lists.", "campaign"],
                    ["GoHighLevel", "Future CRM and communication workflow connection.", "hub"],
                  ].map(([name, copy, icon]) => (
                    <div key={name} className="rounded-lg border border-[#E5E7EB] bg-white p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF0F8] text-[#4A6FA5]"><span className="material-icons">{icon}</span></div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>{name}</div>
                            <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] text-[#B45309]" style={{ fontWeight: 600 }}>Coming soon</span>
                          </div>
                          <p className="mt-1 text-[13px] leading-5 text-[#546478]">{copy}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </>
          )}

        </div>
      </main>

      {/* Reset brand assets confirmation dialog */}
      {resetBrandDialogOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-brand-title"
        >
          <div className="absolute inset-0 bg-black/40" onClick={() => setResetBrandDialogOpen(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl w-[440px] max-w-[90vw] p-6">
            <h3 id="reset-brand-title" className="text-[16px] text-[#1A2332] mb-2" style={{ fontWeight: 700 }}>
              Reset brand assets?
            </h3>
            <p className="text-[13px] text-[#6B7280] leading-[18px] mb-5">
              This will restore the default Vision360 brand colors and logo. Your custom brand colors and uploaded logo will be removed.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                className="h-9 border-[#D8DEE8] px-4 text-[13px] text-[#546478] hover:bg-[#F5F7FA]"
                style={{ fontWeight: 500 }}
                onClick={() => setResetBrandDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="h-9 bg-[#4A6FA5] hover:bg-[#3d5a85] text-white px-4 text-[13px]"
                style={{ fontWeight: 600 }}
                onClick={() => {
                  resetBrandTheme();
                  resetBrandLogo();
                  setBrandPrimary(DEFAULT_BRAND_THEME.primary);
                  setBrandAccent(DEFAULT_BRAND_THEME.accent);
                  setBrandSidebar("");
                  setBrandLogoPreview("");
                  if (logoInputRef.current) logoInputRef.current.value = "";
                  setResetBrandDialogOpen(false);
                  toast.success("Brand assets restored to default");
                }}
              >
                Reset to default
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
