import React, { useMemo, useState } from 'react';
import { FileText, Plus, Printer, Trash2 } from 'lucide-react';
import {
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  SelectField,
  StatGrid,
  TextField,
} from '../../components/ui/Controls';
import { getPdfLib, toWinAnsiSafe } from '../../engines/pdfCore';
import { downloadBlobImmediate } from '../../utils/download';

export type BusinessDocMode =
  | 'invoice-generator'
  | 'quote-generator'
  | 'receipt-generator'
  | 'bill-generator'
  | 'credit-note'
  | 'proforma-invoice'
  | 'purchase-order'
  | 'packing-slip'
  | 'expense-report';

const DOC_LABELS: Record<BusinessDocMode, { title: string; prefix: string; partyLabel: string }> = {
  'invoice-generator': { title: 'Invoice', prefix: 'INV', partyLabel: 'Bill To' },
  'quote-generator': { title: 'Quotation', prefix: 'QT', partyLabel: 'Prepared For' },
  'receipt-generator': { title: 'Payment Receipt', prefix: 'RCPT', partyLabel: 'Received From' },
  'bill-generator': { title: 'Bill', prefix: 'BILL', partyLabel: 'Billed To' },
  'credit-note': { title: 'Credit Note', prefix: 'CN', partyLabel: 'Credit To' },
  'proforma-invoice': { title: 'Proforma Invoice', prefix: 'PI', partyLabel: 'Consignee' },
  'purchase-order': { title: 'Purchase Order', prefix: 'PO', partyLabel: 'Vendor' },
  'packing-slip': { title: 'Packing Slip', prefix: 'PKG', partyLabel: 'Ship To' },
  'expense-report': { title: 'Expense Report', prefix: 'EXP', partyLabel: 'Employee / Dept' },
};

interface LineItem {
  description: string;
  qty: number;
  rate: number;
}

export const BusinessDocsSuite: React.FC<{ mode: BusinessDocMode }> = ({ mode }) => {
  const meta = DOC_LABELS[mode];
  const [docNumber, setDocNumber] = useState(`${meta.prefix}-2026-001`);
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState('$');
  const [senderName, setSenderName] = useState('LocalKit Studio');
  const [senderDetails, setSenderDetails] = useState('100 Privacy Way · studio@example.org');
  const [clientName, setClientName] = useState('Acme Engineering');
  const [clientDetails, setClientDetails] = useState('42 Builder Ave · billing@acme.example');
  const [taxPct, setTaxPct] = useState(mode === 'packing-slip' ? 0 : 10);
  const [notes, setNotes] = useState('Thank you for your business.');
  const [items, setItems] = useState<LineItem[]>([
    { description: 'Design & Frontend Engineering', qty: 10, rate: 120 },
    { description: 'Offline PWA Architecture Setup', qty: 1, rate: 450 },
  ]);
  const [busy, setBusy] = useState(false);

  const subtotal = useMemo(() => items.reduce((s, it) => s + it.qty * it.rate, 0), [items]);
  const tax = (subtotal * taxPct) / 100;
  const total = subtotal + tax;

  const exportPdf = async () => {
    setBusy(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
      const doc = await PDFDocument.create();
      const page = doc.addPage([595.28, 841.89]);
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);

      const draw = (txt: string, x: number, y: number, size = 10, isBold = false, color = rgb(0.08, 0.1, 0.14)) => {
        page.drawText(toWinAnsiSafe(txt), { x, y, size, font: isBold ? bold : regular, color });
      };

      draw(meta.title.toUpperCase(), 48, 780, 20, true, rgb(0.14, 0.38, 0.92));
      draw(`#${docNumber}`, 48, 758, 11, true);
      draw(`Date: ${issueDate}`, 420, 758, 10);

      draw('From:', 48, 718, 9, true, rgb(0.4, 0.44, 0.5));
      draw(senderName, 48, 703, 11, true);
      draw(senderDetails, 48, 688, 9);

      draw(`${meta.partyLabel}:`, 320, 718, 9, true, rgb(0.4, 0.44, 0.5));
      draw(clientName, 320, 703, 11, true);
      draw(clientDetails, 320, 688, 9);

      // Table header
      let y = 638;
      page.drawRectangle({ x: 48, y: y - 6, width: 499, height: 22, color: rgb(0.94, 0.95, 0.97) });
      draw('Description', 56, y, 9, true);
      draw('Qty', 340, y, 9, true);
      if (mode !== 'packing-slip') {
        draw('Rate', 400, y, 9, true);
        draw('Amount', 480, y, 9, true);
      }

      y -= 26;
      for (const it of items) {
        draw(it.description.slice(0, 52), 56, y, 10);
        draw(String(it.qty), 340, y, 10);
        if (mode !== 'packing-slip') {
          draw(`${currency}${it.rate.toFixed(2)}`, 400, y, 10);
          draw(`${currency}${(it.qty * it.rate).toFixed(2)}`, 480, y, 10);
        }
        page.drawLine({ start: { x: 48, y: y - 8 }, end: { x: 547, y: y - 8 }, thickness: 0.5, color: rgb(0.88, 0.9, 0.93) });
        y -= 24;
        if (y < 140) break;
      }

      if (mode !== 'packing-slip') {
        y -= 12;
        draw(`Subtotal: ${currency}${subtotal.toFixed(2)}`, 400, y, 10);
        y -= 18;
        draw(`Tax (${taxPct}%): ${currency}${tax.toFixed(2)}`, 400, y, 10);
        y -= 22;
        draw(`Total: ${currency}${total.toFixed(2)}`, 400, y, 13, true, rgb(0.14, 0.38, 0.92));
      }

      draw(notes, 48, 80, 9, false, rgb(0.4, 0.44, 0.5));
      const pdfBytes = await doc.save({ useObjectStreams: true });
      downloadBlobImmediate(pdfBytes, `${docNumber.toLowerCase()}.pdf`, 'application/pdf');
    } finally {
      setBusy(false);
    }
  };

  const exportHtml = () => {
    const rows = items
      .map(
        (it) =>
          `<tr><td>${it.description}</td><td>${it.qty}</td>${
            mode === 'packing-slip' ? '' : `<td>${currency}${it.rate.toFixed(2)}</td><td>${currency}${(it.qty * it.rate).toFixed(2)}</td>`
          }</tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${meta.title} ${docNumber}</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;color:#111}table{width:100%;border-collapse:collapse;margin:1.5rem 0}th,td{border-bottom:1px solid #e5e7eb;padding:8px;text-align:left}th{background:#f8fafc}</style></head><body><h1>${meta.title} #${docNumber}</h1><p><strong>Date:</strong> ${issueDate}</p><p><strong>From:</strong> ${senderName} (${senderDetails})</p><p><strong>${meta.partyLabel}:</strong> ${clientName} (${clientDetails})</p><table><thead><tr><th>Description</th><th>Qty</th>${mode === 'packing-slip' ? '' : '<th>Rate</th><th>Amount</th>'}</tr></thead><tbody>${rows}</tbody></table>${mode === 'packing-slip' ? '' : `<p><strong>Subtotal:</strong> ${currency}${subtotal.toFixed(2)}<br><strong>Tax (${taxPct}%):</strong> ${currency}${tax.toFixed(2)}<br><strong>Total:</strong> ${currency}${total.toFixed(2)}</p>`}<p>${notes}</p></body></html>`;
    downloadBlobImmediate(html, `${docNumber.toLowerCase()}.html`, 'text/html');
  };

  return (
    <div className="space-y-4">
      <Panel
        title={`${meta.title} details`}
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportHtml}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium"
            >
              <Printer className="h-3.5 w-3.5" />
              Export HTML
            </button>
            <PrimaryButton onClick={exportPdf} disabled={busy} icon={<FileText className="h-3.5 w-3.5" />}>
              {busy ? 'Generating…' : 'Export PDF'}
            </PrimaryButton>
          </div>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Document #" value={docNumber} onChange={setDocNumber} mono />
          <TextField label="Issue date" value={issueDate} onChange={setIssueDate} mono />
          <SelectField
            label="Currency"
            value={currency}
            onChange={setCurrency}
            options={[
              { id: '$', label: 'USD ($)' },
              { id: '€', label: 'EUR (€)' },
              { id: '£', label: 'GBP (£)' },
              { id: '₹', label: 'INR (₹)' },
            ]}
          />
        </div>

        <Grid2 className="mt-3">
          <TextField label="From (Business / Name)" value={senderName} onChange={setSenderName} />
          <TextField label={`${meta.partyLabel} (Name)`} value={clientName} onChange={setClientName} />
          <TextField label="Sender address / email" value={senderDetails} onChange={setSenderDetails} />
          <TextField label="Recipient address / email" value={clientDetails} onChange={setClientDetails} />
        </Grid2>
      </Panel>

      <Panel
        title="Line items"
        actions={
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, { description: 'Line item', qty: 1, rate: 50 }])}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add item
          </button>
        }
      >
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_7rem_2.2rem] items-end">
              <TextField
                label={idx === 0 ? 'Description' : ''}
                value={item.description}
                onChange={(v) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, description: v } : x)))}
              />
              <NumberField
                label={idx === 0 ? 'Qty' : ''}
                value={item.qty}
                onChange={(v) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: v } : x)))}
                min={0}
                step="any"
              />
              <NumberField
                label={idx === 0 ? 'Rate' : ''}
                value={item.rate}
                onChange={(v) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, rate: v } : x)))}
                min={0}
                step="any"
              />
              <button
                type="button"
                disabled={items.length <= 1}
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--danger)] disabled:opacity-30"
                aria-label="Remove item"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <Grid2 className="mt-4">
          {mode !== 'packing-slip' && (
            <NumberField label="Tax %" value={taxPct} onChange={setTaxPct} min={0} max={100} step="any" />
          )}
          <TextField label="Notes" value={notes} onChange={setNotes} />
        </Grid2>
      </Panel>

      {mode !== 'packing-slip' && (
        <StatGrid
          items={[
            { label: 'Subtotal', value: `${currency}${subtotal.toFixed(2)}` },
            { label: `Tax (${taxPct}%)`, value: `${currency}${tax.toFixed(2)}` },
            { label: 'Grand Total', value: `${currency}${total.toFixed(2)}` },
          ]}
        />
      )}
    </div>
  );
};
