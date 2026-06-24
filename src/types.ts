export type Role = "admin" | "staff";

export type UnitType = "SQFT" | "Piece" | "Running Feet" | "Meter";

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
};

export type Customer = {
  id: string;
  name: string;
  mobile: string;
  alternate_mobile?: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  notes?: string;
  created_at: string;
  updated_at?: string;
};

export type PriceMasterItem = {
  id: string;
  service_name: string;
  unit_type: UnitType;
  default_rate: number;
  gst_percentage: number;
  active: boolean;
  created_at: string;
};

export type CompanySettings = {
  id: string;
  company_name: string;
  address: string;
  mobile: string;
  email: string;
  gst_number: string;
  website: string;
  bank_name: string;
  account_number: string;
  ifsc: string;
  branch: string;
  logo_url?: string;
  signature_url?: string;
  terms: string;
};

export type PdfSettings = {
  id: string;
  header_color: string;
  footer_color: string;
  accent_color: string;
  table_header_color: string;
  logo_width: number;
  logo_height: number;
  logo_position: "left" | "center" | "right";
  font_size: number;
  font_family: string;
  column_visibility: ColumnVisibility;
};

export type ColumnVisibility = {
  description: boolean;
  length: boolean;
  height: boolean;
  quantity: boolean;
  unit: boolean;
  sqft: boolean;
  rate: boolean;
  amount: boolean;
};

export type QuoteItem = {
  id: string;
  description: string;
  length: number;
  height: number;
  quantity: number;
  unit: UnitType;
  sqft: number;
  rate: number;
  amount: number;
};

export type Charges = {
  packing: number;
  transport: number;
  installation: number;
  additional: number;
  discount: number;
  gst: number;
};

export type QuotationTemplate = "detailed" | "customer" | "price-only";

export type Quotation = {
  id: string;
  quotation_number: string;
  customer_id: string;
  customer_snapshot: Customer;
  quote_date: string;
  valid_until: string;
  status: "Draft" | "Sent" | "Approved" | "Rejected";
  items: QuoteItem[];
  charges: Charges;
  total_sqft: number;
  subtotal: number;
  gst_amount: number;
  grand_total: number;
  amount_in_words: string;
  template_id: QuotationTemplate;
  column_visibility: ColumnVisibility;
  notes?: string;
  terms?: string;
  deleted_at?: string | null;
  created_at: string;
  updated_at?: string;
};
