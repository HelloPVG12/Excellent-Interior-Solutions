import type React from "react";
import { useEffect, useMemo, useState } from "react";
import {
  ArchiveRestore,
  Banknote,
  BarChart3,
  Building2,
  Copy,
  Download,
  Edit,
  FileSpreadsheet,
  FileText,
  GripVertical,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Printer,
  Save,
  Search,
  Settings,
  Share2,
  Shield,
  Trash2,
  Users,
  X
} from "lucide-react";
import type { Charges, ColumnVisibility, CompanySettings, Customer, PdfSettings, PriceMasterItem, Profile, Quotation, QuotationTemplate, QuoteItem, Role, UnitType } from "./types";
import { addDaysIso, formatDate, readFileAsDataUrl, todayIso, uid } from "./lib/utils";
import { amountInWords, calculateTotals, formatInr, recalcItem } from "./lib/calculations";
import { exportQuotationPdf, templateVisibility } from "./lib/pdf";
import { exportQuotationsExcel } from "./lib/excel";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { Badge, Button, Card, Input, Label, Modal, Select, Switch, Textarea } from "./components/ui";

type Page = "dashboard" | "customers" | "prices" | "quotations" | "builder" | "settings" | "recycle";

const units: UnitType[] = ["SQFT", "Piece", "Running Feet", "Meter"];
const templates: Array<{ id: QuotationTemplate; name: string }> = [
  { id: "detailed", name: "Detailed Measurement" },
  { id: "customer", name: "Customer Version" },
  { id: "price-only", name: "Price Only" }
];

const defaultVisibility: ColumnVisibility = {
  description: true,
  length: true,
  height: true,
  quantity: true,
  unit: true,
  sqft: true,
  rate: true,
  amount: true
};

const defaultCharges: Charges = {
  packing: 0,
  transport: 0,
  installation: 0,
  additional: 0,
  discount: 0,
  gst: 18
};

const defaultCompany: CompanySettings = {
  id: "company",
  company_name: "Excellent Interior Solutions",
  address: "No. 12, Design Avenue, Bengaluru, Karnataka",
  mobile: "+91 98765 43210",
  email: "info@excellentinteriors.in",
  gst_number: "29ABCDE1234F1Z5",
  website: "www.excellentinteriors.in",
  bank_name: "HDFC Bank",
  account_number: "123456789012",
  ifsc: "HDFC0001234",
  branch: "Bengaluru",
  terms: "1. Prices are valid until the quotation validity date.\n2. Work starts after advance payment confirmation.\n3. Final measurements and site conditions may affect the final bill."
};

const defaultPdf: PdfSettings = {
  id: "pdf",
  header_color: "#10243f",
  footer_color: "#10243f",
  accent_color: "#0f766e",
  table_header_color: "#164e63",
  logo_width: 28,
  logo_height: 18,
  logo_position: "right",
  font_size: 10,
  font_family: "Inter",
  column_visibility: defaultVisibility
};

const seedServices: PriceMasterItem[] = [
  service("Mosquito Net", "SQFT", 120, 18),
  service("Invisible Grill", "SQFT", 240, 18),
  service("Cloth Drying System", "Piece", 6500, 18),
  service("Furniture", "SQFT", 1450, 18),
  service("False Ceiling", "SQFT", 185, 18)
];

function service(service_name: string, unit_type: UnitType, default_rate: number, gst_percentage: number): PriceMasterItem {
  return { id: uid("price"), service_name, unit_type, default_rate, gst_percentage, active: true, created_at: new Date().toISOString() };
}

const seedCustomers: Customer[] = [
  {
    id: uid("cust"),
    name: "Aarav Sharma",
    mobile: "+91 90000 11111",
    alternate_mobile: "",
    email: "aarav@example.com",
    address: "42, Park Street",
    city: "Bengaluru",
    state: "Karnataka",
    notes: "Prefers evening visits",
    created_at: new Date().toISOString()
  }
];

function blankCustomer(): Customer {
  return {
    id: uid("cust"),
    name: "",
    mobile: "",
    alternate_mobile: "",
    email: "",
    address: "",
    city: "",
    state: "",
    notes: "",
    created_at: new Date().toISOString()
  };
}

function blankItem(serviceItem?: PriceMasterItem): QuoteItem {
  return recalcItem({
    id: uid("row"),
    description: serviceItem?.service_name ?? "",
    length: 1,
    height: 1,
    quantity: 1,
    unit: serviceItem?.unit_type ?? "SQFT",
    sqft: 1,
    rate: serviceItem?.default_rate ?? 0,
    amount: serviceItem?.default_rate ?? 0
  });
}

function blankQuotation(customer?: Customer, number = nextQuotationNumber([])): Quotation {
  const snapshot = customer ?? blankCustomer();
  const item = blankItem();
  const totals = calculateTotals([item], defaultCharges);
  return {
    id: uid("quote"),
    quotation_number: number,
    customer_id: customer?.id ?? "",
    customer_snapshot: snapshot,
    quote_date: todayIso(),
    valid_until: addDaysIso(15),
    status: "Draft",
    items: [item],
    charges: { ...defaultCharges },
    ...totals,
    amount_in_words: amountInWords(totals.grand_total),
    template_id: "detailed",
    column_visibility: { ...defaultVisibility },
    notes: "",
    terms: "",
    deleted_at: null,
    created_at: new Date().toISOString()
  };
}

function nextQuotationNumber(quotations: Quotation[]) {
  const year = new Date().getFullYear();
  const count = quotations.filter((quotation) => quotation.quotation_number.includes(`EIS-${year}`)).length + 1;
  return `EIS-${year}-${String(count).padStart(4, "0")}`;
}

const localKey = "excellent-interior-qms";

type LocalData = {
  customers: Customer[];
  prices: PriceMasterItem[];
  company: CompanySettings;
  pdf: PdfSettings;
  quotations: Quotation[];
};

function loadLocal(): LocalData {
  const stored = localStorage.getItem(localKey);
  if (stored) return JSON.parse(stored) as LocalData;
  return { customers: seedCustomers, prices: seedServices, company: defaultCompany, pdf: defaultPdf, quotations: [] };
}

function saveLocal(data: LocalData) {
  localStorage.setItem(localKey, JSON.stringify(data));
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<Page>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [prices, setPrices] = useState<PriceMasterItem[]>([]);
  const [company, setCompany] = useState<CompanySettings>(defaultCompany);
  const [pdf, setPdf] = useState<PdfSettings>(defaultPdf);
  const [quotations, setQuotations] = useState<Quotation[]>([]);

  const isAdmin = profile?.role === "admin";
  const activeQuotations = quotations.filter((quotation) => !quotation.deleted_at);
  const deletedQuotations = quotations.filter((quotation) => quotation.deleted_at);

  useEffect(() => {
    void initialize();
  }, []);

  useEffect(() => {
    if (!loading && profile && !isSupabaseConfigured) saveLocal({ customers, prices, company, pdf, quotations });
  }, [customers, prices, company, pdf, quotations, profile, loading]);

  async function initialize() {
    if (!isSupabaseConfigured || !supabase) {
      const local = loadLocal();
      setCustomers(local.customers);
      setPrices(local.prices);
      setCompany(local.company);
      setPdf(local.pdf);
      setQuotations(local.quotations);
      setLoading(false);
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user) {
      setLoading(false);
      return;
    }
    await loadRemote(sessionData.session.user.id, sessionData.session.user.email ?? "");
  }

  async function loadRemote(userId: string, email: string) {
    if (!supabase) return;
    const [profileResult, customersResult, pricesResult, companyResult, pdfResult, quotationsResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("customers").select("*").order("created_at", { ascending: false }),
      supabase.from("price_master").select("*").order("service_name"),
      supabase.from("company_settings").select("*").eq("id", "company").single(),
      supabase.from("pdf_settings").select("*").eq("id", "pdf").single(),
      supabase.from("quotations").select("*").order("created_at", { ascending: false })
    ]);

    const loadedProfile = profileResult.data ?? { id: userId, email, full_name: email.split("@")[0], role: "staff" as Role };
    setProfile(loadedProfile);
    setCustomers(customersResult.data ?? []);
    setPrices((pricesResult.data ?? []) as PriceMasterItem[]);
    setCompany((companyResult.data as CompanySettings | null) ?? defaultCompany);
    setPdf(normalizePdfSettings((pdfResult.data as PdfSettings | null) ?? defaultPdf));
    setQuotations((quotationsResult.data ?? []) as Quotation[]);
    setLoading(false);
  }

  async function signIn(email: string, password: string, role: Role) {
    if (!isSupabaseConfigured || !supabase) {
      setProfile({ id: uid("profile"), email, full_name: role === "admin" ? "Demo Admin" : "Demo Staff", role });
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) await loadRemote(data.user.id, data.user.email ?? email);
    setLoading(false);
  }

  async function signUp(email: string, password: string, fullName: string, role: Role) {
    if (!supabase) return signIn(email, password, role);
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, role: "staff" } } });
    if (error) throw error;
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setProfile(null);
    setPage("dashboard");
  }

  async function upsertCustomer(customer: Customer) {
    const next = { ...customer, updated_at: new Date().toISOString() };
    setCustomers((current) => current.some((item) => item.id === next.id) ? current.map((item) => item.id === next.id ? next : item) : [next, ...current]);
    if (supabase) await supabase.from("customers").upsert(next);
  }

  async function deleteCustomer(id: string) {
    setCustomers((current) => current.filter((customer) => customer.id !== id));
    if (supabase) await supabase.from("customers").delete().eq("id", id);
  }

  async function upsertPrice(item: PriceMasterItem) {
    const next = { ...item };
    setPrices((current) => current.some((price) => price.id === next.id) ? current.map((price) => price.id === next.id ? next : price) : [next, ...current]);
    if (supabase) await supabase.from("price_master").upsert(next);
  }

  async function deletePrice(id: string) {
    setPrices((current) => current.filter((price) => price.id !== id));
    if (supabase) await supabase.from("price_master").delete().eq("id", id);
  }

  async function upsertQuotation(quotation: Quotation) {
    const totals = calculateTotals(quotation.items.map(recalcItem), quotation.charges);
    const next: Quotation = {
      ...quotation,
      items: quotation.items.map(recalcItem),
      ...totals,
      amount_in_words: amountInWords(totals.grand_total),
      updated_at: new Date().toISOString()
    };
    setQuotations((current) => current.some((item) => item.id === next.id) ? current.map((item) => item.id === next.id ? next : item) : [next, ...current]);
    if (supabase) await supabase.from("quotations").upsert({ ...next, customer_id: next.customer_id || null });
  }

  async function softDeleteQuotations(ids: string[]) {
    const deleted_at = new Date().toISOString();
    setQuotations((current) => current.map((quote) => ids.includes(quote.id) ? { ...quote, deleted_at } : quote));
    if (supabase) await supabase.from("quotations").update({ deleted_at }).in("id", ids);
  }

  async function restoreQuotation(id: string) {
    setQuotations((current) => current.map((quote) => quote.id === id ? { ...quote, deleted_at: null } : quote));
    if (supabase) await supabase.from("quotations").update({ deleted_at: null }).eq("id", id);
  }

  async function permanentlyDeleteQuotation(id: string) {
    setQuotations((current) => current.filter((quote) => quote.id !== id));
    if (supabase) await supabase.from("quotations").delete().eq("id", id);
  }

  async function saveCompany(next: CompanySettings) {
    setCompany(next);
    if (supabase) await supabase.from("company_settings").upsert(next);
  }

  async function savePdf(next: PdfSettings) {
    const normalized = normalizePdfSettings(next);
    setPdf(normalized);
    if (supabase) await supabase.from("pdf_settings").upsert(normalized);
  }

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading Excellent Interior Solutions...</div>;
  if (!profile) return <AuthScreen onSignIn={signIn} onSignUp={signUp} />;

  const navigation: Array<{ page: Page; label: string; icon: React.ReactNode; admin?: boolean }> = [
    { page: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { page: "builder", label: "Builder", icon: <FileText size={18} /> },
    { page: "quotations", label: "Quotations", icon: <History size={18} /> },
    { page: "customers", label: "Customers", icon: <Users size={18} />, admin: true },
    { page: "prices", label: "Price Master", icon: <Banknote size={18} />, admin: true },
    { page: "settings", label: "Settings", icon: <Settings size={18} />, admin: true },
    { page: "recycle", label: "Recycle Bin", icon: <ArchiveRestore size={18} />, admin: true }
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className={`fixed inset-y-0 left-0 z-40 w-72 border-r border-border bg-white p-4 transition lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold uppercase tracking-wide text-teal-700">Excellent Interior</div>
            <div className="text-lg font-bold leading-tight">Quotation System</div>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)}><X size={18} /></Button>
        </div>
        <nav className="space-y-1">
          {navigation.filter((item) => !item.admin || isAdmin).map((item) => (
            <button
              key={item.page}
              onClick={() => {
                setPage(item.page);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium transition ${page === item.page ? "bg-primary text-primary-foreground" : "text-slate-700 hover:bg-muted"}`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
        <div className="absolute bottom-4 left-4 right-4 rounded-lg border border-border bg-slate-50 p-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><Shield size={16} /> {profile.full_name}</div>
          <div className="mt-1 flex items-center justify-between">
            <Badge tone={profile.role === "admin" ? "green" : "yellow"}>{profile.role}</Badge>
            <Button variant="ghost" size="sm" onClick={signOut}><LogOut size={15} /> Logout</Button>
          </div>
        </div>
      </aside>

      <main className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-border bg-white/90 px-4 py-3 backdrop-blur lg:px-7">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}><Menu size={18} /></Button>
              <div>
                <h1 className="text-lg font-semibold md:text-xl">{navigation.find((item) => item.page === page)?.label}</h1>
                <p className="text-xs text-muted-foreground">{company.company_name}</p>
              </div>
            </div>
            <Button onClick={() => setPage("builder")}><Plus size={16} /> New Quotation</Button>
          </div>
        </header>

        <section className="p-4 lg:p-7">
          {page === "dashboard" && <Dashboard customers={customers} quotations={activeQuotations} prices={prices} onOpenBuilder={() => setPage("builder")} />}
          {page === "customers" && <CustomersView customers={customers} quotations={activeQuotations} onSave={upsertCustomer} onDelete={deleteCustomer} />}
          {page === "prices" && <PriceMasterView prices={prices} onSave={upsertPrice} onDelete={deletePrice} />}
          {page === "quotations" && (
            <QuotationHistory
              quotations={activeQuotations}
              customers={customers}
              company={company}
              pdf={pdf}
              canManage={isAdmin}
              onEdit={(quotation) => {
                sessionStorage.setItem("editing-quotation", quotation.id);
                setPage("builder");
              }}
              onDuplicate={(quotation) => {
                const copyQuote = { ...quotation, id: uid("quote"), quotation_number: nextQuotationNumber(quotations), status: "Draft" as const, created_at: new Date().toISOString(), deleted_at: null };
                void upsertQuotation(copyQuote);
              }}
              onDelete={softDeleteQuotations}
            />
          )}
          {page === "builder" && (
            <QuotationBuilder
              customers={customers}
              prices={prices}
              company={company}
              pdf={pdf}
              quotations={quotations}
              onSave={upsertQuotation}
              onSaveCustomer={upsertCustomer}
              onExportPdf={(quotation) => exportQuotationPdf(quotation, company, pdf)}
            />
          )}
          {page === "settings" && <SettingsView company={company} pdf={pdf} onSaveCompany={saveCompany} onSavePdf={savePdf} />}
          {page === "recycle" && <RecycleBin quotations={deletedQuotations} onRestore={restoreQuotation} onPermanentDelete={permanentlyDeleteQuotation} />}
        </section>
      </main>
    </div>
  );
}

function AuthScreen({ onSignIn, onSignUp }: { onSignIn: (email: string, password: string, role: Role) => Promise<void>; onSignUp: (email: string, password: string, fullName: string, role: Role) => Promise<void> }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("admin@excellentinteriors.in");
  const [password, setPassword] = useState("password123");
  const [fullName, setFullName] = useState("Admin User");
  const [role, setRole] = useState<Role>("admin");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      if (mode === "login") await onSignIn(email, password, role);
      else {
        await onSignUp(email, password, fullName, role);
        setMode("login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-4">
      <Card className="w-full max-w-md">
        <div className="mb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-white"><Building2 size={22} /></div>
          <h1 className="mt-4 text-2xl font-bold">Excellent Interior Solutions</h1>
          <p className="text-sm text-muted-foreground">Quotation Management System</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && (
            <Field label="Full Name">
              <Input value={fullName} onChange={(event) => setFullName(event.target.value)} required />
            </Field>
          )}
          <Field label="Email">
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </Field>
          <Field label="Password">
            <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </Field>
          {!isSupabaseConfigured && (
            <Field label="Demo Role">
              <Select value={role} onChange={(event) => setRole(event.target.value as Role)}>
                <option value="admin">Admin</option>
                <option value="staff">Staff</option>
              </Select>
            </Field>
          )}
          {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <Button className="w-full" type="submit">{mode === "login" ? "Sign In" : "Create Account"}</Button>
          <Button className="w-full" type="button" variant="ghost" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "Create an account" : "Back to sign in"}
          </Button>
        </form>
      </Card>
    </div>
  );
}

function Dashboard({ customers, quotations, prices, onOpenBuilder }: { customers: Customer[]; quotations: Quotation[]; prices: PriceMasterItem[]; onOpenBuilder: () => void }) {
  const now = new Date();
  const monthlyQuotes = quotations.filter((quotation) => {
    const date = new Date(quotation.quote_date);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  });
  const serviceTotals = prices.map((price) => ({
    service: price.service_name,
    total: quotations.reduce((sum, quotation) => sum + quotation.items.filter((item) => item.description === price.service_name).reduce((line, item) => line + item.amount, 0), 0)
  })).sort((a, b) => b.total - a.total).slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<FileText size={19} />} label="Total Quotations" value={quotations.length.toString()} />
        <Metric icon={<Users size={19} />} label="Total Customers" value={customers.length.toString()} />
        <Metric icon={<Banknote size={19} />} label="Monthly Revenue" value={formatInr(monthlyQuotes.reduce((sum, quote) => sum + quote.grand_total, 0))} />
        <Metric icon={<BarChart3 size={19} />} label="Monthly Quotations" value={monthlyQuotes.length.toString()} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Recent Quotations</h2>
            <Button size="sm" onClick={onOpenBuilder}><Plus size={15} /> Create</Button>
          </div>
          <ResponsiveTable
            headers={["Quotation", "Customer", "Date", "Status", "Amount"]}
            rows={quotations.slice(0, 8).map((quotation) => [
              quotation.quotation_number,
              quotation.customer_snapshot.name,
              formatDate(quotation.quote_date),
              <StatusBadge key={quotation.id} status={quotation.status} />,
              formatInr(quotation.grand_total)
            ])}
            empty="No quotations yet"
          />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Top Services</h2>
          <div className="space-y-3">
            {serviceTotals.map((item) => (
              <div key={item.service} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <span className="text-sm font-medium">{item.service}</span>
                <span className="text-sm text-muted-foreground">{formatInr(item.total)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="flex items-center gap-4">
      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-secondary text-secondary-foreground">{icon}</div>
      <div>
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="text-2xl font-bold">{value}</div>
      </div>
    </Card>
  );
}

function CustomersView({ customers, quotations, onSave, onDelete }: { customers: Customer[]; quotations: Quotation[]; onSave: (customer: Customer) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("all");
  const [editing, setEditing] = useState<Customer | null>(null);
  const [history, setHistory] = useState<Customer | null>(null);
  const cities = Array.from(new Set(customers.map((customer) => customer.city).filter(Boolean)));
  const filtered = customers.filter((customer) => `${customer.name} ${customer.mobile} ${customer.email} ${customer.city}`.toLowerCase().includes(query.toLowerCase()) && (city === "all" || customer.city === city));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBar value={query} onChange={setQuery} placeholder="Search customers" />
        <div className="flex gap-2">
          <Select className="w-44" value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="all">All Cities</option>
            {cities.map((item) => <option key={item}>{item}</option>)}
          </Select>
          <Button onClick={() => setEditing(blankCustomer())}><Plus size={16} /> Add</Button>
        </div>
      </div>
      <Card>
        <ResponsiveTable
          headers={["Name", "Mobile", "City", "State", "History", "Actions"]}
          rows={filtered.map((customer) => [
            <div key="name"><div className="font-medium">{customer.name}</div><div className="text-xs text-muted-foreground">{customer.email}</div></div>,
            customer.mobile,
            customer.city,
            customer.state,
            <Button key="history" size="sm" variant="outline" onClick={() => setHistory(customer)}><History size={15} /> View</Button>,
            <div key="actions" className="flex gap-2">
              <Button size="icon" variant="outline" onClick={() => setEditing(customer)}><Edit size={15} /></Button>
              <Button size="icon" variant="destructive" onClick={() => onDelete(customer.id)}><Trash2 size={15} /></Button>
            </div>
          ])}
          empty="No customers found"
        />
      </Card>
      <CustomerModal customer={editing} onClose={() => setEditing(null)} onSave={async (customer) => { await onSave(customer); setEditing(null); }} />
      <Modal open={Boolean(history)} title="Customer History" onClose={() => setHistory(null)}>
        <ResponsiveTable
          headers={["Quotation", "Date", "Status", "Amount"]}
          rows={quotations.filter((quotation) => quotation.customer_id === history?.id).map((quotation) => [quotation.quotation_number, formatDate(quotation.quote_date), <StatusBadge key={quotation.id} status={quotation.status} />, formatInr(quotation.grand_total)])}
          empty="No quotation history"
        />
      </Modal>
    </div>
  );
}

function CustomerModal({ customer, onClose, onSave }: { customer: Customer | null; onClose: () => void; onSave: (customer: Customer) => Promise<void> }) {
  const [draft, setDraft] = useState<Customer>(customer ?? blankCustomer());
  useEffect(() => setDraft(customer ?? blankCustomer()), [customer]);
  if (!customer) return null;
  return (
    <Modal open={Boolean(customer)} title="Customer" onClose={onClose}>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void onSave(draft); }}>
        <Field label="Name"><Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></Field>
        <Field label="Mobile"><Input value={draft.mobile} onChange={(event) => setDraft({ ...draft, mobile: event.target.value })} required /></Field>
        <Field label="Alternate Mobile"><Input value={draft.alternate_mobile ?? ""} onChange={(event) => setDraft({ ...draft, alternate_mobile: event.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={draft.email ?? ""} onChange={(event) => setDraft({ ...draft, email: event.target.value })} /></Field>
        <Field label="Address"><Input value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} /></Field>
        <Field label="City"><Input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} /></Field>
        <Field label="State"><Input value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })} /></Field>
        <Field label="Notes"><Textarea value={draft.notes ?? ""} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></Field>
        <div className="md:col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit"><Save size={16} /> Save</Button>
        </div>
      </form>
    </Modal>
  );
}

function PriceMasterView({ prices, onSave, onDelete }: { prices: PriceMasterItem[]; onSave: (item: PriceMasterItem) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<PriceMasterItem | null>(null);
  const filtered = prices.filter((price) => price.service_name.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBar value={query} onChange={setQuery} placeholder="Search services" />
        <Button onClick={() => setEditing(service("", "SQFT", 0, 18))}><Plus size={16} /> Add Service</Button>
      </div>
      <Card>
        <ResponsiveTable
          headers={["Service", "Unit", "Rate", "GST", "Status", "Actions"]}
          rows={filtered.map((price) => [
            <span key="name" className="font-medium">{price.service_name}</span>,
            price.unit_type,
            formatInr(price.default_rate),
            `${price.gst_percentage}%`,
            <Badge key="active" tone={price.active ? "green" : "red"}>{price.active ? "Active" : "Disabled"}</Badge>,
            <div key="actions" className="flex flex-wrap gap-2">
              <Button size="icon" variant="outline" onClick={() => setEditing(price)}><Edit size={15} /></Button>
              <Button size="icon" variant="outline" onClick={() => onSave({ ...price, id: uid("price"), service_name: `${price.service_name} Copy`, created_at: new Date().toISOString() })}><Copy size={15} /></Button>
              <Button size="sm" variant="outline" onClick={() => onSave({ ...price, active: !price.active })}>{price.active ? "Disable" : "Enable"}</Button>
              <Button size="icon" variant="destructive" onClick={() => onDelete(price.id)}><Trash2 size={15} /></Button>
            </div>
          ])}
          empty="No services found"
        />
      </Card>
      <PriceModal item={editing} onClose={() => setEditing(null)} onSave={async (item) => { await onSave(item); setEditing(null); }} />
    </div>
  );
}

function PriceModal({ item, onClose, onSave }: { item: PriceMasterItem | null; onClose: () => void; onSave: (item: PriceMasterItem) => Promise<void> }) {
  const [draft, setDraft] = useState<PriceMasterItem>(item ?? service("", "SQFT", 0, 18));
  useEffect(() => setDraft(item ?? service("", "SQFT", 0, 18)), [item]);
  if (!item) return null;
  return (
    <Modal open={Boolean(item)} title="Service Price" onClose={onClose}>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void onSave(draft); }}>
        <Field label="Service Name"><Input value={draft.service_name} onChange={(event) => setDraft({ ...draft, service_name: event.target.value })} required /></Field>
        <Field label="Unit Type"><Select value={draft.unit_type} onChange={(event) => setDraft({ ...draft, unit_type: event.target.value as UnitType })}>{units.map((unit) => <option key={unit}>{unit}</option>)}</Select></Field>
        <Field label="Default Rate"><Input type="number" value={draft.default_rate} onChange={(event) => setDraft({ ...draft, default_rate: Number(event.target.value) })} /></Field>
        <Field label="GST Percentage"><Input type="number" value={draft.gst_percentage} onChange={(event) => setDraft({ ...draft, gst_percentage: Number(event.target.value) })} /></Field>
        <div className="flex items-center gap-3"><Switch checked={draft.active} onChange={(active) => setDraft({ ...draft, active })} /><span className="text-sm font-medium">Active Status</span></div>
        <div className="md:col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit"><Save size={16} /> Save</Button>
        </div>
      </form>
    </Modal>
  );
}

function QuotationHistory({ quotations, customers, company, pdf, canManage, onEdit, onDuplicate, onDelete }: { quotations: Quotation[]; customers: Customer[]; company: CompanySettings; pdf: PdfSettings; canManage: boolean; onEdit: (quotation: Quotation) => void; onDuplicate: (quotation: Quotation) => void; onDelete: (ids: string[]) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const filtered = quotations.filter((quotation) => `${quotation.quotation_number} ${quotation.customer_snapshot.name}`.toLowerCase().includes(query.toLowerCase()) && (status === "all" || quotation.status === status));
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-3 md:flex-row">
          <SearchBar value={query} onChange={setQuery} placeholder="Search quotations" />
          <Select className="w-44" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All Status</option>
            {["Draft", "Sent", "Approved", "Rejected"].map((item) => <option key={item}>{item}</option>)}
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => exportQuotationsExcel(filtered, customers)}><FileSpreadsheet size={16} /> Excel</Button>
          {canManage && <Button variant="destructive" disabled={!selected.length} onClick={() => { void onDelete(selected); setSelected([]); }}><Trash2 size={16} /> Bulk Delete</Button>}
        </div>
      </div>
      <Card>
        <ResponsiveTable
          headers={["", "Quotation", "Customer", "Date", "Status", "Amount", "Actions"]}
          rows={filtered.map((quotation) => [
            <input key="select" type="checkbox" checked={selected.includes(quotation.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, quotation.id] : current.filter((id) => id !== quotation.id))} />,
            quotation.quotation_number,
            quotation.customer_snapshot.name,
            formatDate(quotation.quote_date),
            <StatusBadge key="status" status={quotation.status} />,
            formatInr(quotation.grand_total),
            <div key="actions" className="flex flex-wrap gap-2">
              {canManage && <Button size="icon" variant="outline" onClick={() => onEdit(quotation)}><Edit size={15} /></Button>}
              <Button size="icon" variant="outline" onClick={() => onDuplicate(quotation)}><Copy size={15} /></Button>
              <Button size="icon" variant="outline" onClick={() => exportQuotationPdf(quotation, company, pdf)}><Download size={15} /></Button>
              <Button size="icon" variant="outline" onClick={() => shareWhatsApp(quotation)}><Share2 size={15} /></Button>
              {canManage && <Button size="icon" variant="destructive" onClick={() => onDelete([quotation.id])}><Trash2 size={15} /></Button>}
            </div>
          ])}
          empty="No quotations found"
        />
      </Card>
    </div>
  );
}

function QuotationBuilder({ customers, prices, company, pdf, quotations, onSave, onSaveCustomer, onExportPdf }: { customers: Customer[]; prices: PriceMasterItem[]; company: CompanySettings; pdf: PdfSettings; quotations: Quotation[]; onSave: (quotation: Quotation) => Promise<void>; onSaveCustomer: (customer: Customer) => Promise<void>; onExportPdf: (quotation: Quotation) => void }) {
  const editingId = sessionStorage.getItem("editing-quotation");
  const editingQuote = editingId ? quotations.find((quotation) => quotation.id === editingId) : undefined;
  const [quote, setQuote] = useState<Quotation>(() => editingQuote ?? blankQuotation(customers[0], nextQuotationNumber(quotations)));
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const newCustomer = useMemo(() => newCustomerOpen ? blankCustomer() : null, [newCustomerOpen]);

  useEffect(() => {
    if (editingQuote) setQuote(editingQuote);
    sessionStorage.removeItem("editing-quotation");
  }, [editingId]);

  const totals = useMemo(() => calculateTotals(quote.items, quote.charges), [quote.items, quote.charges]);
  const liveQuote = { ...quote, ...totals, amount_in_words: amountInWords(totals.grand_total), column_visibility: pdf.column_visibility };

  function updateItems(items: QuoteItem[]) {
    setQuote((current) => ({ ...current, items: items.map(recalcItem) }));
  }

  function selectCustomer(id: string) {
    const customer = customers.find((item) => item.id === id);
    if (customer) setQuote((current) => ({ ...current, customer_id: customer.id, customer_snapshot: customer }));
  }

  function addService(id: string) {
    const selected = prices.find((price) => price.id === id);
    if (selected) updateItems([...quote.items, blankItem(selected)]);
  }

  function moveRow(from: number, to: number) {
    const rows = [...quote.items];
    const [item] = rows.splice(from, 1);
    rows.splice(to, 0, item);
    updateItems(rows);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card>
            <div className="grid gap-4 md:grid-cols-4">
              <Field label="Customer">
                <div className="flex gap-2">
                  <Select value={quote.customer_id} onChange={(event) => selectCustomer(event.target.value)}>
                    {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                  </Select>
                  <Button type="button" size="icon" variant="outline" onClick={() => setNewCustomerOpen(true)}><Plus size={15} /></Button>
                </div>
              </Field>
              <Field label="Quotation Number"><Input value={quote.quotation_number} onChange={(event) => setQuote({ ...quote, quotation_number: event.target.value })} /></Field>
              <Field label="Date"><Input type="date" value={quote.quote_date} onChange={(event) => setQuote({ ...quote, quote_date: event.target.value })} /></Field>
              <Field label="Valid Until"><Input type="date" value={quote.valid_until} onChange={(event) => setQuote({ ...quote, valid_until: event.target.value })} /></Field>
              <Field label="Status"><Select value={quote.status} onChange={(event) => setQuote({ ...quote, status: event.target.value as Quotation["status"] })}>{["Draft", "Sent", "Approved", "Rejected"].map((item) => <option key={item}>{item}</option>)}</Select></Field>
              <Field label="PDF Template"><Select value={quote.template_id} onChange={(event) => setQuote({ ...quote, template_id: event.target.value as QuotationTemplate })}>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
              <Field label="Service">
                <Select value="" onChange={(event) => addService(event.target.value)}>
                  <option value="">Add from price master</option>
                  {prices.filter((price) => price.active).map((price) => <option key={price.id} value={price.id}>{price.service_name}</option>)}
                </Select>
              </Field>
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="border-b border-border p-4">
              <h2 className="font-semibold">Measurement Table</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-3"></th>
                    <th className="px-3 py-3">Description</th>
                    <th className="px-3 py-3">Length</th>
                    <th className="px-3 py-3">Height</th>
                    <th className="px-3 py-3">Quantity</th>
                    <th className="px-3 py-3">Unit</th>
                    <th className="px-3 py-3">SQFT</th>
                    <th className="px-3 py-3">Rate</th>
                    <th className="px-3 py-3">Amount</th>
                    <th className="px-3 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.items.map((item, index) => (
                    <tr
                      key={item.id}
                      draggable
                      onDragStart={() => setDragIndex(index)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => { if (dragIndex !== null && dragIndex !== index) moveRow(dragIndex, index); setDragIndex(null); }}
                      className="border-t border-border bg-white"
                    >
                      <td className="px-3 py-2 text-slate-400"><GripVertical size={16} /></td>
                      <td className="px-3 py-2"><Input value={item.description} onChange={(event) => updateItems(updateItem(quote.items, index, { description: event.target.value }))} /></td>
                      <td className="px-3 py-2"><Input type="number" value={item.length} onChange={(event) => updateItems(updateItem(quote.items, index, { length: Number(event.target.value) }))} /></td>
                      <td className="px-3 py-2"><Input type="number" value={item.height} onChange={(event) => updateItems(updateItem(quote.items, index, { height: Number(event.target.value) }))} /></td>
                      <td className="px-3 py-2"><Input type="number" value={item.quantity} onChange={(event) => updateItems(updateItem(quote.items, index, { quantity: Number(event.target.value) }))} /></td>
                      <td className="px-3 py-2"><Select value={item.unit} onChange={(event) => updateItems(updateItem(quote.items, index, { unit: event.target.value as UnitType }))}>{units.map((unit) => <option key={unit}>{unit}</option>)}</Select></td>
                      <td className="px-3 py-2 font-medium">{item.sqft.toLocaleString("en-IN")}</td>
                      <td className="px-3 py-2"><Input type="number" value={item.rate} onChange={(event) => updateItems(updateItem(quote.items, index, { rate: Number(event.target.value) }))} /></td>
                      <td className="px-3 py-2 font-semibold">{formatInr(item.amount)}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2">
                          <Button size="icon" variant="outline" onClick={() => updateItems([...quote.items.slice(0, index + 1), { ...item, id: uid("row") }, ...quote.items.slice(index + 1)])}><Copy size={15} /></Button>
                          <Button size="icon" variant="destructive" disabled={quote.items.length === 1} onClick={() => updateItems(quote.items.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={15} /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-border p-4">
              <Button variant="outline" onClick={() => updateItems([...quote.items, blankItem()])}><Plus size={16} /> Add Row</Button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <h2 className="mb-4 font-semibold">Totals</h2>
            <div className="grid gap-3">
              <TotalLine label="Total SQFT" value={totals.total_sqft.toLocaleString("en-IN")} />
              <TotalLine label="Subtotal" value={formatInr(totals.subtotal)} />
              {(["packing", "transport", "installation", "additional", "discount", "gst"] as Array<keyof Charges>).map((key) => (
                <Field key={key} label={key === "gst" ? "GST %" : titleCase(key)}>
                  <Input type="number" value={quote.charges[key]} onChange={(event) => setQuote({ ...quote, charges: { ...quote.charges, [key]: Number(event.target.value) } })} />
                </Field>
              ))}
              <TotalLine label="GST Amount" value={formatInr(totals.gst_amount)} />
              <div className="rounded-md bg-primary p-3 text-white">
                <div className="text-xs uppercase">Grand Total</div>
                <div className="text-2xl font-bold">{formatInr(totals.grand_total)}</div>
              </div>
              <div className="text-sm font-medium">{amountInWords(totals.grand_total)}</div>
            </div>
          </Card>
          <Card>
            <h2 className="mb-4 font-semibold">Actions</h2>
            <div className="grid gap-2">
              <Button onClick={() => void onSave(liveQuote)}><Save size={16} /> Save Quotation</Button>
              <Button variant="outline" onClick={() => onExportPdf(liveQuote)}><Printer size={16} /> Download PDF</Button>
              <Button variant="outline" onClick={() => shareWhatsApp(liveQuote)}><Share2 size={16} /> WhatsApp Message</Button>
            </div>
          </Card>
          <PdfPreview quotation={liveQuote} company={company} pdf={pdf} />
        </div>
      </div>
      <CustomerModal customer={newCustomer} onClose={() => setNewCustomerOpen(false)} onSave={async (customer) => { await onSaveCustomer(customer); setQuote({ ...quote, customer_id: customer.id, customer_snapshot: customer }); setNewCustomerOpen(false); }} />
    </div>
  );
}

function PdfPreview({ quotation, company, pdf }: { quotation: Quotation; company: CompanySettings; pdf: PdfSettings }) {
  const visible = templateVisibility(pdf.column_visibility, quotation.template_id);
  const keys = (Object.keys(visible) as Array<keyof ColumnVisibility>).filter((key) => visible[key]);
  return (
    <Card className="overflow-hidden p-0">
      <div className="px-4 py-3 text-sm font-semibold text-white" style={{ background: pdf.header_color }}>{company.company_name}</div>
      <div className="space-y-3 p-4 text-xs">
        <div className="flex justify-between gap-4">
          <div>
            <div className="font-semibold">{quotation.quotation_number}</div>
            <div>{formatDate(quotation.quote_date)}</div>
          </div>
          <div className="text-right">
            <div className="font-semibold">{quotation.customer_snapshot.name}</div>
            <div>{quotation.customer_snapshot.mobile}</div>
          </div>
        </div>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full min-w-[520px]">
            <thead style={{ background: pdf.table_header_color, color: "white" }}>
              <tr>{keys.map((key) => <th key={key} className="px-2 py-2 text-left font-semibold">{titleCase(key)}</th>)}</tr>
            </thead>
            <tbody>
              {quotation.items.map((item) => <tr key={item.id} className="border-t border-border">{keys.map((key) => <td key={key} className="px-2 py-2">{key === "amount" || key === "rate" ? formatInr(Number(item[key])) : String(item[key])}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
        <div className="text-right font-bold">{formatInr(quotation.grand_total)}</div>
      </div>
      <div className="px-4 py-2 text-xs text-white" style={{ background: pdf.footer_color }}>A4 quotation preview</div>
    </Card>
  );
}

function SettingsView({ company, pdf, onSaveCompany, onSavePdf }: { company: CompanySettings; pdf: PdfSettings; onSaveCompany: (settings: CompanySettings) => Promise<void>; onSavePdf: (settings: PdfSettings) => Promise<void> }) {
  const [companyDraft, setCompanyDraft] = useState(company);
  const [pdfDraft, setPdfDraft] = useState(pdf);
  useEffect(() => setCompanyDraft(company), [company]);
  useEffect(() => setPdfDraft(pdf), [pdf]);

  async function upload(kind: "logo_url" | "signature_url", file?: File) {
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setCompanyDraft((current) => ({ ...current, [kind]: dataUrl }));
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card>
        <h2 className="mb-4 font-semibold">Company Settings</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(["company_name", "mobile", "email", "gst_number", "website", "bank_name", "account_number", "ifsc", "branch"] as Array<keyof CompanySettings>).map((key) => (
            <Field key={key} label={titleCase(key)}><Input value={String(companyDraft[key] ?? "")} onChange={(event) => setCompanyDraft({ ...companyDraft, [key]: event.target.value })} /></Field>
          ))}
          <Field label="Address"><Textarea value={companyDraft.address} onChange={(event) => setCompanyDraft({ ...companyDraft, address: event.target.value })} /></Field>
          <Field label="Terms & Conditions"><Textarea value={companyDraft.terms} onChange={(event) => setCompanyDraft({ ...companyDraft, terms: event.target.value })} /></Field>
          <Field label="Company Logo"><Input type="file" accept="image/png,image/jpeg" onChange={(event) => void upload("logo_url", event.target.files?.[0])} /></Field>
          <Field label="Signature"><Input type="file" accept="image/png,image/jpeg" onChange={(event) => void upload("signature_url", event.target.files?.[0])} /></Field>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => void onSaveCompany(companyDraft)}><Save size={16} /> Save Company</Button></div>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">PDF Design Settings</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(["header_color", "footer_color", "accent_color", "table_header_color"] as Array<keyof PdfSettings>).map((key) => (
            <Field key={key} label={titleCase(key)}><Input type="color" value={String(pdfDraft[key])} onChange={(event) => setPdfDraft({ ...pdfDraft, [key]: event.target.value })} /></Field>
          ))}
          <Field label="Logo Width"><Input type="number" value={pdfDraft.logo_width} onChange={(event) => setPdfDraft({ ...pdfDraft, logo_width: Number(event.target.value) })} /></Field>
          <Field label="Logo Height"><Input type="number" value={pdfDraft.logo_height} onChange={(event) => setPdfDraft({ ...pdfDraft, logo_height: Number(event.target.value) })} /></Field>
          <Field label="Logo Position"><Select value={pdfDraft.logo_position} onChange={(event) => setPdfDraft({ ...pdfDraft, logo_position: event.target.value as PdfSettings["logo_position"] })}>{["left", "center", "right"].map((item) => <option key={item}>{item}</option>)}</Select></Field>
          <Field label="Font Size"><Input type="number" value={pdfDraft.font_size} onChange={(event) => setPdfDraft({ ...pdfDraft, font_size: Number(event.target.value) })} /></Field>
          <Field label="Font Family"><Input value={pdfDraft.font_family} onChange={(event) => setPdfDraft({ ...pdfDraft, font_family: event.target.value })} /></Field>
        </div>
        <div className="mt-5">
          <h3 className="mb-3 text-sm font-semibold">Column Visibility</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.keys(defaultVisibility) as Array<keyof ColumnVisibility>).map((key) => (
              <div key={key} className="flex items-center justify-between rounded-md border border-border p-3">
                <span className="text-sm font-medium">{titleCase(key)}</span>
                <Switch checked={pdfDraft.column_visibility[key]} onChange={(checked) => setPdfDraft({ ...pdfDraft, column_visibility: { ...pdfDraft.column_visibility, [key]: checked } })} />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => void onSavePdf(pdfDraft)}><Save size={16} /> Save PDF Settings</Button></div>
      </Card>
    </div>
  );
}

function RecycleBin({ quotations, onRestore, onPermanentDelete }: { quotations: Quotation[]; onRestore: (id: string) => Promise<void>; onPermanentDelete: (id: string) => Promise<void> }) {
  return (
    <Card>
      <ResponsiveTable
        headers={["Quotation", "Customer", "Deleted", "Retention", "Actions"]}
        rows={quotations.map((quotation) => {
          const deleted = quotation.deleted_at ? new Date(quotation.deleted_at) : new Date();
          const purge = new Date(deleted);
          purge.setDate(purge.getDate() + 7);
          return [
            quotation.quotation_number,
            quotation.customer_snapshot.name,
            formatDate(deleted.toISOString()),
            `Until ${formatDate(purge.toISOString())}`,
            <div key="actions" className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => onRestore(quotation.id)}><ArchiveRestore size={15} /> Restore</Button>
              <Button size="sm" variant="destructive" onClick={() => onPermanentDelete(quotation.id)}><Trash2 size={15} /> Delete</Button>
            </div>
          ];
        })}
        empty="Recycle bin is empty"
      />
    </Card>
  );
}

function ResponsiveTable({ headers, rows, empty }: { headers: string[]; rows: React.ReactNode[][]; empty: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b border-border bg-slate-100 text-left text-xs uppercase text-slate-600">
          <tr>{headers.map((header) => <th key={header} className="px-3 py-3 font-semibold">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((row, index) => <tr key={index} className="border-b border-border bg-white last:border-0">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-3 align-middle">{cell}</td>)}</tr>) : (
            <tr><td colSpan={headers.length} className="px-3 py-8 text-center text-muted-foreground">{empty}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5"><Label>{label}</Label>{children}</label>;
}

function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full md:w-80">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
      <Input className="pl-9" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  );
}

function StatusBadge({ status }: { status: Quotation["status"] }) {
  const tone = status === "Approved" ? "green" : status === "Rejected" ? "red" : status === "Sent" ? "yellow" : "default";
  return <Badge tone={tone}>{status}</Badge>;
}

function TotalLine({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between border-b border-border py-2 text-sm"><span className="text-muted-foreground">{label}</span><span className="font-semibold">{value}</span></div>;
}

function updateItem(items: QuoteItem[], index: number, patch: Partial<QuoteItem>) {
  return items.map((item, itemIndex) => itemIndex === index ? recalcItem({ ...item, ...patch }) : item);
}

function titleCase(value: string) {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizePdfSettings(settings: PdfSettings): PdfSettings {
  return { ...defaultPdf, ...settings, column_visibility: { ...defaultVisibility, ...(settings.column_visibility ?? {}) } };
}

function shareWhatsApp(quotation: Quotation) {
  const message = `Hello ${quotation.customer_snapshot.name},\n\nPlease find your quotation from Excellent Interior Solutions.\n\nQuotation Number:\n${quotation.quotation_number}\n\nThank you.`;
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}
