import * as XLSX from "xlsx";
import type { Customer, Quotation } from "../types";

export function exportQuotationsExcel(quotations: Quotation[], customers: Customer[]) {
  const customerName = new Map(customers.map((customer) => [customer.id, customer.name]));
  const rows = quotations.map((quotation) => ({
    "Quotation Number": quotation.quotation_number,
    Customer: customerName.get(quotation.customer_id) ?? quotation.customer_snapshot.name,
    Date: quotation.quote_date,
    Status: quotation.status,
    "Total SQFT": quotation.total_sqft,
    Subtotal: quotation.subtotal,
    GST: quotation.gst_amount,
    "Grand Total": quotation.grand_total
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), "Quotations");
  XLSX.writeFile(workbook, "excellent-interior-quotations.xlsx");
}
