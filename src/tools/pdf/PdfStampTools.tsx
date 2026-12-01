import React, { useEffect, useState } from 'react';
import { Stamp } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  formatPageNumberLabel,
  getPdfLib,
  stampTextPages,
  type StampPosition,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type StampMode = 'page-numbers' | 'bates' | 'header-footer' | 'watermark' | 'add-date';

export const PdfStampTools: React.FC<{ mode: StampMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [position, setPosition] = useState<StampPosition>(
    mode === 'watermark' ? 'center' : mode === 'add-date' ? 'top-right' : 'bottom-center'
  );
  const [numFormat, setNumFormat] = useState<'number' | 'page-of' | 'slash' | 'roman-lower' | 'roman-upper'>('page-of');
  const [startAt, setStartAt] = useState(1);
  const [skipFirst, setSkipFirst] = useState(false);

  const [batesPrefix, setBatesPrefix] = useState('EXH-');
  const [batesSuffix, setBatesSuffix] = useState('');
  const [batesDigits, setBatesDigits] = useState(6);

  const [headerLeft, setHeaderLeft] = useState('{filename}');
  const [headerCenter, setHeaderCenter] = useState('');
  const [headerRight, setHeaderRight] = useState('{date}');
  const [footerLeft, setFooterLeft] = useState('Confidential');
  const [footerCenter, setFooterCenter] = useState('');
  const [footerRight, setFooterRight] = useState('Page {page} of {total}');

  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmAngle, setWmAngle] = useState(-35);
  const [wmTile, setWmTile] = useState(false);
  const [wmImage, setWmImage] = useState<File[]>([]);

  const [dateValue, setDateValue] = useState(() => new Date().toISOString().slice(0, 10));
  const [datePrefix, setDatePrefix] = useState('Date: ');

  const [fontSize, setFontSize] = useState(mode === 'watermark' ? 42 : 11);
  const [colorHex, setColorHex] = useState(mode === 'watermark' ? '#475569' : '#111827');
  const [pageRange, setPageRange] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const applyTokens = (tpl: string, p: number, total: number, filename: string) =>
    tpl
      .replaceAll('{page}', String(p))
      .replaceAll('{total}', String(total))
      .replaceAll('{date}', dateValue)
      .replaceAll('{filename}', filename);

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      let bytes: Uint8Array = new Uint8Array(await files[0].arrayBuffer());
      const base = files[0].name.replace(/\.pdf$/i, '');

      if (mode === 'page-numbers') {
        bytes = await stampTextPages(bytes, {
          getText: (p, tot) => formatPageNumberLabel(p, tot, numFormat, startAt),
          position,
          fontSize,
          colorHex,
          skipFirst,
          pageRange,
        });
      } else if (mode === 'bates') {
        bytes = await stampTextPages(bytes, {
          getText: (p) =>
            `${batesPrefix}${String(startAt + p - 1).padStart(batesDigits, '0')}${batesSuffix}`,
          position,
          fontSize,
          colorHex,
          pageRange,
        });
      } else if (mode === 'add-date') {
        bytes = await stampTextPages(bytes, {
          getText: () => `${datePrefix}${dateValue}`,
          position,
          fontSize,
          colorHex,
          pageRange,
        });
      } else if (mode === 'header-footer') {
        const zones: [StampPosition, string][] = [
          ['top-left', headerLeft],
          ['top-center', headerCenter],
          ['top-right', headerRight],
          ['bottom-left', footerLeft],
          ['bottom-center', footerCenter],
          ['bottom-right', footerRight],
        ];
        for (const [pos, tpl] of zones) {
          if (!tpl.trim()) continue;
          bytes = await stampTextPages(bytes, {
            getText: (p, tot) => applyTokens(tpl, p, tot, files[0].name),
            position: pos,
            fontSize,
            colorHex,
            pageRange,
          });
        }
      } else if (mode === 'watermark') {
        if (wmImage.length > 0) {
          const { PDFDocument, degrees } = await getPdfLib();
          const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const imgBytes = new Uint8Array(await wmImage[0].arrayBuffer());
          const isPng = imgBytes[0] === 0x89 && imgBytes[1] === 0x50;
          const img = isPng ? await doc.embedPng(imgBytes) : await doc.embedJpg(imgBytes);
          for (const page of doc.getPages()) {
            const { width, height } = page.getSize();
            const scale = Math.min((width * 0.45) / img.width, (height * 0.45) / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            page.drawImage(img, {
              x: (width - w) / 2,
              y: (height - h) / 2,
              width: w,
              height: h,
              opacity: wmOpacity,
              rotate: degrees(wmAngle),
            });
          }
          bytes = await doc.save({ useObjectStreams: true });
        } else {
          bytes = await stampTextPages(bytes, {
            getText: () => wmText,
            position,
            fontSize,
            colorHex,
            opacity: wmOpacity,
            rotateDeg: wmAngle,
            tileWatermark: wmTile,
            pageRange,
          });
        }
      }

      revokeDownloadItems(results);
      setResults([createDownloadItem(bytes, `${base}-${mode}.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stamp PDF.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={(f) => {
          revokeDownloadItems(results);
          setResults([]);
          setFiles(f);
        }}
        accept="application/pdf,.pdf"
        label="Drop a PDF file"
      />

      {files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
          {mode === 'page-numbers' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Format</span>
                <select
                  value={numFormat}
                  onChange={(e) => setNumFormat(e.target.value as typeof numFormat)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  <option value="page-of">Page 1 of N</option>
                  <option value="number">1, 2, 3</option>
                  <option value="slash">1 / N</option>
                  <option value="roman-lower">i, ii, iii</option>
                  <option value="roman-upper">I, II, III</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Starting number</span>
                <input
                  type="number"
                  min={1}
                  value={startAt}
                  onChange={(e) => setStartAt(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={skipFirst}
                  onChange={(e) => setSkipFirst(e.target.checked)}
                />
                Skip cover page (page 1)
              </label>
            </div>
          )}

          {mode === 'bates' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Prefix</span>
                <input
                  type="text"
                  value={batesPrefix}
                  onChange={(e) => setBatesPrefix(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Start number</span>
                <input
                  type="number"
                  min={0}
                  value={startAt}
                  onChange={(e) => setStartAt(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Zero-pad digits</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={batesDigits}
                  onChange={(e) => setBatesDigits(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Suffix</span>
                <input
                  type="text"
                  value={batesSuffix}
                  onChange={(e) => setBatesSuffix(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
            </div>
          )}

          {mode === 'add-date' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Date string</span>
                <input
                  type="text"
                  value={dateValue}
                  onChange={(e) => setDateValue(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Label prefix</span>
                <input
                  type="text"
                  value={datePrefix}
                  onChange={(e) => setDatePrefix(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                />
              </label>
            </div>
          )}

          {mode === 'header-footer' && (
            <div className="space-y-3">
              <p className="text-[var(--text-muted)]">
                Available tokens: <code className="font-mono">{'{page}'}</code>,{' '}
                <code className="font-mono">{'{total}'}</code>,{' '}
                <code className="font-mono">{'{date}'}</code>,{' '}
                <code className="font-mono">{'{filename}'}</code>
              </p>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <input
                  value={headerLeft}
                  onChange={(e) => setHeaderLeft(e.target.value)}
                  placeholder="Header left"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={headerCenter}
                  onChange={(e) => setHeaderCenter(e.target.value)}
                  placeholder="Header center"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={headerRight}
                  onChange={(e) => setHeaderRight(e.target.value)}
                  placeholder="Header right"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={footerLeft}
                  onChange={(e) => setFooterLeft(e.target.value)}
                  placeholder="Footer left"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={footerCenter}
                  onChange={(e) => setFooterCenter(e.target.value)}
                  placeholder="Footer center"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={footerRight}
                  onChange={(e) => setFooterRight(e.target.value)}
                  placeholder="Footer right"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {mode === 'watermark' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="space-y-1 sm:col-span-2">
                  <span className="block font-medium text-[var(--text-secondary)]">Watermark text</span>
                  <input
                    type="text"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-[var(--text-secondary)]">
                    Opacity ({Math.round(wmOpacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.05}
                    max={0.9}
                    step={0.05}
                    value={wmOpacity}
                    onChange={(e) => setWmOpacity(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-[var(--text-secondary)]">Angle (°)</span>
                  <input
                    type="number"
                    min={-180}
                    max={180}
                    value={wmAngle}
                    onChange={(e) => setWmAngle(Number(e.target.value))}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={wmTile}
                    onChange={(e) => setWmTile(e.target.checked)}
                  />
                  Tile watermark across full page
                </label>
                <label className="flex items-center gap-2">
                  <span>Optional image watermark (PNG/JPG):</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => setWmImage(e.target.files ? Array.from(e.target.files) : [])}
                    className="text-[11px]"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-4 border-t border-[var(--border-subtle)] pt-3">
            {mode !== 'header-footer' && (
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Position</span>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as StampPosition)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  <option value="top-left">Top left</option>
                  <option value="top-center">Top center</option>
                  <option value="top-right">Top right</option>
                  <option value="center">Center</option>
                  <option value="bottom-left">Bottom left</option>
                  <option value="bottom-center">Bottom center</option>
                  <option value="bottom-right">Bottom right</option>
                </select>
              </label>
            )}
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Font size (pt)</span>
              <input
                type="number"
                min={6}
                max={96}
                value={fontSize}
                onChange={(e) => setFontSize(Math.max(6, Number(e.target.value)))}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Color</span>
              <input
                type="color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Pages (blank = all)</span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="e.g. 1-3, 5"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            <Stamp className="h-3.5 w-3.5" />
            {processing ? 'Stamping…' : 'Apply Stamp & Export PDF'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <ResultBar
        items={results}
        sourceBytes={files[0]?.size}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
