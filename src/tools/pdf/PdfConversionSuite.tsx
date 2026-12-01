import React, { useEffect, useState } from 'react';
import { Copy, FileOutput } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  docxToPdf,
  extractPdfTextPages,
  htmlToPdf,
  imagesToPdf,
  markdownToPdf,
  pdfPagesToSemanticHtml,
  pdfToImages,
  pptxToPdf,
  textToPdf,
  type PagePreset,
} from '../../engines/pdfConvert';
import {
  createDownloadItem,
  downloadBlobImmediate,
  revokeDownloadItems,
  type DownloadItem,
} from '../../utils/download';

export type ConversionMode =
  | 'images-to-pdf'
  | 'pdf-to-images'
  | 'pdf-to-png'
  | 'pdf-to-jpg'
  | 'pdf-to-webp'
  | 'pdf-to-text'
  | 'pdf-word-counter'
  | 'pdf-to-html'
  | 'text-to-pdf'
  | 'markdown-to-pdf'
  | 'html-to-pdf'
  | 'docx-to-pdf'
  | 'pptx-to-pdf';

export const PdfConversionSuite: React.FC<{ mode: ConversionMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState<PagePreset>('a4');
  const [landscape, setLandscape] = useState(false);
  const [marginPt, setMarginPt] = useState(24);

  const [imgFormat, setImgFormat] = useState<'png' | 'jpg' | 'webp'>(
    mode === 'pdf-to-jpg' ? 'jpg' : mode === 'pdf-to-webp' ? 'webp' : 'png'
  );
  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(0.9);
  const [pageRange, setPageRange] = useState('');

  const [sourceText, setSourceText] = useState(
    mode === 'markdown-to-pdf'
      ? '# LocalKit Document\n\nConverted **100% offline** in your browser.\n\n- Zero server uploads\n- Clean vector PDF output\n\n```ts\nconsole.log("hello local-kit");\n```'
      : mode === 'html-to-pdf'
        ? '<h1>LocalKit HTML Export</h1>\n<p>This HTML snippet is converted locally into a multi-page PDF.</p>\n<ul><li>Fast vector rendering</li><li>Private offline execution</li></ul>'
        : 'Paste or drop plain text here to convert into a clean paginated PDF.'
  );

  const [extractedText, setExtractedText] = useState('');
  const [extractedHtml, setExtractedHtml] = useState('');
  const [wordStats, setWordStats] = useState<{
    words: number;
    chars: number;
    charsNoSpaces: number;
    sentences: number;
    readingMin: number;
    pages: number;
    topWords: [string, number][];
  } | null>(null);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const handleFiles = async (next: File[]) => {
    revokeDownloadItems(results);
    setResults([]);
    setFiles(next);
    setExtractedText('');
    setExtractedHtml('');
    setWordStats(null);
    setError('');

    if (next.length === 0) return;
    if (mode === 'text-to-pdf' || mode === 'markdown-to-pdf' || mode === 'html-to-pdf') {
      setSourceText(await next[0].text());
    }
  };

  const run = async () => {
    setProcessing(true);
    setError('');
    try {
      if (mode === 'images-to-pdf') {
        if (files.length === 0) throw new Error('Drop at least one image.');
        const out = await imagesToPdf(files, { pagePreset: preset, landscape, marginPt });
        revokeDownloadItems(results);
        setResults([createDownloadItem(out, 'images.pdf', 'application/pdf')]);
      } else if (
        mode === 'pdf-to-images' ||
        mode === 'pdf-to-png' ||
        mode === 'pdf-to-jpg' ||
        mode === 'pdf-to-webp'
      ) {
        if (files.length === 0) throw new Error('Drop a PDF file.');
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const fmt =
          mode === 'pdf-to-png'
            ? 'png'
            : mode === 'pdf-to-jpg'
              ? 'jpg'
              : mode === 'pdf-to-webp'
                ? 'webp'
                : imgFormat;
        const rendered = await pdfToImages(bytes, {
          format: fmt,
          dpi,
          quality,
          pageRange,
          baseName: files[0].name,
        });
        revokeDownloadItems(results);
        setResults(rendered.map((r) => createDownloadItem(r.bytes, r.name, r.mimeType)));
      } else if (mode === 'pdf-to-text' || mode === 'pdf-word-counter' || mode === 'pdf-to-html') {
        if (files.length === 0) throw new Error('Drop a PDF file.');
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const pages = await extractPdfTextPages(bytes);
        const fullText = pages
          .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
          .join('\n\n');
        setExtractedText(fullText);

        if (mode === 'pdf-to-html') {
          const html = pdfPagesToSemanticHtml(pages, files[0].name.replace(/\.pdf$/i, ''));
          setExtractedHtml(html);
          revokeDownloadItems(results);
          setResults([
            createDownloadItem(
              html,
              `${files[0].name.replace(/\.pdf$/i, '')}.html`,
              'text/html'
            ),
          ]);
        } else if (mode === 'pdf-word-counter') {
          const raw = pages.map((p) => p.text).join(' ');
          const wordsList = raw.toLowerCase().match(/[a-z0-9']+/g) ?? [];
          const freq = new Map<string, number>();
          for (const w of wordsList) {
            if (w.length < 3) continue;
            freq.set(w, (freq.get(w) ?? 0) + 1);
          }
          const topWords = Array.from(freq.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15);
          setWordStats({
            words: wordsList.length,
            chars: raw.length,
            charsNoSpaces: raw.replace(/\s+/g, '').length,
            sentences: (raw.match(/[.!?]+/g) ?? []).length,
            readingMin: Math.max(1, Math.ceil(wordsList.length / 220)),
            pages: pages.length,
            topWords,
          });
        } else {
          revokeDownloadItems(results);
          setResults([
            createDownloadItem(
              fullText,
              `${files[0].name.replace(/\.pdf$/i, '')}.txt`,
              'text/plain'
            ),
          ]);
        }
      } else if (mode === 'text-to-pdf') {
        const out = await textToPdf(sourceText, {
          pageSize: preset === 'fit' ? 'a4' : preset,
        });
        revokeDownloadItems(results);
        setResults([createDownloadItem(out, 'text.pdf', 'application/pdf')]);
      } else if (mode === 'markdown-to-pdf') {
        const out = await markdownToPdf(sourceText, {
          pageSize: preset === 'fit' ? 'a4' : preset,
        });
        revokeDownloadItems(results);
        setResults([createDownloadItem(out, 'markdown.pdf', 'application/pdf')]);
      } else if (mode === 'html-to-pdf') {
        const out = await htmlToPdf(sourceText, {
          pageSize: preset === 'fit' ? 'a4' : preset,
        });
        revokeDownloadItems(results);
        setResults([createDownloadItem(out, 'document.pdf', 'application/pdf')]);
      } else if (mode === 'docx-to-pdf') {
        if (files.length === 0) throw new Error('Drop a document file (.docx, .odt, .rtf, .md, .html, or .txt).');
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const { pdf, html } = await docxToPdf(bytes, files[0].name, {
          pageSize: preset === 'fit' ? 'a4' : preset,
          marginPt: Math.max(24, marginPt),
        });
        setExtractedHtml(html);
        revokeDownloadItems(results);
        setResults([
          createDownloadItem(
            pdf,
            `${files[0].name.replace(/\.(docx|doc|odt|rtf|md|markdown|html?|txt)$/i, '')}.pdf`,
            'application/pdf'
          ),
        ]);
      } else if (mode === 'pptx-to-pdf') {
        if (files.length === 0) throw new Error('Drop a .pptx file.');
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const { pdf } = await pptxToPdf(bytes);
        revokeDownloadItems(results);
        setResults([
          createDownloadItem(
            pdf,
            `${files[0].name.replace(/\.pptx$/i, '')}.pdf`,
            'application/pdf'
          ),
        ]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setProcessing(false);
    }
  };

  const isTextEditorMode =
    mode === 'text-to-pdf' || mode === 'markdown-to-pdf' || mode === 'html-to-pdf';

  const accept =
    mode === 'images-to-pdf'
      ? 'image/*'
      : mode === 'docx-to-pdf'
        ? '.docx,.odt,.rtf,.md,.markdown,.html,.htm,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/rtf,text/plain,text/html'
        : mode === 'pptx-to-pdf'
          ? '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation'
          : isTextEditorMode
            ? '.txt,.md,.markdown,.html,.htm,text/*'
            : 'application/pdf,.pdf';

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        accept={accept}
        multiple={mode === 'images-to-pdf'}
        label={
          mode === 'images-to-pdf'
            ? 'Drop PNG, JPG, or WebP images'
            : mode === 'docx-to-pdf'
              ? 'Drop a .docx, .odt, .rtf, .md, .html, or .txt document'
              : mode === 'pptx-to-pdf'
                ? 'Drop a .pptx PowerPoint deck'
                : isTextEditorMode
                  ? 'Optional: drop a source file or edit directly below'
                  : 'Drop a PDF file'
        }
      />

      {isTextEditorMode && (
        <textarea
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          rows={12}
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 font-mono text-xs text-[var(--text-primary)]"
        />
      )}

      <div className="lk-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
        {(mode === 'images-to-pdf' ||
          mode === 'docx-to-pdf' ||
          mode === 'text-to-pdf' ||
          mode === 'markdown-to-pdf' ||
          mode === 'html-to-pdf') && (
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Page size</span>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as PagePreset)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-primary)]"
              >
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="legal">Legal</option>
                {mode === 'images-to-pdf' && <option value="fit">Fit to image size</option>}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Margin (pt)</span>
              <input
                type="number"
                min={12}
                max={120}
                value={marginPt}
                onChange={(e) => setMarginPt(Math.max(12, Number(e.target.value)))}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[var(--text-primary)]"
              />
            </label>
            {mode === 'images-to-pdf' && (
              <label className="flex items-end gap-2 pb-2">
                <input
                  type="checkbox"
                  checked={landscape}
                  onChange={(e) => setLandscape(e.target.checked)}
                />
                Landscape page
              </label>
            )}
          </div>
        )}

        {(mode === 'pdf-to-images' ||
          mode === 'pdf-to-png' ||
          mode === 'pdf-to-jpg' ||
          mode === 'pdf-to-webp') && (
          <div className="grid gap-3 sm:grid-cols-4">
            {mode === 'pdf-to-images' && (
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Format</span>
                <select
                  value={imgFormat}
                  onChange={(e) => setImgFormat(e.target.value as 'png' | 'jpg' | 'webp')}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 uppercase"
                >
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                  <option value="webp">WebP</option>
                </select>
              </label>
            )}
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">DPI</span>
              <select
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value))}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
              >
                <option value={72}>72 DPI</option>
                <option value={150}>150 DPI</option>
                <option value={200}>200 DPI</option>
                <option value={300}>300 DPI</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">
                Quality ({Math.round(quality * 100)}%)
              </span>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">
                Pages (blank = all)
              </span>
              <input
                type="text"
                value={pageRange}
                onChange={(e) => setPageRange(e.target.value)}
                placeholder="1-5"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
              />
            </label>
          </div>
        )}

        <button
          type="button"
          disabled={processing || (!isTextEditorMode && files.length === 0)}
          onClick={run}
          className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
        >
          <FileOutput className="h-3.5 w-3.5" />
          {processing ? 'Converting…' : 'Convert & Export'}
        </button>
      </div>

      {wordStats && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            {[
              ['Words', wordStats.words],
              ['Characters', wordStats.chars],
              ['No Spaces', wordStats.charsNoSpaces],
              ['Sentences', wordStats.sentences],
              ['Pages', wordStats.pages],
              ['Read Time', `${wordStats.readingMin} min`],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                <p className="text-[var(--text-muted)]">{k}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          {wordStats.topWords.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs">
              <p className="mb-2 font-semibold">Most frequent terms</p>
              <div className="flex flex-wrap gap-1.5">
                {wordStats.topWords.map(([word, count]) => (
                  <span
                    key={word}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[11px]"
                  >
                    {word} <span className="text-[var(--text-muted)]">×{count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {extractedText && mode === 'pdf-to-text' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Extracted Text</span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(extractedText)}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2.5 py-1 hover:border-[var(--accent)]"
            >
              <Copy className="h-3 w-3" />
              Copy text
            </button>
          </div>
          <textarea
            readOnly
            value={extractedText}
            rows={12}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs"
          />
        </div>
      )}

      {extractedHtml && (mode === 'pdf-to-html' || mode === 'docx-to-pdf') && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Extracted HTML Preview</span>
            <button
              type="button"
              onClick={() => downloadBlobImmediate(extractedHtml, 'extracted.html', 'text/html')}
              className="rounded border border-[var(--border-subtle)] px-2.5 py-1"
            >
              Save HTML
            </button>
          </div>
          <textarea
            readOnly
            value={extractedHtml}
            rows={8}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px]"
          />
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <ResultBar
        items={results}
        zipName="pdf-export.zip"
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
