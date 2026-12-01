import React, { useEffect, useState } from 'react';
import { Download, Paperclip, Plus } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  attachFilesToPdf,
  extractEmbeddedImagesFromPdf,
  getPdfLib,
  inspectPdfDeep,
  listAndExtractAttachments,
  type PdfExtractedAttachment,
  type PdfInspectionReport,
} from '../../engines/pdfCore';
import { pdfToImages } from '../../engines/pdfConvert';
import {
  createDownloadItem,
  downloadBlobImmediate,
  revokeDownloadItems,
  type DownloadItem,
} from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type InspectorMode =
  | 'inspector'
  | 'page-counter'
  | 'page-dimensions'
  | 'fonts'
  | 'size-analyzer'
  | 'structure'
  | 'attachments'
  | 'images';

export const PdfInspectorSuite: React.FC<{ mode: InspectorMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<PdfInspectionReport | null>(null);
  const [batchCounts, setBatchCounts] = useState<
    { name: string; pages: number; size: number; firstDim: string }[]
  >([]);
  const [attachments, setAttachments] = useState<PdfExtractedAttachment[]>([]);
  const [attachAdditions, setAttachAdditions] = useState<File[]>([]);
  const [imageResults, setImageResults] = useState<DownloadItem[]>([]);
  const [pdfResults, setPdfResults] = useState<DownloadItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      revokeDownloadItems(imageResults);
      revokeDownloadItems(pdfResults);
    };
  }, [imageResults, pdfResults]);

  const handleFiles = async (next: File[]) => {
    revokeDownloadItems(imageResults);
    revokeDownloadItems(pdfResults);
    setImageResults([]);
    setPdfResults([]);
    setFiles(next);
    setReport(null);
    setBatchCounts([]);
    setAttachments([]);
    setError('');
    if (next.length === 0) return;

    setLoading(true);
    try {
      if (mode === 'page-counter') {
        const { PDFDocument } = await getPdfLib();
        const rows: typeof batchCounts = [];
        for (const f of next) {
          const bytes = new Uint8Array(await f.arrayBuffer());
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const first = doc.getPage(0)?.getSize();
          rows.push({
            name: f.name,
            pages: doc.getPageCount(),
            size: f.size,
            firstDim: first ? `${Math.round(first.width)}×${Math.round(first.height)} pt` : '-',
          });
        }
        setBatchCounts(rows);
      } else {
        const bytes = new Uint8Array(await next[0].arrayBuffer());
        if (mode === 'attachments') {
          setAttachments(await listAndExtractAttachments(bytes));
        } else if (mode === 'images') {
          const embedded = await extractEmbeddedImagesFromPdf(bytes);
          if (embedded.length > 0) {
            setImageResults(
              embedded.map((im) => createDownloadItem(im.bytes, im.name, im.mimeType))
            );
          } else {
            const rendered = await pdfToImages(bytes, {
              format: 'png',
              dpi: 150,
              baseName: next[0].name,
            });
            setImageResults(
              rendered.map((r) => createDownloadItem(r.bytes, r.name, r.mimeType))
            );
          }
        } else {
          setReport(await inspectPdfDeep(bytes));
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Inspection failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAttachFiles = async () => {
    if (files.length === 0 || attachAdditions.length === 0) return;
    setLoading(true);
    setError('');
    try {
      const pdfBytes = new Uint8Array(await files[0].arrayBuffer());
      const payload = await Promise.all(
        attachAdditions.map(async (f) => ({
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
          mimeType: f.type,
        }))
      );
      const out = await attachFilesToPdf(pdfBytes, payload);
      const base = files[0].name.replace(/\.pdf$/i, '');
      revokeDownloadItems(pdfResults);
      setPdfResults([createDownloadItem(out, `${base}-with-attachments.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to embed attachments.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        accept="application/pdf,.pdf"
        multiple={mode === 'page-counter'}
        label={mode === 'page-counter' ? 'Drop one or more PDF files' : 'Drop a PDF file to inspect'}
      />

      {loading && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
          Analyzing PDF structure locally…
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {mode === 'page-counter' && batchCounts.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
            <span className="font-semibold tabular-nums">
              Total: {batchCounts.reduce((s, r) => s + r.pages, 0)} pages across {batchCounts.length} PDFs
            </span>
            <button
              type="button"
              onClick={() => {
                const csv = [
                  'Filename,Pages,SizeBytes,FirstPageSize',
                  ...batchCounts.map((r) => `"${r.name}",${r.pages},${r.size},"${r.firstDim}"`),
                ].join('\n');
                downloadBlobImmediate(csv, 'pdf-page-counts.csv', 'text/csv');
              }}
              className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1 font-medium hover:border-[var(--accent)]"
            >
              Export CSV
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2">File</th>
                <th className="px-4 py-2">Pages</th>
                <th className="px-4 py-2">Size</th>
                <th className="px-4 py-2">Page 1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {batchCounts.map((row, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-2 font-medium">{row.name}</td>
                  <td className="px-4 py-2 font-mono tabular-nums">{row.pages}</td>
                  <td className="px-4 py-2 font-mono tabular-nums">{formatBytes(row.size)}</td>
                  <td className="px-4 py-2 font-mono text-[var(--text-muted)]">{row.firstDim}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {report && mode === 'inspector' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {[
            ['PDF Version', `PDF ${report.headerVersion}`],
            ['Pages', String(report.pageCount)],
            ['File Size', formatBytes(report.fileSize)],
            ['Encryption', report.encrypted ? 'Encrypted' : 'None'],
            ['Fonts Found', String(report.fonts.length)],
            ['Form Fields', String(report.formFields.length)],
            ['Outlines', String(report.outlinesCount)],
            ['Attachments', String(report.attachmentsCount)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <p className="text-[var(--text-muted)]">{k}</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{v}</p>
            </div>
          ))}
          <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="mb-2 font-semibold">Metadata Dictionary</h3>
            <dl className="grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
              {Object.entries(report.metadata).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border-subtle)] py-1">
                  <dt className="text-[var(--text-muted)]">{k}</dt>
                  <dd className="truncate text-right">{v || '—'}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {report && mode === 'page-dimensions' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2">Page</th>
                <th className="px-4 py-2">Points (pt)</th>
                <th className="px-4 py-2">Millimeters (mm)</th>
                <th className="px-4 py-2">Inches (in)</th>
                <th className="px-4 py-2">Rotation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
              {report.pages.map((p) => (
                <tr key={p.pageNumber}>
                  <td className="px-4 py-2">#{p.pageNumber}</td>
                  <td className="px-4 py-2">{p.widthPt} × {p.heightPt}</td>
                  <td className="px-4 py-2">
                    {(p.widthPt * 0.352778).toFixed(1)} × {(p.heightPt * 0.352778).toFixed(1)}
                  </td>
                  <td className="px-4 py-2">
                    {(p.widthPt / 72).toFixed(2)} × {(p.heightPt / 72).toFixed(2)}
                  </td>
                  <td className="px-4 py-2">{p.rotation}°</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {report && mode === 'fonts' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
          {report.fonts.length === 0 ? (
            <p className="p-4 text-xs text-[var(--text-muted)]">No font dictionaries found.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2">Font Name</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2">Encoding</th>
                  <th className="px-4 py-2">Embedded</th>
                  <th className="px-4 py-2">Pages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {report.fonts.map((f, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 font-mono">{f.name}</td>
                    <td className="px-4 py-2 font-mono">{f.subtype}</td>
                    <td className="px-4 py-2 font-mono text-[var(--text-muted)]">{f.encoding}</td>
                    <td className="px-4 py-2">{f.embedded ? 'Yes' : 'No'}</td>
                    <td className="px-4 py-2 font-mono text-[var(--text-muted)]">
                      {f.pages.slice(0, 8).join(', ')}
                      {f.pages.length > 8 ? '…' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {report && mode === 'size-analyzer' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
          <p className="font-semibold">
            Stream & Object Breakdown ({report.sizeBreakdown.indirectObjectCount} indirect objects,{' '}
            {formatBytes(report.fileSize)} file total)
          </p>
          {(
            [
              ['Embedded Images', report.sizeBreakdown.imagesBytes],
              ['Page Content & Other Streams', report.sizeBreakdown.contentsBytes],
              ['Embedded Fonts', report.sizeBreakdown.fontsBytes],
              ['Metadata / XMP', report.sizeBreakdown.metadataBytes],
              ['Dictionaries & Cross-Reference Overhead', report.sizeBreakdown.otherObjectsBytes],
            ] as const
          ).map(([label, bytes]) => {
            const pct = Math.min(100, Math.round((bytes / Math.max(1, report.fileSize)) * 100));
            return (
              <div key={label} className="space-y-1">
                <div className="flex justify-between">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums">
                    {formatBytes(bytes)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {report && mode === 'structure' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold">
            Indirect Objects Explorer (showing {report.structurePreview.length} of{' '}
            {report.sizeBreakdown.indirectObjectCount})
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
            {report.structurePreview.map((obj, idx) => (
              <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <span className="font-semibold text-[var(--accent)]">{obj.ref}</span>
                <span className="text-[var(--text-primary)]">{obj.type}</span>
                <span className="text-[var(--text-muted)] truncate max-w-md">
                  {obj.keys.join(' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'attachments' && files.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
            <h3 className="font-semibold flex items-center gap-1.5">
              <Paperclip className="h-3.5 w-3.5" />
              Embedded attachments ({attachments.length})
            </h3>
            {attachments.length === 0 ? (
              <p className="text-[var(--text-muted)]">No embedded files found inside this PDF.</p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {attachments.map((att, i) => (
                  <li key={i} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium">{att.name}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatBytes(att.bytes.byteLength)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlobImmediate(att.bytes, att.name, att.mimeType)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 py-1 hover:border-[var(--accent)]"
                    >
                      <Download className="h-3 w-3" />
                      Extract
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
            <h3 className="font-semibold">Embed new attachments into PDF</h3>
            <input
              type="file"
              multiple
              onChange={(e) =>
                setAttachAdditions(e.target.files ? Array.from(e.target.files) : [])
              }
            />
            <button
              type="button"
              disabled={loading || attachAdditions.length === 0}
              onClick={handleAttachFiles}
              className="lk-interactive inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Attach {attachAdditions.length} file(s) & Export PDF
            </button>
          </div>

          <ResultBar
            items={pdfResults}
            onClear={() => {
              revokeDownloadItems(pdfResults);
              setPdfResults([]);
            }}
          />
        </div>
      )}

      {mode === 'images' && (
        <ResultBar
          items={imageResults}
          zipName="pdf-images.zip"
          summary="Extracted embedded raster images (or rendered page PNGs if none embedded)."
          onClear={() => {
            revokeDownloadItems(imageResults);
            setImageResults([]);
          }}
        />
      )}
    </div>
  );
};
