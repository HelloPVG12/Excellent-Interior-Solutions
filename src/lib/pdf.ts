import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ColumnVisibility, CompanySettings, PdfSettings, Quotation } from "../types";
import { formatDate } from "./utils";
import { formatInr } from "./calculations";

const columnLabels: Record<keyof ColumnVisibility, string> = {
  description: "Description",
  length: "Length",
  height: "Height",
  quantity: "Qty",
  unit: "Unit",
  sqft: "SQFT",
  rate: "Rate",
  amount: "Amount"
};

export function exportQuotationPdf(quotation: Quotation, company: CompanySettings, pdf: PdfSettings) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const width = doc.internal.pageSize.getWidth();
  const margin = 14;
  const rupee = "₹";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(pdf.font_size);
  doc.setTextColor(20, 30, 45);

  doc.setFillColor(pdf.header_color);
  doc.rect(0, 0, width, 32, "F");
  if (company.logo_url) {
    try {
      const logoX = pdf.logo_position === "center" ? width / 2 - pdf.logo_width / 2 : pdf.logo_position === "right" ? width - margin - pdf.logo_width : margin;
      doc.addImage(company.logo_url, imageFormat(company.logo_url), logoX, 6, pdf.logo_width, pdf.logo_height, undefined, "FAST");
    } catch {
      doc.setTextColor(255, 255, 255);
      doc.text(company.company_name.slice(0, 2).toUpperCase(), margin, 18);
    }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(company.company_name, margin, 14);
  doc.setFontSize(8.5);
  doc.text([company.address, `${company.mobile}  |  ${company.email}`, `GST: ${company.gst_number}  |  ${company.website}`].filter(Boolean), margin, 20);

  doc.setTextColor(20, 30, 45);
  doc.setFontSize(14);
  doc.text("Quotation", margin, 44);
  doc.setFontSize(9);
  doc.text(`Quotation No: ${quotation.quotation_number}`, margin, 51);
  doc.text(`Date: ${formatDate(quotation.quote_date)}`, margin, 57);
  doc.text(`Valid Until: ${formatDate(quotation.valid_until)}`, margin, 63);
  doc.roundedRect(width - 82, 42, 68, 24, 2, 2);
  doc.setFontSize(10);
  doc.text("Customer", width - 78, 49);
  doc.setFontSize(8.5);
  doc.text([quotation.customer_snapshot.name, quotation.customer_snapshot.mobile, quotation.customer_snapshot.email ?? "", `${quotation.customer_snapshot.city}, ${quotation.customer_snapshot.state}`].filter(Boolean), width - 78, 55, { maxWidth: 60 });

  const visible = templateVisibility(quotation.column_visibility, quotation.template_id);
  const keys = (Object.keys(visible) as Array<keyof ColumnVisibility>).filter((key) => visible[key]);
  const body = quotation.items.map((item) => keys.map((key) => {
    if (key === "rate" || key === "amount") return `${rupee}${Math.round(Number(item[key]) || 0).toLocaleString("en-IN")}`;
    return String(item[key] ?? "");
  }));

  autoTable(doc, {
    startY: 74,
    margin: { left: margin, right: margin },
    head: [keys.map((key) => columnLabels[key])],
    body,
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2.2, overflow: "linebreak", valign: "middle" },
    headStyles: { fillColor: pdf.table_header_color, textColor: "#ffffff", fontStyle: "bold" },
    columnStyles: {
      description: { cellWidth: 52 },
      amount: { halign: "right" },
      rate: { halign: "right" },
      sqft: { halign: "right" }
    },
    didDrawPage: () => drawFooter(doc, company, pdf)
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const totalsX = width - 82;
  const totalRows = [
    ["Total SQFT", quotation.total_sqft.toLocaleString("en-IN")],
    ["Subtotal", formatInr(quotation.subtotal)],
    ["Packing", formatInr(quotation.charges.packing)],
    ["Transport", formatInr(quotation.charges.transport)],
    ["Installation", formatInr(quotation.charges.installation)],
    ["Additional", formatInr(quotation.charges.additional)],
    ["Discount", `- ${formatInr(quotation.charges.discount)}`],
    [`GST (${quotation.charges.gst}%)`, formatInr(quotation.gst_amount)],
    ["Grand Total", formatInr(quotation.grand_total)]
  ];
  autoTable(doc, {
    startY: finalY,
    margin: { left: totalsX, right: margin },
    body: totalRows,
    styles: { fontSize: 8.2, cellPadding: 2 },
    theme: "plain",
    columnStyles: { 1: { halign: "right", fontStyle: "bold" } }
  });

  const afterTotals = Math.max(finalY, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8);
  const safeY = afterTotals > 242 ? addPage(doc, company, pdf) : afterTotals;
  doc.setFontSize(9);
  doc.setTextColor(20, 30, 45);
  doc.text("Amount In Words", margin, safeY);
  doc.setFont("helvetica", "bold");
  doc.text(quotation.amount_in_words, margin, safeY + 6, { maxWidth: 118 });
  doc.setFont("helvetica", "normal");
  doc.text("Bank Details", margin, safeY + 20);
  doc.text([company.bank_name, `A/C: ${company.account_number}`, `IFSC: ${company.ifsc}`, `Branch: ${company.branch}`].filter(Boolean), margin, safeY + 26);
  doc.text("Terms & Conditions", margin, safeY + 48);
  doc.text((quotation.terms || company.terms).split("\n"), margin, safeY + 54, { maxWidth: 124 });
  if (company.signature_url) {
    try {
      doc.addImage(company.signature_url, imageFormat(company.signature_url), width - 70, safeY + 30, 42, 20, undefined, "FAST");
    } catch {
      doc.text("Authorized Signature", width - 70, safeY + 48);
    }
  }
  doc.line(width - 76, safeY + 56, width - 20, safeY + 56);
  doc.text("Authorized Signature", width - 70, safeY + 62);
  doc.save(`${quotation.quotation_number}.pdf`);
}

function drawFooter(doc: jsPDF, company: CompanySettings, pdf: PdfSettings) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(pdf.footer_color);
  doc.rect(0, pageHeight - 14, pageWidth, 14, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.text(`${company.company_name} | ${company.mobile} | ${company.email}`, 14, pageHeight - 6);
}

function addPage(doc: jsPDF, company: CompanySettings, pdf: PdfSettings) {
  doc.addPage();
  drawFooter(doc, company, pdf);
  return 18;
}

function imageFormat(dataUrl: string) {
  return dataUrl.includes("image/jpeg") || dataUrl.includes("image/jpg") ? "JPEG" : "PNG";
}

export function templateVisibility(base: ColumnVisibility, template: Quotation["template_id"]) {
  const visible = { ...base };
  if (template === "customer") {
    visible.length = false;
    visible.height = false;
  }
  if (template === "price-only") {
    visible.length = false;
    visible.height = false;
    visible.sqft = false;
    visible.rate = false;
    visible.unit = false;
  }
  return visible;
}
