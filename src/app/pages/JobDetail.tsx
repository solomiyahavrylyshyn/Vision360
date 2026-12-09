import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { KebabMenu, KebabItem, KebabSeparator } from "../components/ui/kebab-menu";
import { type JobStatus, JOB_STATUSES, JOB_STATUS_COLOR } from "../constants/jobStatuses";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { DetailTabs, TabSettingsButton } from "../components/ui/detail-tabs";
import { PlusIcon } from "../components/ui/plus-icon";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "../components/ui/resizable";
import { DocumentPreview } from "../components/DocumentPreview";
import { toast } from "sonner";
import { formatRegionalDate } from "../stores/regionalSettingsStore";
import { jobsStore, type JobRecord, type JobLineItem } from "../stores/jobsStore";
import { itemsStore } from "../stores/itemsStore";
import { ItemPicker, catalogItemToLineItem, type CatalogItem } from "../components/ItemPicker";
import { CustomFieldInputs, type CfValues } from "../components/CustomFields";
import { clientsStore } from "../stores/clientsStore";
import { estimatesStore } from "../stores/estimatesStore";
import { invoicesStore } from "../stores/invoicesStore";
import { expenseCategoriesStore } from "../stores/expenseCategoriesStore";
import { expensesStore } from "../stores/expensesStore";
import { computeJobFinancials, isCompensationCategory } from "../utils/jobFinancials";
import { AdjustPriceModal, DISCOUNT_LINE_NAME, discountLineDescription } from "../components/AdjustPriceModal";
import { SeriesVisitsModal, ChangeVisitsModal, CancelSeriesDialog } from "../components/JobSeriesDialogs";
import { seriesRuleText } from "../utils/jobSeries";
import { JobMediaGallery } from "../components/JobMediaGallery";
import { fieldLiveStore, fieldSettingsStore, flagText, clock } from "../stores/fieldStore";
import { syncIssuesStore, money2, timeOf, dayOf, resolutionLine } from "../stores/syncIssuesStore";
import { RefusedPaymentPanel } from "../components/RefusedPaymentPanel";
import { jobSignLinksStore, jobSignSettingsStore, isRequired, missingSignature, missingMessage, signLinkUrl, fmtSignedAt, MOMENT_LABEL, type SignMoment, type JobSnapshot } from "../stores/jobSignaturesStore";
import { expenseCategoryColors } from "./Expenses";
import acServicePhoto from "../../assets/documents/33897-cu.jpg";
import waterHeaterPhoto from "../../assets/documents/34285-install-water-heater.jpg";
import installAcPhoto from "../../assets/documents/34689-install-ac.jpg";

// Job expenses (Figma 2909:43755) — the tab lists the expense records linked to
// this job: Number · Category · Vendor · Created date · Amount · Note.
interface Expense {
  id: number | string;
  item: string;
  description: string;
  date: string;
  amount: number;
  number?: string;
  vendor?: string;
  // Decides which KPI tile the expense lands in: Commission and Labor pay
  // people and count as compensation, everything else is an expense.
  category: string;
}

interface Visit {
  id: number;
  dateTime: string;
  title: string;
  status: JobStatus;
}

interface NoteEntry {
  id: number;
  text: string;
  date: string;
}

interface DocFile {
  id: string;
  name: string;
  size: string;
  date: string;
  icon: string;
  iconColor: string;
  isImage?: boolean;
  previewUrl?: string;
  previewGradient?: string;
  uploadedBy?: string;
  category?: string;
}

const INITIAL_DOCS: DocFile[] = [
  { id: "1", name: "AC_Estimate_draft.pdf", size: "245 KB", date: "Mar 30, 2026", icon: "picture_as_pdf", iconColor: "#DC2626", uploadedBy: "Peter Novak", category: "Documents" },
  { id: "2", name: "Site_Photos_Before.jpg", size: "1.2 MB", date: "Mar 30, 2026", icon: "image", iconColor: "#2563EB", isImage: true, previewGradient: "linear-gradient(135deg,#bfdbfe,#3b82f6)", uploadedBy: "Field Crew", category: "Photos" },
  { id: "3", name: "Service_Agreement.docx", size: "88 KB", date: "Mar 28, 2026", icon: "description", iconColor: "#2563EB", uploadedBy: "Office Admin", category: "Agreements" },
  { id: "4", name: "Property_Map.pdf", size: "156 KB", date: "Mar 27, 2026", icon: "picture_as_pdf", iconColor: "#DC2626", uploadedBy: "Peter Novak", category: "Documents" },
  { id: "5", name: "Invoice_Draft.pdf", size: "112 KB", date: "Mar 26, 2026", icon: "picture_as_pdf", iconColor: "#DC2626", uploadedBy: "Office Admin", category: "Documents" },
  { id: "6", name: "Duct_System_Photo.jpg", size: "2.1 MB", date: "Mar 25, 2026", icon: "image", iconColor: "#059669", isImage: true, previewGradient: "linear-gradient(135deg,#d1fae5,#10b981)", uploadedBy: "Field Crew", category: "Photos" },
  { id: "7", name: "Permit_Application.pdf", size: "320 KB", date: "Mar 22, 2026", icon: "picture_as_pdf", iconColor: "#DC2626", uploadedBy: "Office Admin", category: "Documents" },
];

// Line items for the two AC-replacement demo jobs. Every row carries the type
// that decides where its cost goes: on a Service item the cost is what the
// technician is paid, Equipment and Material rows carry the supplier price.
// Priced so the strip reproduces the reference mock — sold 45,230, technician
// pay 10,003.75, supplier cost 7,995.82.
const AC_REPLACEMENT_ITEMS = [
  { name: "SEER Heat Pump Condenser Unit", description: "High-efficiency outdoor condensing unit", itemType: "Equipment", quantity: 1,  unitCost: 4120,   unitPrice: 18400, total: 18400 },
  { name: "Variable Speed Air Handler",    description: "Indoor air handler, variable speed",      itemType: "Equipment", quantity: 1,  unitCost: 2650,   unitPrice: 12150, total: 12150 },
  { name: "Copper Line Set & Fittings",    description: "Refrigerant line set (per ft)",           itemType: "Material",  quantity: 40, unitCost: 6.75,   unitPrice: 18.50, total: 740 },
  { name: "R-410A Refrigerant",            description: "Refrigerant charge (per lb)",             itemType: "Material",  quantity: 12, unitCost: 9,      unitPrice: 20,    total: 240 },
  { name: "Smart WiFi Thermostat",         description: "Smart thermostat, installed",             itemType: "Equipment", quantity: 1,  unitCost: 279,    unitPrice: 700,   total: 700 },
  { name: "Duct & Sheet Metal Materials",  description: "Plenum, boots and sheet metal",           itemType: "Material",  quantity: 1,  unitCost: 568.82, unitPrice: 1000,  total: 1000 },
  { name: "HVAC Installation Labor",       description: "Removal and installation of the system",  itemType: "Service",   quantity: 1,  unitCost: 8150,   unitPrice: 9600,  total: 9600 },
  { name: "Duct Modification",             description: "Rework supply plenum and returns",        itemType: "Service",   quantity: 1,  unitCost: 1853.75, unitPrice: 2400, total: 2400 },
];

const mockJobData: Record<string, any> = {
  // 10511-J01 — M2-8: Tom took $250.00 cash offline; the server refused it
  // because Linda had already paid 10511-I01 by card. The marker and the
  // Activity lines come from syncIssuesStore.
  "10511-J01": {
    id: 10511, title: "AC Tune-Up", client: "Linda Carter", clientId: "10511", clientInitials: "LC",
    address: "2208 W Swann Ave", city: "Tampa", state: "FL", zip: "33606",
    gateCode: "",
    phone: "(813) 555-0164", email: "linda.carter@email.com",
    jobNumber: "10511-J01", jobType: "Maintenance", jobFrequency: "One-time",
    frequencyDetail: "",
    assignedTo: "Tom Richards",
    startedOn: "Nov 11, 2026", endsOn: "Nov 11, 2026",
    startTime: "8:00 AM", endTime: "9:30 AM",
    status: "Completed" as const,
    priority: "Normal" as const,
    customerSince: "Jun - 2023",
    membership: "",
    lastService: "May-26",
    tags: [],
    notes: [] as NoteEntry[],
    fieldNotes: [
      { id: 1, text: "Tune-up done, filter replaced. Customer paid cash $250.", date: "Nov 11, 2026" },
    ] as NoteEntry[],
    internalNotes: [] as NoteEntry[],
    lineItems: [
      { name: "AC Tune-Up", description: "Seasonal tune-up — clean coils, check refrigerant and electrical", itemType: "Service", quantity: 1, unitCost: 45, unitPrice: 189, total: 189, taxable: false },
      { name: "Air filter 16x25x1", description: "Pleated filter, MERV 11", itemType: "Material", quantity: 1, unitCost: 14, unitPrice: 61, total: 61, taxable: false },
    ],
    expenses: [] as Expense[],
    visits: [{ id: 1, dateTime: "Nov 11, 2026 — 8:00 AM", title: "Linda Carter - AC Tune-Up", status: "Completed" }] as Visit[],
    linkedEstimate: null,
    linkedInvoice: { id: "10511-I01", title: "Invoice #10511-I01", status: "Paid" },
    // Invoices of the M2-8 case (mock pages, not in invoicesStore).
    demoInvoices: [
      { key: "10511-I01", number: "10511-I01", status: "Paid", date: "2026-11-11", dueDate: "2026-11-11", total: 250, balance: 0, memo: "Card over the phone" },
    ],
  },
  // 10512-J02 — Tom replaced the capacitor; his photos and a video are in the gallery.
  "10512": {
    id: 10512, title: "AC Repair", client: "Moore Residence", clientId: "10512", clientInitials: "MR",
    address: "753 Spruce St", city: "Tampa", state: "FL", zip: "33602",
    gateCode: "",
    phone: "(813) 555-0119", email: "moore.family@email.com",
    jobNumber: "10512-J02", jobType: "Service", jobFrequency: "One-time",
    frequencyDetail: "",
    assignedTo: "Tom Richards",
    startedOn: "Oct 29, 2026", endsOn: "Oct 29, 2026",
    startTime: "9:00 AM", endTime: "11:00 AM",
    status: "In Progress" as const,
    priority: "Normal" as const,
    customerSince: "Mar - 2024",
    membership: "",
    lastService: "Oct-26",
    tags: ["Warranty"],
    notes: [] as NoteEntry[],
    fieldNotes: [
      { id: 1, text: "Capacitor swollen — replaced with a 45/5 uF. Unit cooling, readings OK.", date: "Oct 29, 2026" },
    ] as NoteEntry[],
    internalNotes: [] as NoteEntry[],
    lineItems: [
      { name: "AC Repair", description: "Diagnose and repair — not cooling", itemType: "Service", quantity: 1, unitCost: 60, unitPrice: 199, total: 199 },
      { name: "Run capacitor 45/5 uF", description: "Dual run capacitor", itemType: "Material", quantity: 1, unitCost: 22, unitPrice: 90, total: 90 },
    ],
    expenses: [] as Expense[],
    visits: [{ id: 1, dateTime: "Oct 29, 2026 — 9:00 AM", title: "Moore Residence - AC Repair", status: "In Progress" }] as Visit[],
    linkedEstimate: null,
    linkedInvoice: null,
  },
  "5": {
    id: 5, title: "AC Estimate", client: "Mike Delgado", clientId: "10245", clientInitials: "MD",
    address: "2105 West Hills Avenue", city: "Tampa", state: "FL", zip: "33606",
    gateCode: "2486",
    phone: "813-286-7572", email: "mjdelgado84@yahoo.com",
    jobNumber: "10245", jobType: "Estimate", jobFrequency: "Recurring",
    frequencyDetail: "Every 1 week on Mon",
    assignedTo: "Peter Novak",
    startedOn: "Mar 30, 2026", endsOn: "Mar 30, 2026",
    startTime: "9:00 AM", endTime: "11:00 AM",
    status: "Scheduled" as const,
    priority: "Low" as const,
    customerSince: "Jul 2021",
    membership: "Silver - Exp. Dec 2027",
    lastService: "Jun 25",
    tags: ["Recurring", "Estimate"],
    notes: [
      { id: 1, text: "Prefers morning appointments.", date: "Mar 10, 2026" },
      { id: 2, text: "Requested annual maintenance plan.", date: "Mar 10, 2026" },
      { id: 3, text: "Requested annual maintenance plan.", date: "Mar 10, 2026" },
      { id: 4, text: "Requested annual maintenance plan.", date: "Mar 10, 2026" },
      { id: 5, text: "Requested annual maintenance plan.", date: "Mar 10, 2026" },
      { id: 6, text: "Gate code changes seasonally — confirm before visit.", date: "Mar 08, 2026" },
      { id: 7, text: "Dog in the backyard; call ahead before arriving.", date: "Mar 05, 2026" },
    ] as NoteEntry[],
    fieldNotes: [
      { id: 1, text: "Verify outdoor condenser clearance before quoting.", date: "Mar 10, 2026" },
      { id: 2, text: "Customer asked for equipment options by efficiency tier.", date: "Mar 10, 2026" },
      { id: 3, text: "Existing ductwork needs photo documentation.", date: "Mar 10, 2026" },
    ] as NoteEntry[],
    internalNotes: [
      { id: 1, text: "Check service agreement eligibility.", date: "Mar 10, 2026" },
      { id: 2, text: "Confirm financing options before estimate is sent.", date: "Mar 10, 2026" },
      { id: 3, text: "Previous service history imported from legacy account.", date: "Mar 10, 2026" },
      { id: 4, text: "Coordinate quote review with Peter Novak.", date: "Mar 10, 2026" },
    ] as NoteEntry[],
    lineItems: AC_REPLACEMENT_ITEMS,
    expenses: [
      { id: 1, item: "Site Visit", description: "Technician assessment", date: "Mar 30, 2026", amount: 320.00, number: "E-1240", category: "Labor", vendor: "Ferguson Plumbing" },
      { id: 2, item: "Materials Review", description: "Quote preparation", date: "Mar 30, 2026", amount: 231.70, number: "E-1241", category: "Materials", vendor: "Home Depot" },
      { id: 3, item: "Permit Research", description: "Local permit check", date: "Mar 29, 2026", amount: 120.00, number: "E-1242", category: "Other", vendor: "City of Tampa" },
      { id: 4, item: "Photo Documentation", description: "Field media capture", date: "Mar 29, 2026", amount: 85.00, number: "E-1243", category: "Tools", vendor: "Best Buy" },
      { id: 5, item: "Sales commission", description: "10% of the sale to the salesperson", date: "Mar 30, 2026", amount: 4523.00, number: "E-1244", category: "Commission", vendor: "" },
    ] as Expense[],
    visits: [{ id: 1, dateTime: "Mar 30, 2026 - 9:00 AM", title: "Mike Delgado - AC Estimate", status: "Scheduled" }] as Visit[],
    linkedEstimate: { id: 1, title: "Estimate #10245-E02", status: "Draft" },
    linkedInvoice: null,
  },
  "1": {
    id: 1, title: "AC Estimate", client: "Travis Jones", clientId: "10245", clientInitials: "TJ",
    address: "4405 North Clark Avenue", city: "Tampa", state: "FL", zip: "33614",
    gateCode: "4821",
    phone: "(813) 612-5487", email: "ccj924@yahoo.com",
    jobNumber: "10245-J01", jobType: "Estimate",
    assignedTo: "Peter Novak",
    startedOn: "Mar 30, 2026", endsOn: "Mar 30, 2026",
    startTime: "9:00 AM", endTime: "11:00 AM",
    status: "Scheduled" as const,
    priority: "Low" as const,
    customerSince: "Jul - 2021",
    membership: "Silver - Exp. Dec 2027",
    lastService: "Jun-25",
    tags: ["New Homeowner"],
    notes: [
      { id: 1, text: "Prefers morning appointments.", date: "Mar 28, 2026" },
      { id: 2, text: "Has three properties requiring service.", date: "Feb 19, 2026" },
      { id: 3, text: "Requested annual maintenance plan.", date: "Jan 15, 2026" },
      { id: 4, text: "Requested annual maintenance plan.", date: "Jan 10, 2026" },
      { id: 5, text: "Large dog on property, call ahead.", date: "Nov 22, 2025" },
    ] as NoteEntry[],
    fieldNotes: [
      { id: 1, text: "Prefers morning appointments.", date: "Mar 28, 2026" },
      { id: 2, text: "Has three properties requiring service.", date: "Feb 14, 2026" },
      { id: 3, text: "Requested annual maintenance plan.", date: "Jan 10, 2026" },
      { id: 4, text: "Requested annual maintenance plan.", date: "Jan 05, 2026" },
    ] as NoteEntry[],
    internalNotes: [
      { id: 1, text: "Requested annual maintenance plan.", date: "Jan 15, 2026" },
      { id: 2, text: "Requested annual maintenance plan.", date: "Jan 10, 2026" },
      { id: 3, text: "Internal note: check warranty status.", date: "Dec 20, 2025" },
    ] as NoteEntry[],
    // The reference job behind the KPI strip mock: sold 45,230 · compensation
    // 14,526.75 (technician pay 10,003.75 + 4,523 commission) · all expenses
    // 8,547.52 (supplier cost 7,995.82 + 551.70 of receipts).
    lineItems: AC_REPLACEMENT_ITEMS,
    expenses: [
      { id: 1, item: "HD Items", description: "Plywood", date: "Mar 31, 2026", amount: 152.00, number: "E-1234", category: "Materials", vendor: "Home Depot" },
      { id: 2, item: "Refrigerant", description: "R-410A 25lb cylinder", date: "Mar 30, 2026", amount: 287.50, number: "E-1235", category: "Materials", vendor: "Ferguson Plumbing" },
      { id: 3, item: "Copper Fittings", description: "Assorted fittings pack", date: "Mar 29, 2026", amount: 64.20, number: "E-1236", category: "Materials", vendor: "Grainger" },
      { id: 4, item: "Filter Pack", description: "MERV-11 filters (6-pack)", date: "Mar 28, 2026", amount: 48.00, number: "E-1237", category: "Tools", vendor: "Grainger" },
      { id: 5, item: "Sales commission", description: "10% of the sale to the salesperson", date: "Mar 30, 2026", amount: 4523.00, number: "E-1238", category: "Commission", vendor: "" },
    ] as Expense[],
    visits: [{ id: 1, dateTime: "Mar 30, 2026 — Anytime", title: "Travis Jones - AC Estimate", status: "Scheduled" }] as Visit[],
    linkedEstimate: { id: 1, title: "Estimate #10245-E02", status: "Draft" },
    linkedInvoice: null,
  },
  "2": {
    id: 2, title: "Tree Removal", client: "Sarah Johnson", clientId: "10246", clientInitials: "SJ",
    address: "1220 Elm Street", city: "Orlando", state: "FL", zip: "32801",
    gateCode: "",
    phone: "(407) 555-1234", email: "sarah.j@email.com",
    jobNumber: "10246-J01", jobType: "Install",
    assignedTo: "Travis Brown",
    startedOn: "Apr 10, 2026", endsOn: "Apr 10, 2026",
    startTime: "9:00 AM", endTime: "1:00 PM",
    status: "In Progress" as const,
    priority: "High" as const,
    customerSince: "Mar - 2023",
    membership: null,
    lastService: "Apr-03",
    tags: ["Landscaping"],
    notes: [] as NoteEntry[],
    fieldNotes: [] as NoteEntry[],
    internalNotes: [] as NoteEntry[],
    lineItems: [{ name: "Tree Removal", description: "Full tree removal service", itemType: "Service", quantity: 1, unitCost: 200, unitPrice: 450, total: 450 }],
    expenses: [] as Expense[],
    visits: [{ id: 1, dateTime: "Apr 10, 2026 — 9:00 AM", title: "Sarah Johnson - Tree Removal", status: "In Progress" }] as Visit[],
    linkedEstimate: null,
    linkedInvoice: { id: 1, title: "Invoice #10246-I01", status: "Draft" },
  },
  // The maintenance visit the cost model was argued over: a tune-up sold at 89
  // whose cost of 15 is what the technician is paid, plus a 48 Labor expense for
  // the extra time on site. Reads as sold 89 · compensation 63 · expenses 0.
  "7": {
    id: 7, title: "AC Tune-Up", client: "Travis Jones", clientId: "10234", clientInitials: "TJ",
    address: "854 Maple St", city: "Fort Worth", state: "TX", zip: "76107",
    gateCode: "",
    phone: "(813) 612-5487", email: "ccj924@yahoo.com",
    jobNumber: "10234-J07", jobType: "Maintenance", jobFrequency: "Recurring",
    frequencyDetail: "Every 6 months",
    assignedTo: "Peter Novak",
    startedOn: "Mar 30, 2026", endsOn: "Mar 30, 2026",
    startTime: "1:00 PM", endTime: "2:30 PM",
    status: "In Progress" as const,
    priority: "Low" as const,
    customerSince: "Jul - 2021",
    membership: "Silver - Exp. Dec 2027",
    lastService: "Sep-25",
    tags: ["Maintenance"],
    notes: [] as NoteEntry[],
    fieldNotes: [
      { id: 1, text: "Second unit in the attic took another hour — logged as extra labor.", date: "Mar 30, 2026" },
    ] as NoteEntry[],
    internalNotes: [] as NoteEntry[],
    lineItems: [
      { name: "AC Tune-Up", description: "Annual maintenance — cleaning, inspection and performance check", itemType: "Service", quantity: 1, unitCost: 15, unitPrice: 89, total: 89 },
    ],
    expenses: [
      { id: 1, item: "Extra hours on site", description: "Second unit in the attic", date: "Mar 30, 2026", category: "Labor", amount: 48.00 },
    ] as Expense[],
    visits: [{ id: 1, dateTime: "Mar 30, 2026 — 1:00 PM", title: "Travis Jones - AC Tune-Up", status: "In Progress" }] as Visit[],
    linkedEstimate: null,
    linkedInvoice: null,
  },
};

const statusColors: Record<string, string> = JOB_STATUS_COLOR;

const priorityColors: Record<string, { bg: string; text: string }> = {
  Low: { bg: "#F0FDF4", text: "#16A34A" },
  Medium: { bg: "#FEF3C7", text: "#D97706" },
  High: { bg: "#FEF2F2", text: "#DC2626" },
};

type TabKey = "details" | "estimates" | "invoices" | "appointments" | "checklist" | "documents" | "items" | "labor" | "expense" | "activity" | "finance";

const BASE_TABS: { key: TabKey; label: string }[] = [
  { key: "details",       label: "Details" },
  { key: "estimates",     label: "Estimates" },
  { key: "invoices",      label: "Invoices" },
  // Figma 2909:43755 / 2270:146078 — Expenses sits before Items.
  { key: "expense",       label: "Expenses" },
  { key: "items",         label: "Items" },
  { key: "activity",      label: "Activity" },
];

/* 11 placeholder photos for the Attachments panel */
const MOCK_PHOTOS = [
  { id: "p1", previewUrl: acServicePhoto, tag: null },
  { id: "p2", previewUrl: installAcPhoto, tag: null },
  { id: "p3", previewUrl: waterHeaterPhoto, tag: null },
  { id: "p4", previewUrl: acServicePhoto, tag: null },
  { id: "p5", previewUrl: installAcPhoto, tag: null },
  { id: "p6", previewUrl: waterHeaterPhoto, tag: null },
  { id: "p7", previewUrl: acServicePhoto, tag: null },
  { id: "p8", previewUrl: installAcPhoto, tag: null },
  { id: "p9", previewUrl: waterHeaterPhoto, tag: null },
  { id: "p10", previewUrl: acServicePhoto, tag: null },
  { id: "p11", previewUrl: installAcPhoto, tag: null },
];

/* ──────────────────────────────────────────
   NOTE COLUMN SUB-COMPONENT
────────────────────────────────────────── */
function NoteColumn({ title, initialNotes }: { title: string; initialNotes: NoteEntry[] }) {
  const [notes, setNotes] = useState<NoteEntry[]>(initialNotes);
  const [collapsed, setCollapsed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const SHOW = 4;
  const visibleNotes = expanded ? notes : notes.slice(0, SHOW);

  const handleSaveNote = () => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const dateStr = formatRegionalDate(new Date());
    const newId = Math.max(0, ...notes.map(n => n.id)) + 1;
    setNotes(prev => [{ id: newId, text: trimmed, date: dateStr }, ...prev]);
    setAdding(false);
    setNewText("");
  };

  const handleSaveEdit = () => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    setNotes(prev => prev.map(n => n.id === editingId ? { ...n, text: trimmed } : n));
    setEditingId(null);
  };

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col">
      {/* Header — only "+" icon per Marek's spec */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-[#E5E7EB]">
        <span className="flex-1 text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>
          {title}
          {notes.length > 0 && (
            <span className="text-[#9CA3AF] ml-1" style={{ fontWeight: 400 }}>({notes.length})</span>
          )}
        </span>
        <button
          onClick={() => { setAdding(true); setNewText(""); }}
          className="w-6 h-6 flex items-center justify-center hover:bg-[#F5F7FA] rounded transition-colors"
          title="Add note"
        >
          <PlusIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
        </button>
      </div>

      {!collapsed && (
        <div className="flex flex-col">
          {/* Add note form */}
          {adding && (
            <div className="px-4 py-3 border-b border-[#E5E7EB] bg-[#F9FAFB]">
              <textarea
                autoFocus
                value={newText}
                onChange={e => setNewText(e.target.value)}
                placeholder="Write a note…"
                rows={3}
                className="w-full text-[13px] text-[#1A2332] border border-[#E5E7EB] rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A6FA5] bg-white placeholder:text-[#9CA3AF]"
              />
              <div className="flex gap-2 mt-2">
                <button
                  onClick={handleSaveNote}
                  disabled={!newText.trim()}
                  className="h-7 px-3 bg-[#4A6FA5] hover:bg-[#3d5a85] disabled:opacity-40 text-white text-[12px] rounded-md transition-colors"
                  style={{ fontWeight: 500 }}
                >Save</button>
                <button
                  onClick={() => { setAdding(false); setNewText(""); }}
                  className="h-7 px-3 text-[#546478] hover:bg-[#EDF0F5] text-[12px] rounded-md transition-colors"
                  style={{ fontWeight: 500 }}
                >Cancel</button>
              </div>
            </div>
          )}

          {/* Empty state */}
          {notes.length === 0 && !adding && (
            <div className="py-8 text-center text-[12px] text-[#9CA3AF]">No {title.toLowerCase()} yet</div>
          )}

          {/* Notes list */}
          {notes.length > 0 && (
            <div className="divide-y divide-[#E5E7EB]">
              {visibleNotes.map((note) => {
                const isLong = note.text.length > 120;
                const isExpanded = expandedIds.has(note.id);
                const isEditing = editingId === note.id;
                return (
                  <div key={note.id} className="group px-4 py-3">
                    {isEditing ? (
                      <div>
                        <textarea
                          autoFocus
                          value={editingText}
                          onChange={e => setEditingText(e.target.value)}
                          rows={3}
                          className="w-full text-[13px] text-[#1A2332] border border-[#4A6FA5] rounded-lg px-3 py-2 resize-none focus:outline-none bg-white"
                        />
                        <div className="flex gap-2 mt-2">
                          <button
                            onClick={handleSaveEdit}
                            disabled={!editingText.trim()}
                            className="h-7 px-3 bg-[#4A6FA5] hover:bg-[#3d5a85] disabled:opacity-40 text-white text-[12px] rounded-md transition-colors"
                            style={{ fontWeight: 500 }}
                          >Save</button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="h-7 px-3 text-[#546478] hover:bg-[#EDF0F5] text-[12px] rounded-md transition-colors"
                            style={{ fontWeight: 500 }}
                          >Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-[13px] text-[#1A2332] leading-[20px] flex-1 ${!isExpanded && isLong ? "line-clamp-2" : ""}`}
                            style={{ fontWeight: 500 }}
                          >
                            {note.text}
                          </p>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5">
                            <button
                              onClick={() => { setEditingId(note.id); setEditingText(note.text); }}
                              className="w-6 h-6 flex items-center justify-center hover:bg-[#EDF0F5] rounded transition-colors"
                            >
                              <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "14px" }}>edit</span>
                            </button>
                            <button
                              onClick={() => setNotes(prev => prev.filter(n => n.id !== note.id))}
                              className="w-6 h-6 flex items-center justify-center hover:bg-[#FEF2F2] rounded transition-colors"
                            >
                              <span className="material-icons text-[#9CA3AF] hover:text-[#DC2626]" style={{ fontSize: "14px" }}>delete</span>
                            </button>
                          </div>
                        </div>
                        {isLong && (
                          <button
                            onClick={() => setExpandedIds(prev => {
                              const s = new Set(prev);
                              isExpanded ? s.delete(note.id) : s.add(note.id);
                              return s;
                            })}
                            className="mt-1 text-[11px] text-[#4A6FA5] hover:underline"
                            style={{ fontWeight: 500 }}
                          >
                            {isExpanded ? "Show less" : "Read more"}
                          </button>
                        )}
                        <div className="text-[11px] text-[#9CA3AF] mt-1">{note.date}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Show more / less */}
          {notes.length > SHOW && (
            <button
              onClick={() => setExpanded(v => !v)}
              className="w-full py-2.5 text-[12px] text-[#4A6FA5] hover:text-[#3d5a85] hover:bg-[#F5F7FA] rounded-lg transition-colors flex items-center justify-center gap-1 border-t border-[#E5E7EB]"
              style={{ fontWeight: 500 }}
            >
              <span className="material-icons" style={{ fontSize: "14px" }}>
                {expanded ? "expand_less" : "expand_more"}
              </span>
              {expanded ? "Show less" : `Show ${notes.length - SHOW} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Category chip on a job expense, with a note on the two categories that pay
// people — those are the ones the Compensation tile picks up.
function ExpenseCategoryTag({ category }: { category: string }) {
  const color = expenseCategoryColors[category] ?? "#8899AA";
  return (
    <span
      className="inline-flex items-center rounded-lg px-2 py-0.5 text-[12px] whitespace-nowrap"
      style={{ color, backgroundColor: `${color}1F`, fontWeight: 500 }}
      title={isCompensationCategory(category) ? "Paid to a person — counts as compensation" : "Counts as an expense"}
    >
      {category}
    </span>
  );
}

/* ──────────────────────────────────────────
   MAIN COMPONENT
────────────────────────────────────────── */
export function JobDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  // Resolve the job: check jobsStore first (user-created jobs), then fall back
  // to the hardcoded mockJobData so existing demo links still work.
  // Subscribed so an edit to the record (a line item added on the Items tab,
  // a status change) re-renders the page.
  useSyncExternalStore(jobsStore.subscribe, jobsStore.getSnapshot);
  const storeJob = jobsStore.getById(Number(id));
  const mockFallback = mockJobData[id || "1"] || mockJobData["1"];
  // Custom fields edited under the notes. A demo job has no store record, so its
  // values live in page state.
  const [demoCustomFields, setDemoCustomFields] = useState<CfValues>({});
  const jobCustomFields = storeJob ? storeJob.customFields : demoCustomFields;
  const setJobCustomFields = (next: CfValues) =>
    storeJob ? jobsStore.update(storeJob.id, { customFields: next }) : setDemoCustomFields(next);

  // Promote a jobsStore record to the shape JobDetail expects.
  const jobFromStore = storeJob ? (() => {
    const r: JobRecord = storeJob;
    // Look up the real client from clientsStore so contact data is correct.
    // (Previously it inherited contact info from the mock-data fallback, which
    // belonged to a completely different client — QA M01 linkage bug.)
    const realClient = clientsStore.getClient(r.clientId)
      ?? clientsStore.getSnapshot().find(c => c.name === r.client);
    return {
      ...mockFallback, // inherit rich demo defaults for fields the form doesn't capture
      id: r.id,
      title: r.title,
      client: r.client,
      clientId: r.clientId,
      // Real contact data from the client record (not the mock's demo client).
      phone: realClient?.mobilePhone || realClient?.phone || mockFallback.phone,
      email: realClient?.email || mockFallback.email,
      customerSince: realClient?.customerSince || mockFallback.customerSince,
      address: r.address || realClient?.address || mockFallback.address,
      city: r.city || realClient?.city || mockFallback.city,
      state: r.state || realClient?.state || mockFallback.state,
      zip: r.zip || realClient?.zip || mockFallback.zip,
      gateCode: r.gateCode,
      assignedTo: r.assignedTo,
      jobNumber: r.jobNumber,
      jobType: r.jobType || "Service",
      jobFrequency: r.series ? "Recurring" : "One-time",
      // Don't inherit the mock's recurring schedule line on store-created jobs.
      frequencyDetail: r.series ? seriesRuleText(r.series.rule, r.series.total) : "",
      startedOn: r.startDate,
      endsOn: r.endDate,
      startTime: r.startTime || "",
      endTime: r.endTime || "",
      status: (r.status || "Scheduled") as "Scheduled",
      notes: [] as NoteEntry[],
      fieldNotes: [] as NoteEntry[],
      internalNotes: [] as NoteEntry[],
      lineItems: r.lineItems ?? [],
      totalPrice: r.totalPrice,
      expenses: [],
      visits: [],
      linkedEstimate: r.estimateId
        ? { id: r.estimateId, title: `Estimate #${r.estimateNumber ?? r.estimateId}`, status: "Approved" }
        : null,
      linkedInvoice: null,
    };
  })() : null;

  const job = jobFromStore ?? mockFallback;

  // Honor ?tab=<key> so deep-links and round-trip create flows land on the
  // tab the user was on (e.g. JobDetail → Create Estimate → back).
  const initialTab = (searchParams.get("tab") as TabKey) || "details";
  const [activeTab, setActiveTabState] = useState<TabKey>(initialTab);
  const setActiveTab = (key: TabKey) => {
    setActiveTabState(key);
    const next = new URLSearchParams(searchParams);
    if (key === "details") next.delete("tab"); else next.set("tab", key);
    setSearchParams(next, { replace: true });
  };
  const [hiddenTabs, setHiddenTabs] = useState<Set<TabKey>>(new Set());
  const [showTabSettings, setShowTabSettings] = useState(false);

  // Build a returnTo URL back to this job on a specific tab, so a create flow
  // (Estimate / Invoice / Expense) lands the user exactly where they left.
  const jobReturnUrl = (tab: TabKey) => `/jobs/${id}?tab=${tab}`;

  // Live estimates linked to this job (by job number) or this client, so a
  // freshly created estimate shows up on the Estimates tab on return.
  const allEstimates = useSyncExternalStore(estimatesStore.subscribe, estimatesStore.getSnapshot);
  // Only estimates linked to THIS job (by job number / source). Client-level
  // estimates not tied to this job belong on the client's Estimates tab, not here
  // — the broad client-name fallback made unrelated estimates bleed onto the job.
  const jobEstimates = allEstimates.filter((e) =>
    !!job.jobNumber && (e.job === job.jobNumber || e.source === job.jobNumber)
  );
  // Live invoices for this job (by job number) or this client, so a freshly
  // created invoice shows up on the Invoices tab on return.
  const allInvoices = useSyncExternalStore(invoicesStore.subscribe, invoicesStore.getSnapshot);
  const jobInvoices = allInvoices.filter((inv) => !!job.jobNumber && inv.jobNumber === job.jobNumber);

  // Expenses filed against this job from the Expenses module, shown alongside
  // the job's own rows so a receipt created here lands on the tab and in the
  // KPI strip rather than only in the Expenses list.
  const allExpenseRecords = useSyncExternalStore(expensesStore.subscribe, expensesStore.getSnapshot);
  const jobExpenses: Expense[] = [
    ...allExpenseRecords
      .filter((e) => !!job.jobNumber && e.jobId === job.jobNumber)
      .map((e) => ({
        id: `store-${e.id}`,
        item: e.merchant || e.category,
        description: e.notes ?? "",
        date: e.date,
        amount: e.amount,
        category: e.category,
      })),
    ...((job.expenses ?? []) as Expense[]),
  ];
  const expenseTotal = jobExpenses.reduce((sum, e) => sum + e.amount, 0);
  // Products & services on the job. A store-backed job keeps them on its
  // record; a demo job (hardcoded mock, not in jobsStore) keeps anything added
  // from the Items tab in component state for the session.
  const [addedLineItems, setAddedLineItems] = useState<JobLineItem[]>([]);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const catalogItems = useSyncExternalStore(itemsStore.subscribe, itemsStore.getSnapshot);
  // A demo job's lines become editable state once the user changes a price or a discount.
  const [demoLines, setDemoLines] = useState<JobLineItem[] | null>(null);
  const jobLineItems: JobLineItem[] = storeJob
    ? ((job.lineItems ?? []) as JobLineItem[])
    : (demoLines ?? [...((job.lineItems ?? []) as JobLineItem[]), ...addedLineItems]);
  const setJobLines = (next: JobLineItem[]) => {
    if (storeJob) jobsStore.update(storeJob.id, { lineItems: next });
    else setDemoLines(next);
  };
  // "Add Item" on the Items tab: a single catalog item or a price book group.
  // The group lands as one line at the group's price, its members kept on the
  // line so the document can show the package expanded.
  const addLineItemFromCatalog = (item: CatalogItem) => {
    const li = catalogItemToLineItem(item, Date.now());
    const line: JobLineItem = {
      name: li.name, description: li.description, itemType: li.itemType,
      quantity: li.quantity, unitCost: li.unitCost, unitPrice: li.unitPrice, total: li.total,
      costBreakdown: li.costBreakdown, catalogPrice: li.catalogPrice, taxable: li.taxable,
    };
    // A new item goes above the Discount line, which stays last.
    const disc = jobLineItems.filter((l) => l.isDiscount);
    if (storeJob || demoLines) setJobLines([...jobLineItems.filter((l) => !l.isDiscount), line, ...disc]);
    else setAddedLineItems((prev) => [...prev, line]);
    setItemPickerOpen(false);
    toast.success(`${item.name} added to the job`);
  };
  const totalCost = jobLineItems.reduce((sum, li) => sum + li.quantity * li.unitCost, 0);
  const approvedEstimateTotal = jobEstimates
    .filter((e) => e.status === "Approved")
    .reduce((sum, e) => sum + e.amount, 0);
  // An approved estimate is what the job sold for; without one the line items
  // set the price. Jobs created from the form carry a price but no items yet,
  // so their own total stands in until items are added.
  const financials = computeJobFinancials({
    lineItems: jobLineItems,
    expenses: jobExpenses,
    approvedEstimateTotal: approvedEstimateTotal > 0
      ? approvedEstimateTotal
      : jobLineItems.length ? null : job.totalPrice ?? null,
  });
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<string>(job.status);
  // A completed job is what the client was billed for (9229 / 9230): read-only
  // until a manager reopens it. Invoice, expense and notes stay available.
  const isCompleted = currentStatus === "Completed";
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenedAt, setReopenedAt] = useState<Date | null>(null);
  const reopenJob = () => {
    setCurrentStatus("In Progress");
    if (storeJob) jobsStore.update(storeJob.id, { status: "In Progress" });
    setReopenedAt(new Date());
    setReopenOpen(false);
    toast.success("Job reopened — it's In Progress again");
  };
  const [editingSection, setEditingSection] = useState<null | "address" | "schedule" | "overview">(null);
  const [editJob, setEditJob] = useState<any>(job);

  // Must stay in sync with Calendar.tsx TEAM list — mismatched names caused
  // QA BUG-09 where the Assigned-To dropdown showed people who didn't exist
  // on the schedule board.
  // Keep in sync with Calendar TEAM, CreateJob, and Settings → Manage Team.
  // Emily Parker added per QA report — she exists as a team member.
  const FIELD_EMPLOYEES = ["Peter Novak", "Travis Brown", "Maria Garcia", "Emily Parker"];
  const [assignedTo, setAssignedTo] = useState<string>(job.assignedTo || "");
  const [assignedToOpen, setAssignedToOpen] = useState(false);

  // Notes sub-tab + media preview state
  // Expenses tab filters (Figma 2909:43755)
  const [expSearch, setExpSearch] = useState("");
  const [expCategory, setExpCategory] = useState("All");
  const expenseCategories = useSyncExternalStore(expenseCategoriesStore.subscribe, expenseCategoriesStore.getSnapshot);
  const [noteTab,        setNoteTab]        = useState<"office" | "internal" | "field">("office");
  const [notesAdding,    setNotesAdding]    = useState(false);
  const [notesNewText,   setNotesNewText]   = useState("");
  const [notesExpanded,  setNotesExpanded]  = useState(false);
  const [notesEditingId,   setNotesEditingId]   = useState<number | null>(null);
  const [notesEditingText, setNotesEditingText] = useState("");
  // Notes live in local state (seeded from the job) so adding one shows up
  // immediately; re-seed when the job id changes.
  const [noteData, setNoteData] = useState(() => ({
    office: job.notes ?? [],
    field: job.fieldNotes ?? [],
    internal: job.internalNotes ?? [],
  }));
  useEffect(() => {
    setNoteData({ office: job.notes ?? [], field: job.fieldNotes ?? [], internal: job.internalNotes ?? [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  // Documents are scoped to ONE demo job (id 1). Other mock jobs and all
  // user-created (store) jobs start empty — no cross-job document sharing.
  const JOB_DOCS_DEMO_ID = "1";
  const demoHasDocs = !jobFromStore && id === JOB_DOCS_DEMO_ID;
  const demoAttachments: DocFile[] = [
    ...MOCK_PHOTOS.map((p, i) => ({
      id: p.id,
      name: `Job photo ${i + 1}.jpg`,
      size: "2.4 MB",
      date: "May 19, 2026",
      icon: "image",
      iconColor: "#F59E0B",
      isImage: true,
      previewUrl: p.previewUrl,
      category: "Photos",
    })),
    ...INITIAL_DOCS.filter((d) => !d.isImage),
  ];
  const [documents, setDocuments] = useState<DocFile[]>(demoHasDocs ? INITIAL_DOCS : []);
  // Unified attachment list (media photos + files) powering the reusable DocumentsGallery.
  const [attachments, setAttachments] = useState<DocFile[]>(demoHasDocs ? demoAttachments : []);
  // Re-seed when navigating directly between job detail pages (the route reuses
  // the mounted component). Only fires on id change, so in-session uploads persist.
  useEffect(() => {
    setDocuments(demoHasDocs ? INITIAL_DOCS : []);
    setAttachments(demoHasDocs ? demoAttachments : []);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [id]);
  // Upload input for the Documents column (details tab).
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [docSearch, setDocSearch] = useState("");
  const [docDate, setDocDate] = useState("all");
  const [docCategory, setDocCategory] = useState("all");
  const [docUploader, setDocUploader] = useState("all");
  const [docSortField, setDocSortField] = useState<"name" | "date" | "type" | "size" | "uploadedBy">("name");
  const [docSortDir, setDocSortDir] = useState<"asc" | "desc">("asc");
  const [docPreviewIdx, setDocPreviewIdx] = useState(0);
  const [docsPage, setDocsPage] = useState(0);
  const [docPreviewPaneOpen, setDocPreviewPaneOpen] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);
  const DOCS_PER_PAGE = 12;
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Right-side preview panel selection
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const previewFile = documents.find(d => d.id === previewFileId) ?? null;
  // Batch selection state for the documents grid (checkbox + bulk delete)
  const [selectedDocs, setSelectedDocs] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const toggleSelected = (id: string) =>
    setSelectedDocs(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const openEdit = (section: "address" | "schedule" | "overview") => {
    setEditJob(job);
    setEditingSection(section);
  };
  const setEditField = (field: string, value: any) => setEditJob((p: any) => ({ ...p, [field]: value }));

  /* ── Tab counts — Figma shows counts on Estimates and Expenses only ── */
  const getTabCount = (key: TabKey): number | undefined => {
    const counts: Partial<Record<TabKey, number>> = {
      estimates: jobEstimates.length,
      expense: job.expenses.length,
    };
    return counts[key];
  };

  const toggleTabVisibility = (key: TabKey) => {
    setHiddenTabs(prev => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); }
      else {
        next.add(key);
        if (activeTab === key) {
          const firstVisible = BASE_TABS.find(t => t.key !== key && !next.has(t.key));
          if (firstVisible) setActiveTab(firstVisible.key);
        }
      }
      return next;
    });
  };

  const visibleTabs = BASE_TABS
    .filter(t => !hiddenTabs.has(t.key))
    .map(t => ({ ...t, count: getTabCount(t.key) }));
  // A job with no start date is UNSCHEDULED — it can't truthfully be "Scheduled"
  // (or "Dispatched"), which both mean "planned for a date". Show the derived
  // "Unscheduled" state instead; the real workflow status returns once the job
  // gets a date (set via the Job date & time section). Mirrors the schedule board.
  const isUnscheduled = !job.startedOn;
  const displayStatus = isUnscheduled && (currentStatus === "Scheduled" || currentStatus === "Dispatched" || currentStatus === "En Route")
    ? "Unscheduled"
    : currentStatus;
  const statusColor = displayStatus === "Unscheduled" ? "#6B7280" : (statusColors[currentStatus] || "#6B7280");

  // ── Client signatures (9355 / 8932) ──
  const signSettings = useSyncExternalStore(jobSignSettingsStore.subscribe, jobSignSettingsStore.getSnapshot);
  useSyncExternalStore(jobSignLinksStore.subscribe, jobSignLinksStore.getSnapshot);
  const jobKey = String(id ?? job.id);
  const signMoments = (["start", "completion"] as SignMoment[]).filter((m) => isRequired(signSettings, m));
  const jobSnapshot = (): JobSnapshot => {
    const rate = (storeJob?.taxRate ?? 7.5) / 100;
    const items = jobLineItems.map((l) => {
      const tax = l.isDiscount || l.taxable === false ? 0 : Math.round(l.total * rate * 100) / 100;
      return { name: l.name, description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, tax, amount: l.total + tax };
    });
    return {
      jobNumber: String(job.jobNumber ?? job.id),
      title: job.title,
      clientName: job.client,
      address: [job.address, [job.city, [job.state, job.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", "),
      technician: job.assignedTo || "",
      dateLabel: job.startedOn || "",
      timeLabel: job.startTime ? `${job.startTime}${job.endTime ? ` – ${job.endTime}` : ""}` : "",
      description: (storeJob?.notes || "").trim(),
      items,
      total: items.reduce((sum, i) => sum + i.amount, 0) || Number(job.totalPrice || 0),
    };
  };
  const sendSignLink = (m: SignMoment) => {
    jobSignLinksStore.send({ jobKey, moment: m, sentTo: job.email || "", job: jobSnapshot() });
    toast.success(`Link sent to ${job.email || "the client"}`, { description: m === "start" ? "Authorization to proceed" : "Completion sign-off" });
  };
  const copySignLink = (token: string) => {
    navigator.clipboard?.writeText(signLinkUrl(token)).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy the link"));
  };

  // Live data from the technician app (flags, pause reason).
  const fieldLive = useSyncExternalStore(fieldLiveStore.subscribe, fieldLiveStore.getSnapshot);
  // M2-8 — re-render the Activity and Invoices tabs when the office handles a refused payment.
  useSyncExternalStore(syncIssuesStore.subscribe, syncIssuesStore.getSnapshot);
  const fieldSettings = useSyncExternalStore(fieldSettingsStore.subscribe, fieldSettingsStore.getSnapshot);
  const jobFlags = fieldLive.flags.filter((f) => f.jobKey === jobKey && !f.seen);
  const [flagMenu, setFlagMenu] = useState<string | null>(null);

  const handleStatusChange = (newStatus: string) => {
    // 2.WEB (9740): the server refuses Dispatched without a date, a time and a
    // technician, and En Route / In Progress / Paused without a technician.
    if (newStatus === "Dispatched" && (!job.startedOn || !job.startTime || !job.assignedTo)) {
      setStatusDropdownOpen(false);
      toast.error("Can't set Dispatched", { description: "A job needs a date, a time and a technician before it can be Dispatched." });
      return;
    }
    if ((newStatus === "En Route" || newStatus === "In Progress" || newStatus === "Paused") && !job.assignedTo) {
      setStatusDropdownOpen(false);
      toast.error(`Can't set ${newStatus}`, { description: `A job needs a technician before it can be ${newStatus}.` });
      return;
    }
    // With a signature switched on in Settings → Jobs, the job can't move to
    // In progress / Completed until the client has signed (8932).
    const missing = missingSignature(jobKey, newStatus);
    if (missing) {
      setStatusDropdownOpen(false);
      const msg = missingMessage(missing, job.client);
      toast.error(msg.title, { description: msg.body, action: { label: "Send link", onClick: () => sendSignLink(missing) } });
      return;
    }
    setCurrentStatus(newStatus);
    setStatusDropdownOpen(false);
    // Persist to jobsStore so the status survives a refresh.
    if (storeJob) jobsStore.update(storeJob.id, { status: newStatus });
  };

  /* ── File helpers ── */
  const getFileIcon = (name: string): { icon: string; iconColor: string } => {
    const ext = name.split(".").pop()?.toLowerCase();
    if (ext === "pdf") return { icon: "picture_as_pdf", iconColor: "#DC2626" };
    if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext || "")) return { icon: "image", iconColor: "#F59E0B" };
    if (["doc", "docx"].includes(ext || "")) return { icon: "description", iconColor: "#2563EB" };
    if (["xls", "xlsx", "csv"].includes(ext || "")) return { icon: "table_chart", iconColor: "#16A34A" };
    if (["zip", "rar", "7z"].includes(ext || "")) return { icon: "folder_zip", iconColor: "#7C3AED" };
    return { icon: "insert_drive_file", iconColor: "#6B7280" };
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFilesAdded = (files: FileList | null) => {
    if (!files) return;
    const today = formatRegionalDate(new Date());
    const imageExts = ["jpg", "jpeg", "png", "gif", "webp"];
    Array.from(files).forEach((f) => {
      const docId = String(Date.now() + Math.random());
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      const isImage = imageExts.includes(ext) || f.type.startsWith("image/");
      const doc: DocFile = {
        id: docId,
        name: f.name,
        size: formatSize(f.size),
        date: today,
        ...getFileIcon(f.name),
        isImage,
        uploadedBy: "You",
        category: isImage ? "Photos" : /agreement/i.test(f.name) ? "Agreements" : "Documents",
      };
      if (isImage) {
        const reader = new FileReader();
        reader.onload = () => setDocuments(prev => prev.map(d => d.id === docId ? { ...d, previewUrl: String(reader.result) } : d));
        reader.readAsDataURL(f);
      }
      setDocuments(prev => [doc, ...prev]);
    });
    toast.success(`${files.length} file${files.length > 1 ? "s" : ""} uploaded`);
  };

  // Uploads/removals for the details-tab Documents column (attachments list).
  const handleAttachmentsAdded = (files: FileList | null) => {
    if (!files) return;
    const today = formatRegionalDate(new Date());
    const imageExts = ["jpg", "jpeg", "png", "gif", "webp"];
    Array.from(files).forEach((f) => {
      const attId = String(Date.now() + Math.random());
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      const isImage = imageExts.includes(ext) || f.type.startsWith("image/");
      const doc: DocFile = {
        id: attId,
        name: f.name,
        size: formatSize(f.size),
        date: today,
        ...getFileIcon(f.name),
        isImage,
        uploadedBy: "You",
        category: isImage ? "Photos" : /agreement/i.test(f.name) ? "Agreements" : "Documents",
      };
      if (isImage) {
        const reader = new FileReader();
        reader.onload = () => setAttachments(prev => prev.map(d => d.id === attId ? { ...d, previewUrl: String(reader.result) } : d));
        reader.readAsDataURL(f);
      }
      setAttachments(prev => [doc, ...prev]);
    });
    toast.success(`${files.length} file${files.length > 1 ? "s" : ""} uploaded`);
  };
  const removeAttachment = (attId: string) => {
    setAttachments(prev => prev.filter(a => a.id !== attId));
    setDocPreviewIdx(0);
  };

  const uploaderOptions = Array.from(new Set(documents.map(d => d.uploadedBy).filter(Boolean) as string[]));
  const filteredDocuments = documents.filter(d => {
    if (docSearch && !d.name.toLowerCase().includes(docSearch.toLowerCase())) return false;
    if (docCategory !== "all" && d.category !== docCategory) return false;
    if (docUploader !== "all" && d.uploadedBy !== docUploader) return false;
    if (docDate !== "all") {
      const docTs = new Date(d.date).getTime();
      const now = Date.now();
      const days = docDate === "7" ? 7 : docDate === "30" ? 30 : 90;
      if (now - docTs > days * 24 * 60 * 60 * 1000) return false;
    }
    return true;
  });

  const parseDocSize = (size: string) => {
    const [rawValue, rawUnit = "B"] = size.split(" ");
    const value = Number(rawValue) || 0;
    const unit = rawUnit.toUpperCase();
    if (unit.startsWith("GB")) return value * 1024 * 1024 * 1024;
    if (unit.startsWith("MB")) return value * 1024 * 1024;
    if (unit.startsWith("KB")) return value * 1024;
    return value;
  };

  const sortedDocuments = [...filteredDocuments].sort((a, b) => {
    const dir = docSortDir === "asc" ? 1 : -1;
    if (docSortField === "name") return a.name.localeCompare(b.name) * dir;
    if (docSortField === "date") return (new Date(a.date).getTime() - new Date(b.date).getTime()) * dir;
    if (docSortField === "type") {
      const aType = a.name.split(".").pop()?.toLowerCase() || "";
      const bType = b.name.split(".").pop()?.toLowerCase() || "";
      return aType.localeCompare(bType) * dir || a.name.localeCompare(b.name) * dir;
    }
    if (docSortField === "size") return (parseDocSize(a.size) - parseDocSize(b.size)) * dir;
    return (a.uploadedBy || "").localeCompare(b.uploadedBy || "") * dir || a.name.localeCompare(b.name) * dir;
  });

  /* ──────────────────────────────────────────
     CONTENT RENDERERS
  ────────────────────────────────────────── */

  const renderDetailsTab = () => {
    const noteTabs = [
      { key: "office"   as const, label: "Job",      notes: noteData.office   },
      { key: "field"    as const, label: "Field",    notes: noteData.field    },
      { key: "internal" as const, label: "Internal", notes: noteData.internal },
    ];
    // Newest on top (M4-3, decision Nov 5).
    const activeNotes = [...(noteTabs.find(t => t.key === noteTab)?.notes ?? [])].sort((a, b) => {
      const d = new Date(b.date).getTime() - new Date(a.date).getTime();
      return Number.isFinite(d) && d !== 0 ? d : Number(b.id) - Number(a.id);
    });
    const SHOW_N = 5;
    const shownNotes = notesExpanded ? activeNotes : activeNotes.slice(0, SHOW_N);

    // "Duration" under Job period — derived from start/end time ("9:00 AM" →
    // "11:00 AM" = "2 hours"), so it stays correct when the schedule is edited.
    const jobDuration = (() => {
      const parse = (t: string) => {
        const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(t || "");
        if (!m) return null;
        let h = Number(m[1]) % 12;
        if ((m[3] || "").toUpperCase() === "PM") h += 12;
        return h * 60 + Number(m[2]);
      };
      const s = parse(job.startTime);
      const e = parse(job.endTime);
      if (s == null || e == null || e <= s) return "—";
      const mins = e - s;
      const h = Math.floor(mins / 60);
      const mm = mins % 60;
      if (h === 0) return `${mm} min`;
      return mm ? `${h}h ${mm}m` : `${h} hour${h === 1 ? "" : "s"}`;
    })();

    const handleSaveNote = () => {
      const trimmed = notesNewText.trim();
      if (!trimmed) return;
      const entry = { id: Date.now(), text: trimmed, date: formatRegionalDate(new Date()) };
      setNoteData((prev) => ({ ...prev, [noteTab]: [entry, ...prev[noteTab]] }));
      setNotesAdding(false);
      setNotesNewText("");
    };

    const handleSaveNoteEdit = () => {
      const trimmed = notesEditingText.trim();
      if (!trimmed) return;
      setNoteData((prev) => ({
        ...prev,
        [noteTab]: prev[noteTab].map((n) => n.id === notesEditingId ? { ...n, text: trimmed } : n),
      }));
      setNotesEditingId(null);
    };

    const handleDeleteNote = (id: number) => {
      setNoteData((prev) => ({ ...prev, [noteTab]: prev[noteTab].filter((n) => n.id !== id) }));
    };

    const panelHandle = (
      <ResizableHandle
        withHandle
        className="mx-2 w-1 rounded-full bg-transparent transition-colors hover:bg-[#D8DEE8] data-[resize-handle-active]:bg-[#C5D5EC] after:w-3"
      />
    );

    return (
      <ResizablePanelGroup direction="horizontal" className="min-h-[440px] items-stretch">

        {/* ── Col 1: Job overview — ONE card per Figma, schedule lives inside it
            under the "Job period" sub-header. ── */}
        <ResizablePanel defaultSize={21} minSize={16} maxSize={32} className="min-w-0">
          <div className="h-full bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 pt-4">
              <span className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Job overview</span>
              {!isCompleted && (
              <button
                onClick={() => openEdit("overview")}
                className="w-8 h-8 flex items-center justify-center bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F5F7FA] transition-colors"
                aria-label="Edit job overview"
              >
                <span className="material-icons text-[#1A2332]" style={{ fontSize: "16px" }}>edit</span>
              </button>
              )}
            </div>
            <div className="p-4 space-y-4">
              {signMoments.length > 0 && (
                <div className="space-y-2.5 border-b border-[#E5E7EB] pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Client signatures</span>
                    <span className="min-w-0 truncate text-[12px] text-[#6B7280]">Settings → Jobs</span>
                  </div>
                  {signMoments.map((m) => {
                    const link = jobSignLinksStore.current(jobKey, m);
                    const state = link?.status === "signed" ? "signed" : link ? "waiting" : "notsent";
                    const badge = { signed: ["Signed", "#16803D", "#E6F7EB"], waiting: ["Waiting", "#B45309", "#FFF3D9"], notsent: ["Not sent", "#6B7280", "#F3F4F6"] }[state];
                    return (
                      <div key={m} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] text-[#6B7280]">{MOMENT_LABEL[m]}</span>
                          <span className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px]" style={{ fontWeight: 500, color: badge[1], backgroundColor: badge[2] }}>{badge[0]}</span>
                        </div>
                        {state === "signed" && link && (
                          <>
                            <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>{link.signedBy} · {fmtSignedAt(link.signedAt!)}</div>
                            <div className="text-[13px] text-[#6B7280]">{!link.location || link.location === "not shared" ? "Location not shared" : `Signed near ${link.location}`}</div>
                            <a href={signLinkUrl(link.token)} target="_blank" rel="noreferrer" className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>View signature</a>
                          </>
                        )}
                        {state === "waiting" && link && (
                          <>
                            <div className="text-[13px] text-[#6B7280]">Link sent {fmtSignedAt(link.sentAt)}{link.sentTo ? ` to ${link.sentTo}` : ""}</div>
                            <div className="flex gap-3">
                              <button type="button" onClick={() => sendSignLink(m)} className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>Resend link</button>
                              <button type="button" onClick={() => copySignLink(link.token)} className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>Copy link</button>
                            </div>
                          </>
                        )}
                        {state === "notsent" && (
                          <>
                            <div className="text-[13px] text-[#6B7280]">{m === "start" ? "Not sent yet." : "Send it when the work is done. The job can't be completed until it is signed."}</div>
                            <button type="button" onClick={() => sendSignLink(m)} className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>Send link</button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Job frequency</div>
                <div className="flex items-center gap-2">
                  <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.jobFrequency || "One-time"}</span>
                  {storeJob?.series && storeJob.status !== "Cancelled" && <span className="text-[12px] text-[#546478]" style={{ fontWeight: 500 }}>Visit {storeJob.series.index} of {storeJob.series.total}</span>}
                </div>
                {job.frequencyDetail && (
                  <div className="text-[14px] text-[#6B7280] leading-[20px]">{job.frequencyDetail}</div>
                )}
                {storeJob?.series && (
                  <button onClick={() => setSeriesDialog("visits")} className="mt-0.5 text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>See all visits</button>
                )}
              </div>
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Job title</div>
                <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.title}</div>
              </div>
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Job Type</div>
                <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.jobType}</div>
              </div>
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Assigned to</div>
                <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{assignedTo || "Unassigned"}{assignedTo ? " • Technician" : ""}</div>
              </div>
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Service Address</div>
                <div className="text-[14px] text-[#1A2332] leading-[20px]" style={{ fontWeight: 500 }}>
                  {job.address}<br />{job.city}, {job.state} {job.zip}
                </div>
                {job.gateCode && <div className="text-[14px] text-[#6B7280] leading-[20px]">Gate code: {job.gateCode}</div>}
              </div>

              {/* Job period — schedule block inside the same card (Figma) */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>Job period</span>
                {!isCompleted && (
                <button
                  onClick={() => openEdit("schedule")}
                  className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#F5F7FA] transition-colors"
                  aria-label="Edit job schedule"
                  title="Edit job period"
                >
                  <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "14px" }}>edit</span>
                </button>
                )}
              </div>
              <div>
                <div className="text-[14px] text-[#6B7280] leading-[20px]">Duration</div>
                <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{jobDuration}</div>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-4">
                <div>
                  <div className="text-[14px] text-[#6B7280] leading-[20px]">Start Date</div>
                  <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.startedOn || "—"}</div>
                </div>
                <div>
                  <div className="text-[14px] text-[#6B7280] leading-[20px]">End Date</div>
                  <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.endsOn || "—"}</div>
                </div>
                <div>
                  <div className="text-[14px] text-[#6B7280] leading-[20px]">Start Time</div>
                  <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.startTime || "—"}</div>
                </div>
                <div>
                  <div className="text-[14px] text-[#6B7280] leading-[20px]">End Time</div>
                  <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 500 }}>{job.endTime || "—"}</div>
                </div>
              </div>
            </div>
          </div>
        </ResizablePanel>

        {panelHandle}

        {/* ── Col 2: Notes panel — segmented sub-tabs per Figma ── */}
        <ResizablePanel defaultSize={26} minSize={22} maxSize={48} className="min-w-0">
        <div className="h-full bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col p-4 pb-0">
          {/* Header: segmented Job / Field / Internal tabs + bordered "+".
              The tab strip scrolls inside its own track when the panel gets
              narrow, so the "+" stays pinned INSIDE the card instead of being
              pushed out over the edge. */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <span className="sr-only">Notes</span>
            <div className="flex-1 min-w-0 overflow-x-auto scrollbar-hide">
              <div className="inline-flex items-center p-[3px] bg-[#F5F7FA] rounded-[10px] whitespace-nowrap">
                {noteTabs.map(tab => {
                  const active = noteTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      onClick={() => { setNoteTab(tab.key); setNotesExpanded(false); setNotesEditingId(null); }}
                      className="px-2 py-1 rounded-lg text-[14px] leading-[20px] transition-colors whitespace-nowrap"
                      style={{
                        fontWeight: 500,
                        background: active ? "#4A6FA5" : "transparent",
                        color: active ? "#FFFFFF" : "#6B7280",
                        boxShadow: active ? "0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)" : "none",
                      }}
                    >
                      {tab.label} ({tab.notes.length})
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              onClick={() => { setNotesAdding(true); setNotesNewText(""); }}
              aria-label="Add note"
              title="Add note"
              className="w-8 h-8 shrink-0 flex items-center justify-center bg-white border border-[#E5E7EB] rounded-lg hover:bg-[#F5F7FA] transition-colors"
            >
              <PlusIcon className="h-4 w-4 text-[#1A2332]" />
            </button>
          </div>

          {/* Add note form */}
          {notesAdding && (
            <div className="py-3 border-b border-[#E5E7EB]">
              <textarea
                autoFocus value={notesNewText} onChange={e => setNotesNewText(e.target.value)}
                placeholder="Write a note…" rows={3}
                className="w-full text-[13px] text-[#1A2332] border border-[#E5E7EB] rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-1 focus:ring-[#4A6FA5] bg-white placeholder:text-[#9CA3AF]"
              />
              <div className="flex gap-2 mt-2">
                <button onClick={handleSaveNote} disabled={!notesNewText.trim()}
                  className="h-7 px-3 bg-[#4A6FA5] hover:bg-[#3d5a85] disabled:opacity-40 text-white text-[12px] rounded-md" style={{ fontWeight: 500 }}>Save</button>
                <button onClick={() => { setNotesAdding(false); setNotesNewText(""); }}
                  className="h-7 px-3 text-[#546478] hover:bg-[#EDF0F5] text-[12px] rounded-md" style={{ fontWeight: 500 }}>Cancel</button>
              </div>
            </div>
          )}

          {/* Notes list — "Added <date>" + note text rows divided by borders */}
          {activeNotes.length === 0 && !notesAdding ? (
            <div className="py-8 text-center text-[12px] text-[#9CA3AF]">No {noteTabs.find(t=>t.key===noteTab)?.label.toLowerCase()} notes yet</div>
          ) : (
            <div className="flex-1 overflow-y-auto pt-1">
              {shownNotes.map((note: NoteEntry) => (
                <div key={note.id} className="py-4 border-b border-[#E5E7EB] group">
                  {notesEditingId === note.id ? (
                    <div>
                      <textarea
                        autoFocus
                        value={notesEditingText}
                        onChange={e => setNotesEditingText(e.target.value)}
                        rows={3}
                        className="w-full text-[13px] text-[#1A2332] border border-[#4A6FA5] rounded-lg px-3 py-2 resize-none focus:outline-none bg-white"
                      />
                      <div className="flex gap-2 mt-2">
                        <button onClick={handleSaveNoteEdit} disabled={!notesEditingText.trim()}
                          className="h-7 px-3 bg-[#4A6FA5] hover:bg-[#3d5a85] disabled:opacity-40 text-white text-[12px] rounded-md" style={{ fontWeight: 500 }}>Save</button>
                        <button onClick={() => setNotesEditingId(null)}
                          className="h-7 px-3 text-[#546478] hover:bg-[#EDF0F5] text-[12px] rounded-md" style={{ fontWeight: 500 }}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] text-[#6B7280] leading-[20px]">Added {note.date}</div>
                        <p className="text-[14px] text-[#1A2332] leading-[20px]" style={{ fontWeight: 500 }}>{note.text}</p>
                      </div>
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5">
                        <button
                          onClick={() => { setNotesEditingId(note.id); setNotesEditingText(note.text); }}
                          aria-label="Edit note" title="Edit note"
                          className="w-6 h-6 flex items-center justify-center hover:bg-[#EDF0F5] rounded transition-colors"
                        >
                          <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "14px" }}>edit</span>
                        </button>
                        <button
                          onClick={() => handleDeleteNote(note.id)}
                          aria-label="Delete note" title="Delete note"
                          className="w-6 h-6 flex items-center justify-center hover:bg-[#FEF2F2] rounded transition-colors"
                        >
                          <span className="material-icons text-[#9CA3AF] hover:text-[#DC2626]" style={{ fontSize: "14px" }}>delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Show more */}
          {activeNotes.length > SHOW_N && (
            <button
              onClick={() => setNotesExpanded(v => !v)}
              className="w-full py-3 text-[14px] text-[#4A6FA5] hover:bg-[#F5F7FA] flex items-center justify-center gap-2 transition-colors"
              style={{ fontWeight: 500 }}
            >
              <span className="material-icons" style={{ fontSize: "16px" }}>{notesExpanded ? "expand_less" : "expand_more"}</span>
              {notesExpanded ? "Show less" : `Show ${activeNotes.length - SHOW_N} more`}
            </button>
          )}

          {/* Custom fields (Settings → General → Custom fields → Jobs), at the bottom
              of the notes card and edited in place, as on the client page. */}
          <div className="shrink-0 pt-3 mt-2 pb-4 border-t border-[#E5E7EB]">
            <div className="text-[14px] text-[#1A2332] mb-2" style={{ fontWeight: 600 }}>Custom Fields</div>
            <CustomFieldInputs
              entity="jobs"
              columns={1}
              idPrefix={`job-${id}`}
              values={jobCustomFields}
              onChange={setJobCustomFields}
            />
          </div>
        </div>
        </ResizablePanel>

        {panelHandle}

        {/* ── Col 3: Documents — Figma: search + filter selects, thumbnail list
            on the left, large preview with pager on the right. ── */}
        <ResizablePanel defaultSize={53} minSize={34} className="min-w-0">
        <JobMediaGallery jobKey={jobKey} techFirst={(job.assignedTo || "").split(" ")[0]} />
        </ResizablePanel>
      </ResizablePanelGroup>
    );
  };

  const renderEstimatesTab = () => (
    <>
      <div className="flex items-center justify-between gap-2 mb-5">
        <h3 className="text-[15px] text-[#1A2332]" style={{ fontWeight: 600 }}>Estimates</h3>
        <button type="button" aria-label="Create estimate" title="Create estimate"
          onClick={() => navigate(`/estimates/new?client=${encodeURIComponent(job.client)}&job=${encodeURIComponent(job.jobNumber)}&returnTo=${encodeURIComponent(jobReturnUrl("estimates"))}`)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4A6FA5] hover:bg-[#EEF3FA] transition-colors">
          <PlusIcon className="h-5 w-5" />
        </button>
      </div>
      {jobEstimates.length === 0 ? (
        <div className="text-center py-12">
          <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>request_quote</span>
          <div className="text-[13px] text-[#9CA3AF]">No estimates linked to this job yet.</div>
        </div>
      ) : (
        <div className="space-y-2">
          {jobEstimates.map((e) => (
            <button
              key={e.id}
              onClick={() => navigate(`/estimates/${e.id}?returnTo=${encodeURIComponent(jobReturnUrl("estimates"))}`)}
              className="w-full flex items-center justify-between border border-[#E5E7EB] rounded-lg px-4 py-3 hover:bg-[#F9FAFB] text-left transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[14px] text-[#4A6FA5]" style={{ fontWeight: 500 }}>{e.estimateNumber}</div>
                <div className="text-[12px] text-[#6B7280] truncate">{e.estimateName || e.clientName} · {e.status}</div>
              </div>
              <div className="text-[14px] text-[#1A2332] shrink-0" style={{ fontWeight: 500 }}>
                ${e.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </button>
          ))}
        </div>
      )}
    </>
  );

  const renderInvoicesTab = () => (
    <>
      <div className="flex items-center justify-between gap-2 mb-5">
        <h3 className="text-[15px] text-[#1A2332]" style={{ fontWeight: 600 }}>Invoices</h3>
        <div className="flex items-center gap-1">
          <button type="button" title="Collect a payment for this customer"
            onClick={() => navigate(`/payments/new?client=${encodeURIComponent(job.client)}&job=${encodeURIComponent(job.jobNumber)}&returnTo=${encodeURIComponent(jobReturnUrl('invoices'))}`)}
            className="h-8 px-3 rounded-lg text-[13px] text-[#4A6FA5] hover:bg-[#EEF3FA] inline-flex items-center gap-1.5 transition-colors" style={{ fontWeight: 500 }}>
            <span className="material-icons" style={{ fontSize: "16px" }}>account_balance_wallet</span>
            Collect payment
          </button>
          <button type="button" aria-label="Create invoice" title="Create invoice"
            onClick={() => navigate(`/invoices/new?fromJob=${storeJob?.id ?? ''}&client=${encodeURIComponent(job.client)}&returnTo=${encodeURIComponent(jobReturnUrl('invoices'))}`)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4A6FA5] hover:bg-[#EEF3FA] transition-colors">
            <PlusIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
      {jobInvoices.length > 0 ? (
        jobInvoices.map((inv) => (
          <button key={inv.id} onClick={() => navigate(`/invoices/${inv.id}`)} className="w-full flex items-center justify-between border border-[#E5E7EB] rounded-lg px-4 py-3 hover:bg-[#F9FAFB] text-left transition-colors mb-2">
            <div>
              <div className="text-[14px] text-[#4A6FA5]" style={{ fontWeight: 500 }}>{inv.number}</div>
              <div className="text-[12px] text-[#6B7280]">{inv.status} · ${inv.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
            <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "18px" }}>chevron_right</span>
          </button>
        ))
      ) : (
        <div className="text-center py-12">
          <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>receipt_long</span>
          <div className="text-[13px] text-[#9CA3AF]">No invoices for this job yet.</div>
        </div>
      )}
    </>
  );

  const renderItemsTab = () => (
    <>
      <div className="flex items-center justify-between gap-2 mb-5">
        <h3 className="text-[15px] text-[#1A2332]" style={{ fontWeight: 600 }}>Products & Services</h3>
        <button
          type="button"
          aria-label="Add line item"
          title="Add line item"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4A6FA5] hover:bg-[#EEF3FA] transition-colors"
        >
          <PlusIcon className="h-5 w-5" />
        </button>
      </div>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-[#E5E7EB]">
            <th className="text-left py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Line Item</th>
            <th className="text-center py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Qty</th>
            <th className="text-center py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }} title="What the item costs us: technician pay on a service, the supplier price on materials and equipment">Unit Cost</th>
            <th className="text-center py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Unit Price</th>
            <th className="text-right py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {jobLineItems.map((li, idx) => (
            <tr key={idx} className="border-b border-[#F3F4F6]">
              <td className="py-3">
                <div className="text-[#1A2332]" style={{ fontWeight: 500 }}>{li.name}</div>
                <div className="text-[12px] text-[#9CA3AF] mt-0.5">{li.description}</div>
              </td>
              <td className="text-center py-3 text-[#374151]">{li.quantity}</td>
              <td className="text-center py-3 text-[#374151]">${li.unitCost.toFixed(2)}</td>
              <td className="text-center py-3 text-[#374151]">${li.unitPrice.toFixed(2)}</td>
              <td className="text-right py-3 text-[#1A2332]" style={{ fontWeight: 500 }}>${li.total.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end gap-8 pt-4 mt-2 border-t border-[#E5E7EB]">
        <div className="flex flex-col items-end gap-1">
          <div className="text-[11px] text-[#9CA3AF] uppercase tracking-wide" style={{ fontWeight: 600 }}>Total Cost</div>
          <div className="text-[14px] text-[#374151]" style={{ fontWeight: 500 }}>${totalCost.toFixed(2)}</div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="text-[11px] text-[#9CA3AF] uppercase tracking-wide" style={{ fontWeight: 600 }}>Total Price</div>
          <div className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>${financials.totalPrice.toFixed(2)}</div>
        </div>
      </div>
    </>
  );

  const renderExpenseTab = () => (
    <>
      <div className="flex items-center justify-between gap-2 mb-5">
        <h3 className="text-[15px] text-[#1A2332]" style={{ fontWeight: 600 }}>Expenses</h3>
        <button
          type="button"
          onClick={() => navigate(`/expenses/new?fromJob=${encodeURIComponent(job.jobNumber)}&jobTitle=${encodeURIComponent(job.title)}${job.linkedInvoice ? `&fromInvoice=${encodeURIComponent(job.linkedInvoice.id)}` : ""}&returnTo=${encodeURIComponent(jobReturnUrl("expense"))}`)}
          aria-label="Add expense"
          title="Add expense"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#4A6FA5] hover:bg-[#EEF3FA] transition-colors"
        >
          <PlusIcon className="h-5 w-5" />
        </button>
      </div>
      {jobExpenses.length > 0 ? (
        <>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-[#E5E7EB]">
                <th className="text-left py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Item</th>
                <th className="text-left py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Category</th>
                <th className="text-left py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Description</th>
                <th className="text-left py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Date</th>
                <th className="text-right py-2 text-[11px] uppercase tracking-wide text-[#9CA3AF]" style={{ fontWeight: 600 }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {jobExpenses.map((exp) => (
                <tr key={exp.id} className="border-b border-[#F3F4F6]">
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      <span className="material-icons text-[#6B7280]" style={{ fontSize: "18px" }}>receipt</span>
                      <span className="text-[#1A2332]" style={{ fontWeight: 500 }}>{exp.item}</span>
                    </div>
                  </td>
                  <td className="py-3"><ExpenseCategoryTag category={exp.category} /></td>
                  <td className="py-3 text-[#374151]">{exp.description}</td>
                  <td className="py-3 text-[#374151]">{exp.date}</td>
                  <td className="py-3 text-right text-[#1A2332]" style={{ fontWeight: 500 }}>${exp.amount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end pt-3 mt-2 border-t border-[#E5E7EB]">
            <div className="flex flex-col items-end gap-1">
              <div className="text-[11px] text-[#9CA3AF] uppercase tracking-wide" style={{ fontWeight: 600 }}>Total</div>
              <div className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>${expenseTotal.toFixed(2)}</div>
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-8">
          <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>receipt_long</span>
          <div className="text-[13px] text-[#9CA3AF]">No expenses recorded</div>
        </div>
      )}
    </>
  );

  const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const TabEmpty = ({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) => (
    <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
      <span className="material-icons mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F5F7FA] text-[#9CA3AF]" style={{ fontSize: "24px" }}>{icon}</span>
      <div className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>{title}</div>
      <div className="mt-1 text-[14px] text-[#6B7280]">{subtitle}</div>
    </div>
  );

  const renderFigmaEstimatesTab = () => (
    <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
        <div className="relative w-[260px]"><span className="material-icons absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" style={{ fontSize: "16px" }}>search</span><input placeholder="Search estimates..." className="h-9 w-full rounded-lg border border-[#E5E7EB] pl-8 pr-3 text-[13px] outline-none focus:border-[#4A6FA5]" /></div>
        <select className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px]"><option>Status: All</option></select>
        <select className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px]"><option>Date: All time</option></select>
        <button className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] hover:bg-[#F9FAFB]"><span className="material-icons" style={{ fontSize: "16px" }}>filter_alt</span>Filter</button>
        {!isCompleted && <button onClick={() => navigate(`/estimates/new?client=${encodeURIComponent(job.client)}&job=${encodeURIComponent(job.jobNumber)}&returnTo=${encodeURIComponent(jobReturnUrl("estimates"))}`)} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4A6FA5] px-3 text-[13px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 600 }}>Add estimate<span className="material-icons" style={{ fontSize: "15px" }}>keyboard_arrow_down</span></button>}
      </div>
      {jobEstimates.length === 0 ? <TabEmpty icon="request_quote" title="No estimates yet" subtitle="Add an estimate to outline the scope and cost of this job" /> : (
        <>
          <table className="w-full text-[14px]">
            <thead className="bg-[#F5F7FA]"><tr className="border-b border-[#E5E7EB] text-left text-[#1A2332]"><th className="w-10 px-4 py-3"><input type="checkbox" className="h-4 w-4 accent-[#4A6FA5]" /></th><th className="px-4 py-3">Estimate</th><th className="px-4 py-3">Created by</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Amount</th><th className="w-10 px-4 py-3" /></tr></thead>
            <tbody>{jobEstimates.map((e) => <tr key={e.id} className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"><td className="px-4 py-4"><input type="checkbox" className="h-4 w-4 accent-[#4A6FA5]" /></td><td className="px-4 py-4"><button onClick={() => navigate(`/estimates/${e.id}?returnTo=${encodeURIComponent(jobReturnUrl("estimates"))}`)} className="text-left"><div className="text-[#4A6FA5]" style={{ fontWeight: 500 }}>{e.estimateNumber}</div><div className="text-[13px] text-[#6B7280]">{e.estimateName || e.clientName}</div></button></td><td className="px-4 py-4 text-[#6B7280]">{(e as { createdBy?: string }).createdBy || "You"}</td><td className="px-4 py-4"><span className="rounded-lg bg-[#DCFCE7] px-2 py-0.5 text-[12px] text-[#16A34A]" style={{ fontWeight: 500 }}>{e.status}</span></td><td className="px-4 py-4 text-right">{money(e.amount)}</td><td className="px-4 py-4"><KebabMenu><KebabItem icon="visibility">Preview estimate</KebabItem><KebabItem icon="send">Send to client</KebabItem><KebabItem icon="receipt">Make invoice</KebabItem><KebabSeparator /><KebabItem icon="content_copy">Duplicate</KebabItem><KebabItem icon="open_in_new">Open in new tab</KebabItem></KebabMenu></td></tr>)}</tbody>
          </table>
          <div className="border-t border-[#E5E7EB] px-4 py-3 text-right text-[13px] text-[#6B7280]">Rows per page: 10 · 1-{jobEstimates.length} of {jobEstimates.length}</div>
        </>
      )}
    </div>
  );

  const renderFigmaInvoicesTab = () => (
    <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
      <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
        <div className="relative w-[260px]"><span className="material-icons absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" style={{ fontSize: "16px" }}>search</span><input placeholder="Search invoices..." className="h-9 w-full rounded-lg border border-[#E5E7EB] pl-8 pr-3 text-[13px] outline-none focus:border-[#4A6FA5]" /></div>
        <select className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px]"><option>Status: All</option></select><select className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px]"><option>Date: All time</option></select><select className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px]"><option>Invoices: All</option></select>
        <button className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 text-[13px] hover:bg-[#F9FAFB]"><span className="material-icons" style={{ fontSize: "16px" }}>filter_alt</span>Filter</button>
        <button onClick={() => navigate(`/invoices/new?fromJob=${storeJob?.id ?? ''}&client=${encodeURIComponent(job.client)}&returnTo=${encodeURIComponent(jobReturnUrl('invoices'))}`)} className="ml-auto h-9 rounded-lg bg-[#4A6FA5] px-3 text-[13px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 600 }}>Create invoice</button>
      </div>
      {jobInvoices.length === 0 && (job.demoInvoices ?? []).length > 0 ? (
        <table className="w-full text-[14px]"><thead className="bg-[#F5F7FA]"><tr className="border-b border-[#E5E7EB] text-left text-[#1A2332]"><th className="px-4 py-3">Number</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Note</th></tr></thead>
          <tbody>{(job.demoInvoices as { key: string; number: string; status: string; date: string; dueDate: string; total: number; balance: number; memo: string }[]).map((inv) => {
            const refused = syncIssuesStore.forJob(jobKey).some((p) => p.invoiceKey === inv.key && !p.resolution);
            return <tr key={inv.key} className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"><td className="px-4 py-4"><button onClick={() => navigate(`/invoices/${inv.key}`)} className="text-[#4A6FA5]" style={{ fontWeight: 500 }}>{inv.number}</button></td><td className="px-4 py-4"><span className="rounded-lg bg-[#DCFCE7] px-2 py-0.5 text-[12px] text-[#16A34A]" style={{ fontWeight: 500 }}>{inv.status}</span>{refused && <span className="ml-1.5 inline-flex items-center gap-1 rounded-lg bg-[#FEE2E2] px-2 py-0.5 text-[12px] text-[#DC2626]" style={{ fontWeight: 600 }}><span className="material-icons" style={{ fontSize: 13 }}>sync_problem</span>Payment not accepted</span>}</td><td className="px-4 py-4 text-[#6B7280]">{inv.date}</td><td className="px-4 py-4 text-[#6B7280]">{inv.dueDate}</td><td className="px-4 py-4 text-right">{money(inv.total)}</td><td className="px-4 py-4 text-right text-[#16A34A]">{money(inv.balance)}</td><td className="px-4 py-4 text-[#6B7280]">{inv.memo || "-"}</td></tr>;
          })}</tbody></table>
      ) : jobInvoices.length === 0 ? <TabEmpty icon="receipt_long" title="No invoices yet" subtitle="Create an invoice to bill for this job" /> : (
        <>
          <table className="w-full text-[14px]"><thead className="bg-[#F5F7FA]"><tr className="border-b border-[#E5E7EB] text-left text-[#1A2332]"><th className="px-4 py-3">Number</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Due date</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Note</th><th className="w-10 px-4 py-3" /></tr></thead><tbody>{jobInvoices.map((inv) => <tr key={inv.id} className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]"><td className="px-4 py-4"><button onClick={() => navigate(`/invoices/${inv.id}`)} className="text-[#4A6FA5]" style={{ fontWeight: 500 }}>{inv.number}</button></td><td className="px-4 py-4"><span className="rounded-lg bg-[#DCFCE7] px-2 py-0.5 text-[12px] text-[#16A34A]" style={{ fontWeight: 500 }}>{inv.status}</span></td><td className="px-4 py-4 text-[#6B7280]">{inv.date}</td><td className="px-4 py-4 text-[#6B7280]">{inv.dueDate}</td><td className="px-4 py-4 text-right">{money(inv.total)}</td><td className={`px-4 py-4 text-right ${inv.balance === 0 ? "text-[#16A34A]" : "text-[#DC2626]"}`}>{money(inv.balance)}</td><td className="px-4 py-4 text-[#6B7280]">{inv.memo || inv.noteToCustomer || "-"}</td><td className="px-4 py-4"><KebabMenu><KebabItem icon="send">Send to client</KebabItem><KebabItem icon="swap_horiz">Change status</KebabItem><KebabSeparator /><KebabItem icon="content_copy">Duplicate</KebabItem><KebabSeparator /><KebabItem icon="block">Void</KebabItem><KebabItem icon="archive">Archive</KebabItem></KebabMenu></td></tr>)}</tbody></table>
          <div className="border-t border-[#E5E7EB] px-4 py-3 text-right text-[13px] text-[#6B7280]">Rows per page: 10 · 1-{jobInvoices.length} of {jobInvoices.length}</div>
        </>
      )}
    </div>
  );

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [seriesDialog, setSeriesDialog] = useState<null | "visits" | "change" | "cancel">(null);
  // Items tab (Figma 497:45865). Unit price is a field (tasks 9225 / 9226): the
  // office charges what it actually sold for; the catalog is not touched. Tax is
  // shown as an amount and each row total includes it. A completed job is read-only.
  // Adjust price (9227 / 9228) adds one "Discount" line; item prices stay.
  const renderFigmaItemsTab = () => {
    const rate = (storeJob?.taxRate ?? 7.5) / 100;
    const locked = isCompleted;
    const items = jobLineItems.filter((li) => !li.isDiscount);
    const discountLine = jobLineItems.find((li) => li.isDiscount);
    const lineTax = (li: JobLineItem) => (li.isDiscount || li.taxable === false ? 0 : li.total * rate);
    const subtotal = items.reduce((sum, li) => sum + li.total, 0);
    const taxableAmount = items.filter((li) => li.taxable !== false).reduce((sum, li) => sum + li.total, 0);
    const tax = taxableAmount * rate;
    const listPrice = subtotal + tax;
    const discount = discountLine ? -discountLine.total : 0;
    const catalogRate = (li: JobLineItem) => li.catalogPrice ?? catalogItems.find((c) => c.name === li.name)?.rate;
    const setPrice = (idx: number, price: number) => {
      setJobLines(jobLineItems.map((li, i) => i === idx ? { ...li, unitPrice: price, total: Math.round(li.quantity * price * 100) / 100, catalogPrice: li.catalogPrice ?? catalogRate(li) } : li));
    };
    const setQty = (idx: number, qty: number) => {
      setJobLines(jobLineItems.map((li, i) => i === idx ? { ...li, quantity: qty, total: Math.round(qty * li.unitPrice * 100) / 100 } : li));
    };
    const removeLine = (idx: number) => {
      const li = jobLineItems[idx];
      setJobLines(jobLineItems.filter((_, i) => i !== idx));
      if (li.isDiscount) toast.success("Discount removed — the price is back to the sum of the items");
    };
    const applyPrice = (newPrice: number) => {
      const amount = Math.round((listPrice - newPrice) * 100) / 100;
      const line: JobLineItem = {
        name: DISCOUNT_LINE_NAME, description: discountLineDescription(), quantity: 1,
        unitPrice: -amount, unitCost: 0, total: -amount, taxable: false, isDiscount: true,
      };
      setJobLines([...items, line]);
      setAdjustOpen(false);
      toast.success(`Price adjusted to ${money(newPrice)} — Discount −${money(amount)}`);
    };
    const priceCell = (li: JobLineItem, idx: number) => {
      if (li.isDiscount) return <span className="text-[#9CA3AF]">—</span>;
      if (locked) return money(li.unitPrice);
      const cat = catalogRate(li);
      return (
        <div className="inline-flex flex-col items-end">
          <div className="relative">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[13px] text-[#9CA3AF]">$</span>
            <input
              type="number" min={0} step="0.01" value={li.unitPrice}
              onChange={(e) => setPrice(idx, Math.max(0, Number(e.target.value) || 0))}
              aria-label={`Unit price of ${li.name}`}
              className="h-8 w-[96px] rounded-lg border border-[#E5E7EB] pl-5 pr-2 text-right text-[13px] outline-none focus:border-[#4A6FA5] focus:ring-2 focus:ring-[#4A6FA5]/20"
            />
          </div>
          {cat != null && Math.abs(cat - li.unitPrice) > 0.004 && <span className="mt-0.5 text-[11px] text-[#8899AA]">Catalog {money(cat)}</span>}
        </div>
      );
    };
    const signed = (n: number) => (n < 0 ? `−${money(-n)}` : money(n));
    return (
      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
          <h3 className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Products & Services</h3>
          {!locked && <button onClick={() => setItemPickerOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#4A6FA5] px-3 text-[13px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 600 }}><PlusIcon className="h-4 w-4" />Add Item</button>}
        </div>
        {jobLineItems.length === 0 ? <TabEmpty icon="inventory_2" title="No items yet" subtitle="Add items to track products and services for this job" /> : (
          <>
            <table className="w-full text-[14px]">
              <thead className="bg-[#F5F7FA]"><tr className="border-b border-[#E5E7EB] text-left text-[#1A2332]"><th className="px-4 py-3">Item</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Quantity</th><th className="px-4 py-3 text-right">Unit price</th><th className="px-4 py-3 text-right">Unit cost</th><th className="px-4 py-3 text-right">Tax</th><th className="px-4 py-3 text-right">Total</th><th className="w-10 px-4 py-3" /></tr></thead>
              <tbody>{jobLineItems.map((li, idx) => (
                <tr key={idx} className="border-b border-[#E5E7EB] last:border-0">
                  <td className="px-4 py-4"><div className="text-[#1A2332]" style={{ fontWeight: 500 }}>{li.name}</div><div className="text-[13px] text-[#6B7280]">{li.description}</div></td>
                  <td className="px-4 py-4 text-[#6B7280]">{li.isDiscount ? "—" : li.itemType || "—"}</td>
                  <td className="px-4 py-4">{li.isDiscount ? <span className="text-[#9CA3AF]">—</span> : <input type="number" min={1} readOnly={locked} value={li.quantity} onChange={(e) => setQty(idx, Math.max(1, Number(e.target.value) || 1))} className="h-8 w-[72px] rounded-lg border border-[#E5E7EB] px-2 text-[13px] outline-none focus:border-[#4A6FA5]" />}</td>
                  <td className="px-4 py-4 text-right" style={{ fontVariantNumeric: "tabular-nums" }}>{priceCell(li, idx)}</td>
                  <td className="px-4 py-4 text-right text-[#6B7280]" style={{ fontVariantNumeric: "tabular-nums" }}>{li.isDiscount ? "—" : money(li.unitCost)}</td>
                  <td className="px-4 py-4 text-right text-[#6B7280]" style={{ fontVariantNumeric: "tabular-nums" }}>{li.isDiscount ? "—" : money(lineTax(li))}</td>
                  <td className="px-4 py-4 text-right" style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{signed(li.total + lineTax(li))}</td>
                  <td className="px-4 py-4 text-right">{!locked && <button onClick={() => removeLine(idx)} aria-label={`Remove ${li.name}`} className="h-8 w-8 rounded-lg text-[#9CA3AF] hover:bg-[#FEE2E2] hover:text-[#DC2626]"><span className="material-icons" style={{ fontSize: "16px" }}>delete</span></button>}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="border-t border-[#E5E7EB] bg-[#F5F7FA] px-4 py-4">
              <div className="ml-auto w-[300px] space-y-2 text-[13px]" style={{ fontVariantNumeric: "tabular-nums" }}>
                <div className="flex justify-between text-[#6B7280]"><span>Subtotal</span><span className="text-[#1A2332]">{money(subtotal)}</span></div>
                <div className="flex justify-between text-[#6B7280]"><span>Taxable amount</span><span className="text-[#1A2332]">{money(taxableAmount)}</span></div>
                <div className="flex justify-between text-[#6B7280]"><span>Tax ({+(rate * 100).toFixed(2)}%)</span><span className="text-[#1A2332]">{money(tax)}</span></div>
                {discountLine && <div className="flex justify-between text-[#6B7280]"><span>Discount</span><span className="text-[#1A2332]">−{money(discount)}</span></div>}
                <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-2 text-[#1A2332]" style={{ fontWeight: 600 }}>
                  {/* Only roles with "Adjust price" see it (Manage team); the prototype acts as a manager. */}
                  {!locked && items.length > 0
                    ? <button onClick={() => setAdjustOpen(true)} className="text-[13px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>Adjust price</button>
                    : <span />}
                  <span><span className="mr-2 text-[#546478]" style={{ fontWeight: 500 }}>Total</span>{money(listPrice - discount)}</span>
                </div>
              </div>
            </div>
          </>
        )}
        {adjustOpen && (
          <AdjustPriceModal
            listPrice={Math.round(listPrice * 100) / 100}
            currentPrice={discountLine ? Math.round((listPrice - discount) * 100) / 100 : undefined}
            onApply={applyPrice}
            onClose={() => setAdjustOpen(false)}
          />
        )}
      </div>
    );
  };

  // Expenses tab (Figma 2909:43755) — toolbar with search + Categories/Date
  // quick filters + Filter, then the expense-record table (Number · Category ·
  // Vendor · Created date · Amount · Note) with a per-row kebab.
  const renderFigmaExpenseTab = () => {
    const rows = jobExpenses.filter(exp => {
      const q = expSearch.trim().toLowerCase();
      const matchesQuery = !q || `${exp.item} ${exp.description} ${exp.vendor ?? ""} ${exp.number ?? ""}`.toLowerCase().includes(q);
      return matchesQuery && (expCategory === "All" || exp.category === expCategory);
    });
    const createExpenseUrl = `/expenses/new?fromJob=${encodeURIComponent(job.jobNumber)}${job.linkedInvoice ? `&fromInvoice=${encodeURIComponent(job.linkedInvoice.id)}` : ""}&returnTo=${encodeURIComponent(jobReturnUrl("expense"))}`;
    return (
      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
        <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
          <div className="relative">
            <span className="material-icons absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" style={{ fontSize: "18px" }}>search</span>
            <input
              type="text" placeholder="Search expenses" value={expSearch}
              onChange={e => setExpSearch(e.target.value)}
              className="h-9 w-[240px] rounded-lg border border-[#E5E7EB] pl-10 pr-3 text-[13px] outline-none focus:border-[#4A6FA5]"
            />
          </div>
          <select
            value={expCategory}
            onChange={e => setExpCategory(e.target.value)}
            className={`h-9 rounded-lg border pl-3 pr-7 text-[13px] bg-white cursor-pointer focus:outline-none ${expCategory !== "All" ? "border-[#4A6FA5] text-[#4A6FA5]" : "border-[#E5E7EB] text-[#546478]"}`}
          >
            <option value="All">Categories: All</option>
            {expenseCategories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select disabled className="h-9 rounded-lg border border-[#E5E7EB] pl-3 pr-7 text-[13px] bg-white text-[#546478]">
            <option>Date: All time</option>
          </select>
          <div className="ml-auto">
            <button
              onClick={() => navigate(createExpenseUrl)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-[13px] text-[#1A2332] hover:bg-[#F5F7FA] transition-colors"
              style={{ fontWeight: 600 }}
            >
              <PlusIcon className="h-4 w-4" />
              Create expense
            </button>
          </div>
        </div>
        {rows.length === 0 ? (
          <TabEmpty icon="receipt_long" title={jobExpenses.length === 0 ? "No expenses yet" : "No expenses match your filters"} subtitle={jobExpenses.length === 0 ? "Create an expense to track job costs" : "Try a different search or category"} />
        ) : (
          <>
            <table className="w-full text-[14px]">
              <thead className="bg-[#F9FAFB]">
                <tr className="border-b border-[#E5E7EB] text-left text-[13px] text-[#546478]">
                  <th className="px-4 py-3" style={{ fontWeight: 600 }}>Number</th>
                  <th className="px-4 py-3" style={{ fontWeight: 600 }}>Category</th>
                  <th className="px-4 py-3" style={{ fontWeight: 600 }}>Vendor</th>
                  <th className="px-4 py-3" style={{ fontWeight: 600 }}>Created date</th>
                  <th className="px-4 py-3 text-right" style={{ fontWeight: 600 }}>Amount</th>
                  <th className="px-4 py-3" style={{ fontWeight: 600 }}>Note</th>
                  <th className="w-12 px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((exp) => (
                  <tr key={exp.id} className="border-b border-[#F1F3F7] last:border-0 hover:bg-[#F9FAFB]">
                    <td className="px-4 py-3.5 text-[#4A6FA5]" style={{ fontWeight: 500 }}>{exp.number ?? `E-${1000 + exp.id}`}</td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 text-[13px]" style={{ color: expenseCategoryColors[exp.category ?? ""] ?? "#546478" }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: expenseCategoryColors[exp.category ?? ""] ?? "#546478" }} />
                        {exp.category ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[#546478]">{exp.vendor ?? "—"}</td>
                    <td className="px-4 py-3.5 text-[#546478]">{exp.date}</td>
                    <td className="px-4 py-3.5 text-right text-[#1A2332]" style={{ fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>{money(exp.amount)}</td>
                    <td className="px-4 py-3.5 text-[#546478]">{exp.description}</td>
                    <td className="px-4 py-3.5 text-right">
                      <KebabMenu triggerClassName="h-8 w-8 rounded-lg text-[#9CA3AF] hover:bg-[#F5F7FA] flex items-center justify-center">
                        <KebabItem icon="visibility" onClick={() => navigate("/expenses")}>View expense</KebabItem>
                        <KebabItem icon="edit" onClick={() => navigate("/expenses")}>Edit</KebabItem>
                        <KebabSeparator />
                        <KebabItem icon="link_off" destructive>Unlink from job</KebabItem>
                      </KebabMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3">
              <span className="text-[13px] text-[#6B7280]">{rows.length} of {jobExpenses.length} expenses</span>
              <span className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>
                Total: {money(rows.reduce((a, e) => a + e.amount, 0))}
              </span>
            </div>
          </>
        )}
      </div>
    );
  };

  const renderFigmaActivityTab = () => {
    const signEvents = jobSignLinksStore.getSnapshot().filter((l) => l.jobKey === jobKey).flatMap((l, i) => {
      const what = l.moment === "start" ? "Authorization to proceed" : "Completion sign-off";
      const at = (iso: string) => ({ date: new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), time: new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) });
      const sent = { id: 200 + i * 2, icon: "forward_to_inbox", title: "Signing link sent", description: `${what} · to ${l.sentTo || "the client"}`, actor: "You", ...at(l.sentAt), tone: "#4A6FA5", ts: l.sentAt };
      const signed = l.status === "signed" && l.signedAt ? [{ id: 201 + i * 2, icon: "draw", title: `${what} signed`, description: `Signed by ${l.signedBy}${l.location && l.location !== "not shared" ? ` · near ${l.location}` : " · location not shared"}`, actor: l.signedBy || "Client", ...at(l.signedAt), tone: "#16A34A", ts: l.signedAt }] : [];
      return [...signed, sent];
    }).sort((a, b) => b.ts.localeCompare(a.ts));
    // From the technician app (M1-10b names the device; M3-3, M3-4; M2-6 rule still with Marek).
    const tFirst = (job.assignedTo || "Tom").split(" ")[0];
    const day = job.startedOn || "Mar 30, 2026";
    // The M2-8 case job (10511-J01) has its own story — the generic demo lines would contradict it.
    const appEvents = jobKey === "10511-J01" ? [] : [
      { id: 301, icon: "pause_circle", title: "Paused — Lunch", description: `From ${tFirst}'s phone (Samsung Galaxy S23)`, actor: tFirst, date: day, time: "12:00 PM", tone: "#64748B" },
      { id: 302, icon: "sync_problem", title: `Change from ${tFirst}'s tablet to Capacitor (2) not applied — the office changed it later (3, Helen, 10:00 AM)`, description: "", actor: tFirst, date: day, time: "10:05 AM", tone: "#D97706" },
      { id: 303, icon: "play_arrow", title: "Started by Helen Smith (office)", description: "", actor: "Helen Smith", date: day, time: "8:09 AM", tone: "#4A6FA5" },
      { id: 304, icon: "location_off", title: "Start blocked — 180 ft from the address", description: `${tFirst}'s phone (Samsung Galaxy S23)`, actor: tFirst, date: day, time: "8:05 AM", tone: "#DC2626" },
      { id: 305, icon: "navigation", title: `En route — from ${tFirst}'s phone (Samsung Galaxy S23)`, description: "", actor: tFirst, date: day, time: "7:45 AM", tone: "#0D9488" },
    ];
    // M2-8 — a payment the server refused from the technician app, and who handled it.
    const refusedEvents = syncIssuesStore.forJob(jobKey).flatMap((p, i) => {
      const r = p.resolution;
      return [
        ...(r ? [{ id: 400 + i * 2 + 1, icon: "check_circle", title: `Refused payment handled — ${resolutionLine(p)}`, description: `${money2(p.amount)} ${p.method.toLowerCase()} from ${p.technician} · by ${r.by}${r.note ? ` · ${r.note}` : ""} · ${p.technician.split(" ")[0]}'s app shows "Handled by the office"`, actor: r.by, date: dayOf(r.at), time: timeOf(r.at), tone: "#16A34A" }] : []),
        { id: 400 + i * 2, icon: "sync_problem", title: `Payment ${money2(p.amount)} ${p.method.toLowerCase()} not accepted — ${p.invoiceNumber} was already paid in full`, description: `Taken by ${p.technician} at ${timeOf(p.takenAt)} offline · reached the office ${timeOf(p.refusedAt)} from ${p.technician.split(" ")[0]}'s phone (${p.device})`, actor: p.technician, date: dayOf(p.refusedAt), time: timeOf(p.refusedAt), tone: "#DC2626" },
      ];
    });
    const activity = [
      ...refusedEvents,
      ...signEvents,
      ...appEvents,
      ...(reopenedAt ? [{
        id: 99,
        icon: "lock_open",
        title: "Job reopened",
        description: "Reopened by You · Completed → In Progress · the client's signature stays",
        actor: "You",
        date: reopenedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        time: reopenedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
        tone: "#D97706",
      }] : []),
      {
        id: 1,
        icon: "edit_note",
        title: "Job details updated",
        description: `${job.title} was updated by Peter Novak`,
        actor: "Peter Novak",
        date: job.startedOn || "Mar 30, 2026",
        time: "10:24 AM",
        tone: "#4A6FA5",
      },
      ...(job.linkedEstimate ? [{
        id: 2,
        icon: "request_quote",
        title: "Estimate linked",
        description: `${job.linkedEstimate.title} was linked to this job`,
        actor: "Office Admin",
        date: "Mar 30, 2026",
        time: "9:42 AM",
        tone: "#16A34A",
      }] : []),
      ...(job.expenses.length ? [{
        id: 3,
        icon: "receipt_long",
        title: "Expense added",
        description: `${job.expenses[0].item} expense was added`,
        actor: "Peter Novak",
        date: job.expenses[0].date,
        time: "9:18 AM",
        tone: "#F59E0B",
      }] : []),
    ];

    // Figma 2270:146078 — a plain "Activity" card: no toolbar, one row per
    // event with the timestamp right-aligned.
    return (
      <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-[16px] text-[#1A2332]" style={{ fontWeight: 600 }}>Activity</h3>
        {activity.length === 0 ? (
          <TabEmpty icon="history" title="No activity yet" subtitle="Activity for this job will appear here" />
        ) : (
          <div className="mt-2 divide-y divide-[#F1F3F7]">
            {activity.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-4 py-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="material-icons flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ fontSize: "18px", color: item.tone, backgroundColor: `${item.tone}1F` }}>{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-[14px] text-[#1A2332]" style={{ fontWeight: 600 }}>{item.title}</div>
                    <div className="mt-0.5 text-[13px] text-[#6B7280]">{item.description}</div>
                  </div>
                </div>
                <div className="shrink-0 text-[13px] text-[#6B7280] whitespace-nowrap">{item.date} {item.time}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderLaborTab = () => (
    <div className="text-center py-12">
      <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>engineering</span>
      <div className="text-[13px] text-[#9CA3AF]">Labor details coming soon</div>
    </div>
  );

  const renderFinanceTab = () => (
    <div className="text-center py-12">
      <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>attach_money</span>
      <div className="text-[13px] text-[#9CA3AF]">Financial summary coming soon</div>
    </div>
  );

  const renderDocumentsTab = () => (
    <div className="space-y-3">
      <div className="bg-white border border-[#E5E7EB] rounded-xl px-4 py-3 flex items-center gap-3">
        <div className="relative flex-1 max-w-[260px]">
          <span className="material-icons absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" style={{ fontSize: "15px" }}>search</span>
          <input
            type="text"
            value={docSearch}
            onChange={e => setDocSearch(e.target.value)}
            placeholder="Search documents..."
            className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[13px] text-[#1A2332] placeholder:text-[#9CA3AF] outline-none focus:border-[#4A6FA5] focus:bg-white"
          />
        </div>
        <select value={docDate} onChange={e => setDocDate(e.target.value)} className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#374151] outline-none focus:border-[#4A6FA5]">
          <option value="all">Date: All time</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </select>
        <select value={docCategory} onChange={e => setDocCategory(e.target.value)} className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#374151] outline-none focus:border-[#4A6FA5]">
          <option value="all">All Categories</option>
          <option value="Photos">Photos</option>
          <option value="Documents">Documents</option>
          <option value="Agreements">Agreements</option>
        </select>
        <select value={docUploader} onChange={e => setDocUploader(e.target.value)} className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#374151] outline-none focus:border-[#4A6FA5]">
          <option value="all">All uploaders</option>
          {uploaderOptions.map(u => <option key={u} value={u}>{u}</option>)}
        </select>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="h-8 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13px] text-[#374151] hover:bg-[#F5F7FA] flex items-center gap-1.5" style={{ fontWeight: 500 }}>
              <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "16px" }}>swap_vert</span>
              Sort
              <span className="material-icons text-[#9CA3AF]" style={{ fontSize: "16px" }}>expand_more</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[220px] p-1">
            {[
              { key: "name", label: "Name" },
              { key: "date", label: "Date" },
              { key: "type", label: "Type" },
              { key: "size", label: "Size" },
              { key: "uploadedBy", label: "Uploaded by" },
            ].map((item) => (
              <DropdownMenuItem key={item.key} className="h-9 px-3 text-[13px] text-[#374151] flex items-center gap-2.5 cursor-pointer" onClick={() => setDocSortField(item.key as typeof docSortField)}>
                <span className="w-4 text-[#4A6FA5]">{docSortField === item.key ? "•" : ""}</span>
                <span>{item.label}</span>
              </DropdownMenuItem>
            ))}
            <div className="h-px bg-[#E5E7EB] my-1" />
            <DropdownMenuItem className="h-9 px-3 text-[13px] text-[#374151] flex items-center gap-2.5 cursor-pointer" onClick={() => setDocSortDir("asc")}>
              <span className="w-4 text-[#4A6FA5]">{docSortDir === "asc" ? "•" : ""}</span>
              <span>Ascending</span>
            </DropdownMenuItem>
            <DropdownMenuItem className="h-9 px-3 text-[13px] text-[#374151] flex items-center gap-2.5 cursor-pointer" onClick={() => setDocSortDir("desc")}>
              <span className="w-4 text-[#4A6FA5]">{docSortDir === "desc" ? "•" : ""}</span>
              <span>Descending</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex-1" />
        <button
          type="button"
          className={`h-8 px-3 gap-1.5 text-[13px] bg-[#4A6FA5] hover:bg-[#3d5a85] text-white rounded-md inline-flex items-center justify-center transition-colors shrink-0 ${isDragOver ? "ring-2 ring-[#C5D5EC]" : ""}`}
          style={{ fontWeight: 600 }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setIsDragOver(false); handleFilesAdded(e.dataTransfer.files); }}
        >
          <span className="material-icons" style={{ fontSize: "16px" }}>upload</span>
          Upload
        </button>
      </div>

      <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => handleFilesAdded(e.target.files)} />

      {sortedDocuments.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl py-12 text-center">
          <span className="material-icons text-[#D1D5DB] mb-2 block" style={{ fontSize: "40px" }}>folder_open</span>
          <div className="text-[13px] text-[#9CA3AF]">
            {docSearch || docDate !== "all" || docCategory !== "all" || docUploader !== "all"
              ? "No documents match your filters"
              : "No documents yet"}
          </div>
        </div>
      ) : (() => {
        const safeIdx = Math.min(docPreviewIdx, Math.max(0, sortedDocuments.length - 1));
        const current = sortedDocuments[safeIdx];
        const totalPages = Math.ceil(sortedDocuments.length / DOCS_PER_PAGE);
        const safePage = Math.min(docsPage, Math.max(0, totalPages - 1));
        return (
          <>
            {selectedDocs.size > 0 && (
              <div className="bg-[#EEF3FA] border border-[#C5D5EC] rounded-lg px-4 py-2 flex items-center gap-3 mb-3">
                <span className="text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>{selectedDocs.size} selected</span>
                <button onClick={() => setSelectedDocs(new Set(sortedDocuments.map(f => f.id)))} className="text-[12px] text-[#4A6FA5] hover:underline" style={{ fontWeight: 500 }}>Select all</button>
                <button onClick={() => setSelectedDocs(new Set())} className="text-[12px] text-[#6B7280] hover:underline" style={{ fontWeight: 500 }}>Clear</button>
                <div className="flex-1" />
                <button onClick={() => setConfirmBulkDelete(true)} className="h-8 px-3 flex items-center gap-1.5 border border-[#FCA5A5] bg-white hover:bg-[#FEF2F2] rounded-md text-[13px] text-[#DC2626] transition-colors" style={{ fontWeight: 500 }}>
                  <span className="material-icons" style={{ fontSize: "16px" }}>delete_outline</span>
                  Delete selected
                </button>
              </div>
            )}

            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex" style={{ minHeight: "520px" }}>
              <div className={`${docPreviewPaneOpen ? "w-[240px] shrink-0 border-r border-[#F3F4F6]" : "flex-1"} flex flex-col`}>
                <div className="p-2.5 flex-1 overflow-y-auto">
                  {!docPreviewPaneOpen && (
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[12px] text-[#6B7280]" style={{ fontWeight: 500 }}>Preview hidden — click any file to reopen</span>
                      <button onClick={() => setDocPreviewPaneOpen(true)} className="h-7 px-2.5 inline-flex items-center gap-1 text-[12px] text-[#4A6FA5] border border-[#E5E7EB] rounded-md hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>
                        <span className="material-icons" style={{ fontSize: "14px" }}>visibility</span>
                        Show preview
                      </button>
                    </div>
                  )}
                  <div className={`grid gap-1.5 ${docPreviewPaneOpen ? "grid-cols-3" : "grid-cols-6 md:grid-cols-8 lg:grid-cols-10"}`}>
                    {sortedDocuments.slice(safePage * DOCS_PER_PAGE, safePage * DOCS_PER_PAGE + DOCS_PER_PAGE).map((file) => {
                      const globalIdx = sortedDocuments.indexOf(file);
                      const isActive = globalIdx === safeIdx;
                      const isSelected = selectedDocs.has(file.id);
                      return (
                        <button
                          key={file.id}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || selectedDocs.size > 0) {
                              toggleSelected(file.id);
                            } else {
                              setDocPreviewIdx(globalIdx);
                              if (!docPreviewPaneOpen) setDocPreviewPaneOpen(true);
                            }
                          }}
                          className={`group relative aspect-[4/3] rounded overflow-hidden border transition-all ${
                            isActive ? "border-[#4A6FA5] ring-2 ring-[#4A6FA5]/40" : isSelected ? "border-[#4A6FA5] ring-2 ring-[#4A6FA5]/30" : "border-[#E5E7EB] hover:border-[#C5D5EC]"
                          }`}
                          title={`${file.name}\n${file.size} · ${file.date}${file.uploadedBy ? ` · ${file.uploadedBy}` : ""}`}
                        >
                          {file.isImage && file.previewUrl ? (
                            <img src={file.previewUrl} alt={file.name} className="w-full h-full object-cover" />
                          ) : file.isImage ? (
                            <div className="w-full h-full flex items-center justify-center" style={{ background: file.previewGradient ?? "linear-gradient(135deg,#fde68a,#f59e0b)" }}>
                              <span className="material-icons text-white/70" style={{ fontSize: "14px" }}>image</span>
                            </div>
                          ) : (
                            <div className="w-full h-full flex items-center justify-center" style={{ backgroundColor: file.iconColor + "12" }}>
                              <span className="material-icons" style={{ fontSize: "14px", color: file.iconColor }}>{file.icon}</span>
                            </div>
                          )}
                          {file.category && (
                            <span className="absolute left-0.5 bottom-0.5 px-1 rounded text-[8px] text-white bg-[#16A34A]/80" style={{ fontWeight: 600 }}>{file.category.charAt(0)}</span>
                          )}
                          <span onClick={(e) => { e.stopPropagation(); toggleSelected(file.id); }} className={`absolute top-0.5 left-0.5 ${isSelected || selectedDocs.size > 0 ? "opacity-100" : "opacity-0 group-hover:opacity-100"} transition-opacity`}>
                            <input type="checkbox" checked={isSelected} onChange={() => toggleSelected(file.id)} onClick={(e) => e.stopPropagation()} className="w-3 h-3 accent-[#4A6FA5] cursor-pointer" aria-label={`Select ${file.name}`} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {totalPages > 1 && (
                  <div className="px-2.5 py-2 border-t border-[#F3F4F6] flex items-center justify-between text-[11px] text-[#6B7280]">
                    <button onClick={() => setDocsPage(p => Math.max(0, p - 1))} disabled={safePage === 0} className="px-1.5 py-0.5 disabled:opacity-40 hover:text-[#374151]">Prev</button>
                    <span className="tabular-nums">{safePage + 1} / {totalPages}</span>
                    <button onClick={() => setDocsPage(p => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1} className="px-1.5 py-0.5 disabled:opacity-40 hover:text-[#374151]">Next</button>
                  </div>
                )}
              </div>

              {docPreviewPaneOpen && (
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="relative bg-[#FAFBFC] p-4 flex-1 flex items-center justify-center">
                    <button onClick={() => setDocPreviewPaneOpen(false)} className="absolute top-3 left-3 z-10 h-8 w-8 rounded-md bg-white/90 hover:bg-white border border-[#E5E7EB] flex items-center justify-center transition-colors" title="Close preview" aria-label="Close preview">
                      <span className="material-icons text-[#546478]" style={{ fontSize: "18px" }}>close</span>
                    </button>
                    <button onClick={() => setDocPreviewIdx(i => (i - 1 + sortedDocuments.length) % sortedDocuments.length)} className="absolute left-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-white border border-[#E5E7EB] shadow-sm hover:bg-[#F5F7FA] flex items-center justify-center transition-colors" title="Previous">
                      <span className="material-icons text-[#546478]" style={{ fontSize: "20px" }}>chevron_left</span>
                    </button>
                    <div className="relative w-full max-w-[680px] aspect-[4/3] rounded-lg overflow-hidden bg-white border border-[#E5E7EB] flex items-center justify-center">
                      {current?.isImage && current.previewUrl ? (
                        <img src={current.previewUrl} alt={current.name} className="w-full h-full object-cover" />
                      ) : current?.isImage ? (
                        <div className="w-full h-full flex items-center justify-center" style={{ background: current.previewGradient ?? "linear-gradient(135deg,#fde68a,#f59e0b)" }}>
                          <span className="material-icons text-white/70" style={{ fontSize: "64px" }}>image</span>
                        </div>
                      ) : current ? (
                        <div className="flex flex-col items-center gap-2 text-center px-6">
                          <span className="material-icons" style={{ fontSize: "64px", color: current.iconColor, opacity: 0.85 }}>{current.icon}</span>
                          <div className="text-[13px] text-[#1A2332]" style={{ fontWeight: 500 }}>{current.name}</div>
                          <div className="text-[12px] text-[#9CA3AF]">{current.size} · {current.date}</div>
                        </div>
                      ) : null}
                      {current && (
                        <button onClick={() => setPreviewFileId(current.id)} className="absolute top-2 right-2 h-8 w-8 rounded-md bg-white/90 hover:bg-white border border-[#E5E7EB] flex items-center justify-center transition-colors" title="Open full preview">
                          <span className="material-icons text-[#546478]" style={{ fontSize: "18px" }}>open_in_full</span>
                        </button>
                      )}
                      {current?.category && (
                        <span className="absolute left-2 bottom-2 px-2 py-0.5 rounded-md text-[11px] text-white bg-[#16A34A]" style={{ fontWeight: 600 }}>{current.category}</span>
                      )}
                      <span className="absolute right-2 bottom-2 px-2 py-0.5 rounded-md text-[11px] text-white bg-black/60" style={{ fontWeight: 500 }}>{safeIdx + 1} / {sortedDocuments.length}</span>
                    </div>
                    <button onClick={() => setDocPreviewIdx(i => (i + 1) % sortedDocuments.length)} className="absolute right-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-white border border-[#E5E7EB] shadow-sm hover:bg-[#F5F7FA] flex items-center justify-center transition-colors" title="Next">
                      <span className="material-icons text-[#546478]" style={{ fontSize: "20px" }}>chevron_right</span>
                    </button>
                  </div>
                  {current && (
                    <div className="px-4 py-2 border-t border-[#F3F4F6] text-[12px] text-[#6B7280] truncate" title={current.name}>{current.name}</div>
                  )}
                </div>
              )}
            </div>
          </>
        );
      })()}

      <DocumentPreview
        file={previewFile}
        onClose={() => setPreviewFileId(null)}
        onRename={(id, newName) => setDocuments(prev => prev.map(d => d.id === id ? { ...d, name: newName } : d))}
        onDelete={(id) => setDocuments(prev => prev.filter(d => d.id !== id))}
      />

      {confirmBulkDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center" role="alertdialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setConfirmBulkDelete(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl w-[420px] max-w-[90vw] p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] flex items-center justify-center shrink-0">
                <span className="material-icons" style={{ fontSize: "20px", color: "#DC2626" }}>delete_outline</span>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[16px] text-[#1A2332] mb-1" style={{ fontWeight: 600 }}>Delete {selectedDocs.size} {selectedDocs.size === 1 ? "file" : "files"}?</h3>
                <p className="text-[13px] text-[#6B7280] leading-[18px]">The selected {selectedDocs.size === 1 ? "file" : "files"} will be permanently removed. This action cannot be undone.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmBulkDelete(false)} className="h-9 px-4 border border-[#D8DEE8] hover:bg-[#F5F7FA] text-[#546478] text-[13px] rounded-md transition-colors" style={{ fontWeight: 500 }}>Cancel</button>
              <button
                onClick={() => {
                  setDocuments(prev => prev.filter(d => !selectedDocs.has(d.id)));
                  setSelectedDocs(new Set());
                  setConfirmBulkDelete(false);
                }}
                className="h-9 px-4 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[13px] rounded-md transition-colors"
                style={{ fontWeight: 500 }}
              >
                Delete {selectedDocs.size}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case "details":       return renderDetailsTab();
      case "estimates":     return renderFigmaEstimatesTab();
      case "invoices":      return renderFigmaInvoicesTab();
      case "documents":     return renderDocumentsTab();
      case "items":         return renderFigmaItemsTab();
      case "labor":         return renderLaborTab();
      case "expense":       return renderFigmaExpenseTab();
      case "activity":      return renderFigmaActivityTab();
      case "finance":       return renderFinanceTab();
      default: return null;
    }
  };

  /* ──────────────────────────────────────────
     RENDER
  ────────────────────────────────────────── */
  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      {/* ── PAGE HEADER (back arrow + actions on gray, outside the white card) ── */}
      <div className="px-6 pt-6 pb-4 flex items-center gap-4">
        <button
          onClick={() => navigate("/jobs")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#546478] hover:bg-[#EDF0F5] transition-colors"
          style={{ fontWeight: 500 }}
          aria-label="Back to Jobs"
          title="Back to Jobs"
        >
          <span className="material-icons" style={{ fontSize: "18px" }}>arrow_back</span>
        </button>
        <h1 className="text-[24px] leading-[32px] text-[#1A2332]" style={{ fontWeight: 700 }}>Job details</h1>
      </div>

      {/* ── ONE BIG WHITE CARD CONTAINING EVERYTHING ── */}
      <div className="relative mx-6 mb-6 bg-white border border-[#E5E7EB] rounded-xl p-4 overflow-x-auto">
        {isCompleted && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-[#BBF0CC] bg-[#F0FDF4] px-3.5 py-2">
            <span className="flex items-center gap-2 text-[13px] text-[#14532D]"><span className="h-2 w-2 rounded-full bg-[#16A34A]" />This job is completed. Reopen it to change items, details or files.</span>
            {/* Only the highest Jobs level (admin) can reopen; the prototype acts as an admin. */}
            <button onClick={() => setReopenOpen(true)} className="h-8 shrink-0 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>Reopen job</button>
          </div>
        )}

        {/* M2-8 — a payment the server refused from the technician app */}
        <div className="-mt-4 mb-4 empty:hidden"><RefusedPaymentPanel where="job" jobKey={jobKey} /></div>

        {/* Summary content — left column has title/contact row, right column has compact KPIs */}
        <div className="flex min-w-[1190px] items-start gap-4">
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            {/* Row 1: Job number + status */}
            <div className="flex items-center gap-2">
              <h2 className="text-[20px] text-[#1A2332] leading-[27px]" style={{ fontFamily: "Geist", fontWeight: 600 }}>
                {job.client}
              </h2>
              <span className="text-[16px] text-[#6B7280] leading-[24px]" style={{ fontWeight: 400 }}>
                ({job.jobNumber})
              </span>
              {/* Status dropdown — unified detail-header pill (dot + 13px label + chevron) */}
              <div className="relative">
                <button
                  onClick={() => !isCompleted && setStatusDropdownOpen(!statusDropdownOpen)}
                  disabled={isCompleted}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] transition-colors ${isCompleted ? "cursor-default" : ""}`}
                  style={{ fontWeight: 600, backgroundColor: `${statusColor}18`, color: statusColor }}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: statusColor }} />
                  {displayStatus}
                  {!isCompleted && <span className="material-icons" style={{ fontSize: "14px" }}>arrow_drop_down</span>}
                </button>
                {statusDropdownOpen && (
                  <div className="absolute left-0 top-full mt-1 bg-white border border-[#E5E7EB] rounded-md shadow-lg z-50 w-[160px] py-1">
                    {JOB_STATUSES.map((s) => (
                      <button
                        key={s}
                        onClick={() => handleStatusChange(s)}
                        className="w-full text-left px-3 py-2 text-[13px] hover:bg-[#F3F4F6] flex items-center gap-2"
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: statusColors[s] }} />
                        <span style={{ color: statusColors[s], fontWeight: 500 }}>{s}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* M3-3: the pause reason from the app */}
              {currentStatus === "Paused" && fieldLive.pauseReasonsByKey[jobKey] && (
                <span className="rounded-lg bg-[#F1F5F9] px-2 py-1 text-[12px] text-[#475569]" style={{ fontWeight: 600 }}>Paused · {fieldLive.pauseReasonsByKey[jobKey]}</span>
              )}
              {/* M3-2 / M4-15: the client's sign-off — a label, not a status */}
              {(() => {
                const done = jobSignLinksStore.current(jobKey, "completion");
                if (!done) return null;
                return done.status === "signed"
                  ? <span className="inline-flex items-center gap-1 rounded-lg bg-[#E6F7EB] px-2 py-1 text-[12px] text-[#16803D]" style={{ fontWeight: 600 }}><span className="material-icons" style={{ fontSize: 14 }}>draw</span>Signed by {done.signedBy} · {clock(done.signedAt!)}</span>
                  : <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF3D9] px-2 py-1 text-[12px] text-[#B45309]" style={{ fontWeight: 600 }}><span className="material-icons" style={{ fontSize: 14 }}>forward_to_inbox</span>Sign-off link sent</span>;
              })()}
              {/* The same flags as on the board (M3-8, M3-4, M4-7b) */}
              {jobFlags.map((f) => (
                <span key={f.id} className="relative">
                  <button type="button" onClick={() => setFlagMenu(flagMenu === f.id ? null : f.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-2 py-1 text-[12px] text-[#92400E]" style={{ fontWeight: 600 }}>
                    <span className="material-icons" style={{ fontSize: 14 }}>flag</span>{flagText(f, fieldSettings)} · {clock(f.at)}
                  </button>
                  {flagMenu === f.id && (
                    <span className="absolute left-0 top-full z-50 mt-1 block w-[150px] overflow-hidden rounded-lg border border-[#E5E7EB] bg-white shadow-lg">
                      <button type="button" onClick={() => { fieldLiveStore.markSeen(f.id); setFlagMenu(null); }} className="flex w-full items-center gap-2 px-3 py-2 text-[13px] text-[#374151] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>
                        <span className="material-icons text-[#6B7280]" style={{ fontSize: 16 }}>done</span>Mark as seen
                      </button>
                    </span>
                  )}
                </span>
              ))}
            </div>

            {/* Row 2: Details row — address · phone · email · customer since · last service */}
            <div className="flex items-center gap-1 flex-wrap text-[14px]">
              <div className="flex items-center gap-2 pr-2">
                <span className="material-icons text-[#1A2332]" style={{ fontSize: "16px" }}>location_on</span>
                <span className="text-[#1A2332]">{job.address}, {job.city}, {job.state} {job.zip}</span>
              </div>
              <div className="w-px h-5 bg-[#E5E7EB]" />
              <a href={`tel:${job.phone}`} className="flex items-center gap-2 px-2 rounded-lg hover:bg-[#F5F7FA] transition-colors" title={job.phone}>
                <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "16px" }}>phone</span>
                <span className="text-[#4A6FA5]" style={{ fontWeight: 500 }}>{job.phone}</span>
              </a>
              <div className="w-px h-5 bg-[#E5E7EB]" />
              <a href={`mailto:${job.email}`} className="flex items-center gap-2 px-2 rounded-lg hover:bg-[#F5F7FA] transition-colors" title={job.email}>
                <span className="material-icons text-[#4A6FA5]" style={{ fontSize: "16px" }}>mail</span>
                <span className="text-[#4A6FA5]" style={{ fontWeight: 500 }}>{job.email}</span>
              </a>
              {job.customerSince && (
                <>
                  <div className="w-px h-5 bg-[#E5E7EB]" />
                  <div className="flex items-center gap-2 px-2">
                    <span className="material-icons text-[#1A2332]" style={{ fontSize: "16px" }}>person_outline</span>
                    <span className="text-[#6B7280]">Customer since: <span className="text-[#1A2332]">{job.customerSince}</span></span>
                  </div>
                </>
              )}
              {job.lastService && (
                <>
                  <div className="w-px h-5 bg-[#E5E7EB]" />
                  <div className="flex items-center gap-2 px-2">
                    <span className="material-icons text-[#1A2332]" style={{ fontSize: "16px" }}>schedule</span>
                    <span className="text-[#6B7280]">Last service: <span className="text-[#1A2332]">{job.lastService}</span></span>
                  </div>
                </>
              )}
            </div>

            {/* Row 3: Notes preview + "View more" jumping to the notes panel */}
            {job.notes && job.notes.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-0.5 text-[14px] min-w-0">
                <span className="material-icons text-[#1A2332]" style={{ fontSize: "16px" }}>edit_note</span>
                <span className="text-[#6B7280] truncate">
                  Notes: <span className="text-[#1A2332]">{job.notes[0].text}</span>
                </span>
                <button
                  onClick={() => { setActiveTab("details"); setNotesExpanded(true); }}
                  className="text-[#4A6FA5] hover:underline shrink-0"
                  style={{ fontWeight: 500 }}
                >
                  View more
                </button>
              </div>
            )}
          </div>

          {/* Right: Financial KPI strip — Figma: rounded whole values, sentence-
              case labels, green/red/amber/purple tinted icons. */}
          <div className="flex items-center gap-4 shrink-0">
            {[
              { label: "Total price",   value: `$${Math.round(financials.totalPrice).toLocaleString("en-US")}`,   icon: "paid",                   iconColor: "#16A34A", hint: financials.fromApprovedEstimate ? "From the approved estimate" : "Sum of the line items at price" },
              { label: "Compensation",  value: `$${Math.round(financials.compensation).toLocaleString("en-US")}`, icon: "payments",               iconColor: "#DC2626", hint: `Labor $${Math.round(financials.laborTotal).toLocaleString("en-US")} · Commission $${Math.round(financials.commissionTotal).toLocaleString("en-US")} — item labor cost plus the Labor and Commission expenses` },
              { label: "Expenses",      value: `${Math.round(financials.expenses).toLocaleString("en-US")}`,  icon: "account_balance_wallet", iconColor: "#F59E0B", hint: "Material and equipment cost + every other job expense" },
              { label: "Gross margin",  value: `${Math.round(financials.margin)}%`,                               icon: "pie_chart",              iconColor: "#A856F7", hint: `Gross profit $${financials.grossProfit.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
            ].map(({ label, value, icon, iconColor, hint }, i) => (
              <div key={label} className="flex items-center gap-4">
                {i > 0 && <div className="w-px h-6 bg-[#E5E7EB] shrink-0" />}
                <div className="flex items-center gap-3" title={hint}>
                  <div className="flex flex-col">
                    <div className="text-[18px] leading-none tabular-nums text-[#1A2332] whitespace-nowrap" style={{ fontWeight: 600 }}>{value}</div>
                    <div className="text-[14px] leading-[20px] text-[#6B7280] mt-1 whitespace-nowrap">{label}</div>
                  </div>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${iconColor}26` }}>
                    <span className="material-icons" style={{ fontSize: "20px", color: iconColor }}>{icon}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Divider separating the job header from the tab bar */}
        <div className="-mx-4 mt-4 border-t border-[#E5E7EB]" />

        <DetailTabs
          tabs={visibleTabs}
          activeTab={activeTab}
          onChange={setActiveTab}
          tabSuffix={<TabSettingsButton onClick={() => setShowTabSettings(true)} />}
          trailing={
            <>
            {isCompleted && (
              <button onClick={() => setReopenOpen(true)} className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3 text-[13px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 600 }}>Reopen job</button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className="h-9 px-3 inline-flex items-center gap-1.5 text-[13px] text-white bg-[#4A6FA5] rounded-lg hover:bg-[#3d5a85] transition-colors"
                  style={{ fontWeight: 600 }}
                >
                  <span className="material-icons" style={{ fontSize: "16px" }}>add</span>
                  Create
                  <span className="material-icons" style={{ fontSize: "15px" }}>keyboard_arrow_down</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[180px] p-1">
                <DropdownMenuItem
                  className="h-9 px-3 text-[13px] text-[#374151] flex items-center gap-2.5 cursor-pointer"
                  onClick={() => navigate(`/estimates/new?client=${encodeURIComponent(job.client)}&job=${encodeURIComponent(job.jobNumber)}&returnTo=${encodeURIComponent(jobReturnUrl("estimates"))}`)}
                >
                  <span className="material-icons text-[#6B7280]" style={{ fontSize: "16px" }}>request_quote</span>
                  Create Estimate
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="h-9 px-3 text-[13px] text-[#374151] flex items-center gap-2.5 cursor-pointer"
                  onClick={() => navigate(`/invoices/new?fromJob=${storeJob?.id ?? ''}&client=${encodeURIComponent(job.client)}&returnTo=${encodeURIComponent(jobReturnUrl('invoices'))}`)}
                >
                  <span className="material-icons text-[#6B7280]" style={{ fontSize: "16px" }}>receipt</span>
                  Create Invoice
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <KebabMenu triggerClassName="h-9 w-9 border border-[#E5E7EB] rounded-lg hover:bg-[#EDF0F5] flex items-center justify-center bg-white">
              <KebabItem icon="content_copy" onSelect={() => {
                const params = new URLSearchParams({
                  duplicateFrom: String(job.id),
                  title: job.title || "",
                  client: job.client || "",
                  address: [job.address, job.city, job.state, job.zip].filter(Boolean).join(", "),
                  jobCategory: job.jobType || "",
                  assignedTo: job.assignedTo || "",
                  frequency: job.jobFrequency === "Recurring" ? "recurring" : "one-off",
                  startDate: job.startedOn || "",
                  endDate: job.endsOn || "",
                  startTime: job.startTime || "",
                  endTime: job.endTime || "",
                });
                navigate(`/jobs/new?${params.toString()}`);
              }}>Duplicate Job</KebabItem>
              <KebabSeparator />
              <KebabItem icon="cancel" destructive>Cancel Job</KebabItem>
              {/* Series (9236 / 9237): Jobs level Edit changes the plan, level Cancel cancels it —
                  the prototype has no signed-in role, so both show. */}
              {storeJob?.series && (<>
                <KebabSeparator />
                <div className="px-3 pt-1 pb-0.5 text-[11px] tracking-wide text-[#8899AA]" style={{ fontWeight: 500 }}>SERIES</div>
                <KebabItem icon="event_repeat" onSelect={() => setSeriesDialog("change")}>Change number of visits / end date</KebabItem>
                <KebabItem icon="event_busy" destructive onSelect={() => setSeriesDialog("cancel")}>Cancel series</KebabItem>
              </>)}
            </KebabMenu>
            </>
          }
          className="mt-5"
        />

        {/* ── CONTENT AREA ── */}
        <div className="mt-4">
          {renderContent()}
        </div>
      </div>

      {storeJob?.series && seriesDialog === "visits" && (
        <SeriesVisitsModal seriesId={storeJob.series.id} currentId={storeJob.id} onClose={() => setSeriesDialog(null)}
          onOpen={(vid) => { setSeriesDialog(null); if (vid !== storeJob.id) navigate(`/jobs/${vid}`); }} />
      )}
      {storeJob?.series && seriesDialog === "change" && <ChangeVisitsModal seriesId={storeJob.series.id} onClose={() => setSeriesDialog(null)} />}
      {storeJob?.series && seriesDialog === "cancel" && <CancelSeriesDialog seriesId={storeJob.series.id} onClose={() => setSeriesDialog(null)} />}

      {reopenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setReopenOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="relative w-[440px] max-w-full rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[18px] text-[#1A2332]" style={{ fontFamily: "Geist", fontWeight: 600 }}>Reopen this job?</h3>
            <p className="mt-2 text-[14px] text-[#546478]">It goes back to In Progress. The client's signature stays.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setReopenOpen(false)} className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#1A2332] hover:bg-[#F5F7FA]" style={{ fontWeight: 500 }}>Cancel</button>
              <button onClick={reopenJob} className="h-9 rounded-lg bg-[#4A6FA5] px-4 text-[14px] text-white hover:bg-[#3d5a85]" style={{ fontWeight: 500 }}>Reopen</button>
            </div>
          </div>
        </div>
      )}

      {/* ── PER-SECTION EDIT MODAL ── */}
      {editingSection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setEditingSection(null)}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" />
          <div
            className="relative bg-white rounded-xl shadow-2xl w-[560px] max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB]">
              <h2 className="text-[16px] text-[#111827]" style={{ fontWeight: 600 }}>
                {editingSection === "address" && "Edit service address"}
                {editingSection === "schedule" && "Edit job date & time"}
                {editingSection === "overview" && "Edit job overview"}
              </h2>
              <button
                onClick={() => setEditingSection(null)}
                className="text-[#6B7280] hover:text-[#111827] w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#F3F4F6]"
                aria-label="Close"
              >
                <span className="material-icons" style={{ fontSize: "20px" }}>close</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {editingSection === "address" && (
                <>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Street address</label>
                    <input
                      value={editJob.address || ""}
                      onChange={(e) => setEditField("address", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_120px_120px] gap-3">
                    <div>
                      <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>City</label>
                      <input
                        value={editJob.city || ""}
                        onChange={(e) => setEditField("city", e.target.value)}
                        className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>State</label>
                      <input
                        value={editJob.state || ""}
                        onChange={(e) => setEditField("state", e.target.value)}
                        className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>ZIP</label>
                      <input
                        value={editJob.zip || ""}
                        onChange={(e) => setEditField("zip", e.target.value)}
                        className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                      />
                    </div>
                  </div>
                </>
              )}

              {editingSection === "schedule" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Start date</label>
                    <input
                      value={editJob.startedOn || ""}
                      onChange={(e) => setEditField("startedOn", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>End date</label>
                    <input
                      value={editJob.endsOn || ""}
                      onChange={(e) => setEditField("endsOn", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Start time</label>
                    <input
                      value={editJob.startTime || ""}
                      onChange={(e) => setEditField("startTime", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>End time</label>
                    <input
                      value={editJob.endTime || ""}
                      onChange={(e) => setEditField("endTime", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                </div>
              )}

              {editingSection === "overview" && (
                <>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Job title</label>
                    <input
                      value={editJob.title || ""}
                      onChange={(e) => setEditField("title", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Job #</label>
                      <input
                        value={editJob.jobNumber || ""}
                        readOnly
                        className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-[#F9FAFB] text-[#6B7280] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Job type</label>
                      <select
                        value={editJob.jobType || ""}
                        onChange={(e) => setEditField("jobType", e.target.value)}
                        className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                      >
                        <option value="Estimate">Estimate</option>
                        <option value="Install">Install</option>
                        <option value="Maintenance">Maintenance</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Assigned To</label>
                    <select
                      value={editJob.assignedTo || ""}
                      onChange={(e) => { setEditField("assignedTo", e.target.value); setAssignedTo(e.target.value); }}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]"
                    >
                      <option value="">Unassigned</option>
                      {FIELD_EMPLOYEES.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Client</label>
                    <input
                      value={editJob.client || ""}
                      readOnly
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-[#F9FAFB] text-[#6B7280]"
                    />
                  </div>
                  {/* Service Address (matches Figma edit-job modal) */}
                  <div>
                    <label className="block text-[13px] text-[#374151] mb-1.5" style={{ fontWeight: 500 }}>Service Address</label>
                    <select
                      value={editJob.country || "United States"}
                      onChange={(e) => setEditField("country", e.target.value)}
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5] mb-2"
                    >
                      <option value="United States">United States</option>
                      <option value="Canada">Canada</option>
                      <option value="Mexico">Mexico</option>
                    </select>
                    <input
                      value={editJob.address || ""}
                      onChange={(e) => setEditField("address", e.target.value)}
                      placeholder="Street address"
                      className="w-full h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5] mb-2"
                    />
                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <input value={editJob.city || ""} onChange={(e) => setEditField("city", e.target.value)} placeholder="City" className="h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]" />
                      <input value={editJob.state || ""} onChange={(e) => setEditField("state", e.target.value)} placeholder="State" className="h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]" />
                      <input value={editJob.zip || ""} onChange={(e) => setEditField("zip", e.target.value)} placeholder="Zip" className="h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input value={editJob.county || ""} onChange={(e) => setEditField("county", e.target.value)} placeholder="County" className="h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]" />
                      <input value={editJob.gateCode || ""} onChange={(e) => setEditField("gateCode", e.target.value)} placeholder="Gate code" className="h-10 px-3 border border-[#E5E7EB] rounded-md text-[14px] bg-white focus:outline-none focus:border-[#4A6FA5]" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-[#E5E7EB] flex items-center justify-end gap-3">
              <button
                onClick={() => setEditingSection(null)}
                className="h-9 px-4 border border-[#E5E7EB] rounded-md text-[13px] text-[#546478] hover:bg-[#EDF0F5] transition-colors"
                style={{ fontWeight: 500 }}
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  // Persist the edit to jobsStore so changes survive a refresh.
                  if (storeJob) {
                    const patch: Partial<import("../stores/jobsStore").JobRecord> = {};
                    if (editingSection === "overview") {
                      if (editJob.assignedTo !== undefined) patch.assignedTo = editJob.assignedTo;
                      if (editJob.jobType !== undefined) patch.jobType = editJob.jobType;
                      if (editJob.title !== undefined) patch.title = editJob.title;
                    } else if (editingSection === "schedule") {
                      if (editJob.startedOn !== undefined) patch.startDate = editJob.startedOn;
                      if (editJob.endsOn !== undefined) patch.endDate = editJob.endsOn;
                      if (editJob.startTime !== undefined) patch.startTime = editJob.startTime;
                      if (editJob.endTime !== undefined) patch.endTime = editJob.endTime;
                    } else if (editingSection === "address") {
                      if (editJob.address !== undefined) patch.address = editJob.address;
                      if (editJob.city !== undefined) patch.city = editJob.city;
                      if (editJob.state !== undefined) patch.state = editJob.state;
                      if (editJob.zip !== undefined) patch.zip = editJob.zip;
                      if (editJob.gateCode !== undefined) patch.gateCode = editJob.gateCode;
                    }
                    if (Object.keys(patch).length) jobsStore.update(storeJob.id, patch);
                  }
                  setEditingSection(null);
                  toast.success("Changes saved");
                }}
                className="h-9 px-4 bg-[#4A6FA5] hover:bg-[#3d5a85] rounded-md text-[13px] text-white transition-colors"
                style={{ fontWeight: 500 }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Tab Settings Modal ── */}
      {showTabSettings && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowTabSettings(false)} />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-white border border-[#E5E7EB] rounded-xl shadow-2xl w-[260px] py-3">
            <div className="px-4 pb-2 pt-1 flex items-center justify-between">
              <p className="text-[13px] text-[#1A2332]" style={{ fontWeight: 600 }}>Show / Hide Tabs</p>
              <button onClick={() => setShowTabSettings(false)} className="text-[#9CA3AF] hover:text-[#374151]">
                <span className="material-icons" style={{ fontSize: "18px" }}>close</span>
              </button>
            </div>
            <div className="border-t border-[#F3F4F6] pt-1">
              {BASE_TABS.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2.5 px-4 py-2 hover:bg-[#F9FAFB] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!hiddenTabs.has(key)}
                    onChange={() => toggleTabVisibility(key)}
                    className="w-4 h-4 accent-[#4A6FA5]"
                  />
                  <span className="text-[13px] text-[#374151]" style={{ fontWeight: 500 }}>{label}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}

      {itemPickerOpen && (
        <ItemPicker
          catalogItems={catalogItems.filter((i) => i.active !== false)}
          onSelect={addLineItemFromCatalog}
          onClose={() => setItemPickerOpen(false)}
        />
      )}
    </div>
  );
}
