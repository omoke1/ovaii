import React, { useState } from 'react';
import { Upload, Download, X, CheckCircle2 } from 'lucide-react';
import type { Product } from '../../types';
import { api } from '../../utils/api';

interface AdminCsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (products: Product[], summary: string) => void;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvText(text: string): Array<Partial<Product>> {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());

  return lines.slice(1, 201).map((line) => {
    const cols = parseCsvLine(line);
    const get = (name: string) => {
      const idx = headers.indexOf(name);
      return idx >= 0 ? cols[idx] ?? '' : '';
    };
    const price = Number(get('price'));
    const originalRaw = get('originalprice') || get('original_price');
    const stock = Number(get('stock'));
    const sizesRaw = get('sizes');
    const imgRaw = get('image');
    return {
      id: get('id') || undefined,
      sku: get('sku') || undefined,
      title: get('title'),
      brand: get('brand') || 'OVAII',
      department: get('department').toLowerCase() === 'men' ? 'men' : 'women',
      category: get('category') || 'Tops & Knitwear',
      color: get('color') || 'Black',
      price: Number.isFinite(price) ? price : 0,
      originalPrice: originalRaw && Number.isFinite(Number(originalRaw)) ? Number(originalRaw) : undefined,
      stock: Number.isFinite(stock) ? stock : 0,
      status:
        get('status') === 'Draft' || get('status') === 'Archived'
          ? (get('status') as Product['status'])
          : 'Published',
      sizes: sizesRaw
        ? sizesRaw.split('|').map((s) => s.trim()).filter(Boolean)
        : ['XS', 'S', 'M', 'L', 'XL'],
      image: imgRaw ? { src: imgRaw } : undefined,
      isPreOrder: get('ispreorder').toLowerCase() === 'true',
      dropDateIso: get('dropdateiso') || undefined,
      dropLabel: get('droplabel') || undefined,
    };
  });
}

export const AdminCsvImportModal: React.FC<AdminCsvImportModalProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const [rows, setRows] = useState<Array<Partial<Product>>>([]);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const downloadTemplate = () => {
    const sample = [
      'sku,title,brand,department,category,color,price,originalPrice,stock,status,sizes,image,isPreOrder,dropDateIso,dropLabel',
      'OV-NEW-001,"Tailored Wool Coat",OVAII,women,Outerwear,Stone,129,159,25,Published,"XS|S|M|L|XL",,false,,',
      'OV-DROP-002,"Limited Heavyweight Hoodie",OVAII,men,Tops & Knitwear,Black,78,,40,Published,"S|M|L|XL",,true,2027-01-15T18:00:00Z,"Winter Drop"',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ovaii-product-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (file: File) => {
    setError('');
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.length === 0) {
      setError('No product rows found. Make sure your CSV includes a header row and at least one product.');
      setRows([]);
      return;
    }
    setRows(parsed);
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setError('');
    try {
      const res = await api.importProductsCsv(rows);
      onImported(
        res.products,
        `Imported ${res.created} new, updated ${res.updated}${res.skipped ? `, skipped ${res.skipped}` : ''}`
      );
      setRows([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl max-h-[88vh] overflow-y-auto border border-neutral-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-[0.12em] text-neutral-950">
              Bulk Import Products via CSV
            </h3>
            <p className="text-[11px] text-neutral-500">
              Upload up to 200 rows. Existing SKUs or IDs update in place; new rows are created automatically.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1.5 border border-neutral-300 px-3 py-2 text-[11px] font-bold uppercase tracking-wider hover:border-neutral-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Download CSV Template
            </button>
            <label className="inline-flex items-center gap-1.5 bg-neutral-950 text-white px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider hover:bg-neutral-800 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Choose CSV File
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
            </label>
          </div>

          {error && (
            <div className="border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold text-[#0c5d37] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Ready to import {rows.length} product rows
              </p>
              <div className="border border-neutral-200 max-h-60 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Dept</th>
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rows.slice(0, 20).map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 font-mono text-[11px]">{r.sku || '—'}</td>
                        <td className="px-3 py-1.5 font-semibold">{r.title}</td>
                        <td className="px-3 py-1.5 uppercase text-[10px]">{r.department}</td>
                        <td className="px-3 py-1.5 tabular-nums">{Number(r.price || 0).toFixed(2)}</td>
                        <td className="px-3 py-1.5 tabular-nums">{r.stock ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 20 && (
                <p className="text-[11px] text-neutral-500">Showing first 20 of {rows.length} rows.</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || importing}
              onClick={() => void handleImport()}
              className="bg-[#018849] hover:bg-[#01703c] disabled:bg-neutral-300 text-white px-5 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
            >
              {importing ? 'Importing...' : `Import ${rows.length} Rows`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
