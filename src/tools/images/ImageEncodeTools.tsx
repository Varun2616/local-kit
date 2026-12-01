import React, { useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { Callout, CodeBlock, CopyButton, ErrorCallout, Panel, PrimaryButton, Segmented, Slider, StatGrid, Toggle } from '../../components/ui/Controls';
import { blobToDataUrl, canvasToAscii, canvasToBlob, canvasToBytes, createCanvas, decodeImage, encodeIco, extractPalette, fileBaseName, quantizeCanvas, resizeNearest } from '../../engines/image';
import { formatBytes } from '../../utils/format';
import { bundleAndDownloadZip, createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type EncodeMode = 'image-to-base64' | 'image-to-ico' | 'image-to-ascii' | 'pixel-art-maker' | 'app-icon-generator';

function useSourceImage() {
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setSource(null);
    setError('');
    if (!files[0]) return;
    let cancelled = false;
    void (async () => {
      try {
        const decoded = await decodeImage(files[0]);
        try {
          const { canvas, ctx } = createCanvas(decoded.width, decoded.height, true);
          ctx.drawImage(decoded.source, 0, 0);
          if (!cancelled) setSource(canvas);
        } finally {
          decoded.close();
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode that image.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);
  return { files, setFiles, source, error, setError };
}

function useResults() {
  const [results, setResults] = useState<DownloadItem[]>([]);
  useEffect(() => () => revokeDownloadItems(results), [results]);
  return { results, setResults };
}

const CanvasPreview: React.FC<{ canvas: HTMLCanvasElement | null; maxHeight?: number; pixelated?: boolean }> = ({ canvas, maxHeight = 360, pixelated = false }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target || !canvas) return;
    target.width = canvas.width;
    target.height = canvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(canvas, 0, 0);
  }, [canvas]);
  if (!canvas) return null;
  return (
    <canvas
      ref={ref}
      className="mx-auto h-auto w-auto max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
      style={{ maxHeight, imageRendering: pixelated ? 'pixelated' : 'auto' }}
    />
  );
};

function resizeSmooth(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function squareCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const size = Math.min(4096, Math.max(source.width, source.height));
  const { canvas, ctx } = createCanvas(size, size, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = size / Math.max(source.width, source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.drawImage(source, (size - w) / 2, (size - h) / 2, w, h);
  return canvas;
}

/* ------------------------------ base64 ------------------------------ */

const Base64Tool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setDataUrl('');
    setError('');
    if (!files[0]) return;
    let cancelled = false;
    void blobToDataUrl(files[0])
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not read the file.');
      });
    return () => {
      cancelled = true;
    };
  }, [files]);

  const sourceBytes = files[0]?.size ?? 0;
  const base64Bytes = Math.max(0, dataUrl.length - (dataUrl.indexOf(',') + 1));
  const overhead = sourceBytes > 0 ? Math.round((base64Bytes / sourceBytes - 1) * 100) : 0;
  const tooBig = dataUrl.length > 100 * 1024;
  const alt = files[0] ? fileBaseName(files[0].name) : 'image';
  const css = dataUrl ? `.asset {\n  background-image: url("${dataUrl}");\n  background-size: cover;\n  background-position: center;\n}` : '';
  const html = dataUrl ? `<img src="${dataUrl}" alt="${alt}" />` : '';

  return (
    <div className="space-y-4">
      <Panel title="Image to base64 data URL" description="The exact bytes of the selected file, encoded as a data URL — no re-encoding, no upload.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image file" />
        {files[0] && (
          <div className="mt-3">
            <StatGrid
              columns={3}
              items={[
                { label: 'File size', value: formatBytes(sourceBytes) },
                { label: 'Base64 characters', value: `${(base64Bytes / 1024).toFixed(1)} KB` },
                { label: 'Encoding overhead', value: `+${overhead}%`, hint: '33% is the usual cost' },
              ]}
            />
          </div>
        )}
      </Panel>
      {tooBig && (
        <Callout tone="warn">
          This data URL is {Math.round(dataUrl.length / 1024)} KB. Base64 adds roughly a third to the binary size and blocks
          the HTML parser, so keep it to small icons or use a file reference instead.
        </Callout>
      )}
      {dataUrl && (
        <div className="space-y-3">
          <CodeBlock code={dataUrl} label="data URL" maxHeight={140} language="text" />
          <CodeBlock code={css} label="CSS background-image" language="css" />
          <CodeBlock code={html} label="HTML img tag" language="html" />
        </div>
      )}
      <ErrorCallout message={error} />
    </div>
  );
};

/* ------------------------------ ico ------------------------------ */

const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const IcoTool: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSourceImage();
  const { results, setResults } = useResults();
  const [crisp, setCrisp] = useState(true);
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPreview(null);
    setResults([]);
  }, [source, crisp, setResults]);

  const build = async () => {
    if (!source) return;
    setBusy(true);
    setError('');
    try {
      const square = squareCanvas(source);
      const entries: { size: number; png: Uint8Array }[] = [];
      let largest: HTMLCanvasElement | null = null;
      for (const size of ICO_SIZES) {
        const scaled = crisp ? resizeNearest(square, size, size).canvas : resizeSmooth(square, size, size);
        entries.push({ size, png: await canvasToBytes(scaled, 'png') });
        if (size === 256) largest = scaled;
      }
      setPreview(largest);
      setResults([createDownloadItem(encodeIco(entries), `${files[0] ? fileBaseName(files[0].name) : 'icon'}.ico`, 'image/x-icon')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ICO encoding failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Image to multi-size .ico" description="Packs PNG renditions at 16, 32, 48, 64, 128 and 256 px into one Windows icon file.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image for the icon" />
        <div className="mt-4 space-y-3">
          <Toggle label="Crisp nearest-neighbour scaling" checked={crisp} onChange={setCrisp} hint="Best for pixel art and logos. Turn it off for photos, where smooth resampling looks better." />
          <div className="flex flex-wrap gap-1.5">
            {ICO_SIZES.map((size) => (
              <span key={size} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                {size}×{size}
              </span>
            ))}
          </div>
          <PrimaryButton onClick={build} disabled={!source} busy={busy} busyLabel="Packing ICO…">Build .ico</PrimaryButton>
        </div>
        <div className="mt-3">
          <Callout>The ICO holds one square rendition per size; non-square sources are centred on a transparent square first, so nothing is stretched.</Callout>
        </div>
      </Panel>
      {preview && (
        <Panel title="Largest rendition (256 px)">
          <CanvasPreview canvas={preview} maxHeight={256} />
        </Panel>
      )}
      <ErrorCallout message={error} />
      <ResultBar items={results} sourceBytes={files[0]?.size} onClear={() => setResults([])} summary="Windows icon · ICO" />
    </div>
  );
};

/* ------------------------------ ascii ------------------------------ */

const CHARSETS = [
  { id: 'classic', label: 'Classic', chars: '@%#*+=-:. ' },
  { id: 'blocks', label: 'Blocks', chars: '█▓▒░ ' },
  { id: 'binary', label: 'Binary', chars: '01' },
] as const;
type CharsetId = (typeof CHARSETS)[number]['id'];

const AsciiTool: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSourceImage();
  const { results, setResults } = useResults();
  const [columns, setColumns] = useState(100);
  const [charsetId, setCharsetId] = useState<CharsetId>('classic');
  const [invert, setInvert] = useState(false);
  const [ascii, setAscii] = useState('');

  useEffect(() => {
    setAscii('');
    setResults([]);
    if (!source) return;
    try {
      const preset = CHARSETS.find((c) => c.id === charsetId) ?? CHARSETS[0];
      setAscii(canvasToAscii(source, { columns, charset: preset.chars, invert }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not convert the image to ASCII.');
    }
  }, [source, columns, charsetId, invert, setError, setResults]);

  const exportText = () => {
    if (!ascii) return;
    setResults([createDownloadItem(ascii, `${files[0] ? fileBaseName(files[0].name) : 'image'}-ascii.txt`, 'text/plain;charset=utf-8')]);
  };

  return (
    <div className="space-y-4">
      <Panel title="Image to ASCII" description="Luminance is sampled live from the decoded image — change any control and the preview follows.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image to convert" />
        <div className="mt-4 space-y-4">
          <Slider label="Columns" value={columns} onChange={setColumns} min={40} max={200} unit=" chars" />
          <Segmented ariaLabel="Character set" value={charsetId} onChange={setCharsetId} options={CHARSETS.map((c) => ({ id: c.id, label: c.label }))} />
          <Toggle label="Invert luminance" checked={invert} onChange={setInvert} hint="For light artwork on a dark background." />
        </div>
      </Panel>
      <Panel
        title="Live preview"
        description={ascii ? `${ascii.length.toLocaleString()} characters · ${ascii.split('\n').length} lines` : 'Drop an image to render ASCII.'}
        actions={ascii ? (
          <div className="flex items-center gap-2">
            <CopyButton text={ascii} label="Copy ASCII" />
            <PrimaryButton onClick={exportText}>Export .txt</PrimaryButton>
          </div>
        ) : undefined}
      >
        {ascii ? (
          <pre className="max-h-[440px] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[10px] leading-[1.1] text-[var(--text-primary)]" style={{ whiteSpace: 'pre' }}>
            {ascii}
          </pre>
        ) : (
          <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
            The monospace preview appears here.
          </div>
        )}
        <div className="mt-3">
          <Callout>Characters are chosen by perceived luminance. A terminal with a square font will look denser than this preview.</Callout>
        </div>
      </Panel>
      <ErrorCallout message={error} />
      <ResultBar items={results} onClear={() => setResults([])} summary="Plain text · UTF-8" />
    </div>
  );
};

/* ------------------------------ pixel art ------------------------------ */

const PixelArtTool: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSourceImage();
  const { results, setResults } = useResults();
  const [across, setAcross] = useState(48);
  const [colors, setColors] = useState(12);
  const [busy, setBusy] = useState(false);
  const [art, setArt] = useState<{ small: HTMLCanvasElement; big: HTMLCanvasElement; palette: string[] } | null>(null);

  useEffect(() => {
    setArt(null);
    setResults([]);
    if (!source) return;
    try {
      const width = Math.max(1, Math.round(across));
      const height = Math.max(1, Math.round((across * source.height) / source.width));
      const down = resizeNearest(source, width, height).canvas;
      const small = quantizeCanvas(down, colors).canvas;
      const big = resizeNearest(small, small.width * 8, small.height * 8).canvas;
      setArt({ small, big, palette: [...new Set(extractPalette(small, colors, 1).map((c) => c.hex))] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the pixel art.');
    }
  }, [source, across, colors, setError, setResults]);

  const exportPngs = async () => {
    if (!art) return;
    setBusy(true);
    setError('');
    try {
      const base = files[0] ? fileBaseName(files[0].name) : 'pixel-art';
      setResults([
        createDownloadItem(await canvasToBlob(art.small, 'png'), `${base}-${art.small.width}px.png`, 'image/png'),
        createDownloadItem(await canvasToBlob(art.big, 'png'), `${base}-${art.big.width}px.png`, 'image/png'),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Pixel art maker" description="Downsample to a small pixel grid, quantise the palette, then scale back up with hard edges.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image to pixelate" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Slider label="Pixels across" value={across} onChange={setAcross} min={16} max={128} unit=" px" />
          <Slider label="Palette colours" value={colors} onChange={setColors} min={2} max={32} unit=" colours" />
        </div>
        <div className="mt-3">
          <Callout>Nearest-neighbour sampling keeps edges hard. Very small grids drop detail on purpose — raise “pixels across” for more fidelity.</Callout>
        </div>
      </Panel>
      <Panel
        title="Preview & export"
        description={art ? `${art.small.width} × ${art.small.height} art pixels · 8× export ${art.big.width} × ${art.big.height} px` : 'Drop an image to see the quantised result.'}
        actions={<PrimaryButton onClick={exportPngs} disabled={!art} busy={busy} busyLabel="Encoding…">Export 1× and 8× PNG</PrimaryButton>}
      >
        <div className="space-y-4">
          {art ? (
            <CanvasPreview canvas={art.big} maxHeight={420} pixelated />
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
              The pixelated preview appears here.
            </div>
          )}
          {art && art.palette.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">Quantised palette · {art.palette.length} colours</p>
              <div className="flex flex-wrap gap-1.5">
                {art.palette.map((hex) => (
                  <span key={hex} className="flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-1 font-mono text-[10px] text-[var(--text-secondary)]">
                    <span className="h-3 w-3 rounded-sm border border-[var(--border-subtle)]" style={{ background: hex }} />
                    {hex}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </Panel>
      <ErrorCallout message={error} />
      <ResultBar items={results} onClear={() => setResults([])} summary="Pixel art · PNG (1× + 8×)" />
    </div>
  );
};

/* ------------------------------ app icons ------------------------------ */

const APP_ICON_SPECS = [
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
  { name: 'android-chrome-192x192.png', size: 192, maskable: false },
  { name: 'android-chrome-512x512.png', size: 512, maskable: false },
  { name: 'maskable-512x512.png', size: 512, maskable: true },
];

const AppIconTool: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSourceImage();
  const [background, setBackground] = useState('#ffffff');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [generated, setGenerated] = useState<string[]>([]);

  useEffect(() => {
    setPreview(null);
    setGenerated([]);
  }, [source]);

  const build = async () => {
    if (!source) return;
    setBusy(true);
    setError('');
    try {
      const square = squareCanvas(source);
      const items: { name: string; data: Blob }[] = [];
      for (const spec of APP_ICON_SPECS) {
        const { canvas, ctx } = createCanvas(spec.size, spec.size, true);
        if (spec.maskable) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        const inset = spec.maskable ? Math.round(spec.size * 0.8) : spec.size;
        const offset = Math.round((spec.size - inset) / 2);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(square, offset, offset, inset, inset);
        if (spec.name === 'android-chrome-512x512.png') setPreview(canvas);
        items.push({ name: spec.name, data: await canvasToBlob(canvas, 'png') });
      }
      await bundleAndDownloadZip(items, 'localkit-app-icons.zip');
      setGenerated(items.map((item) => item.name));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the icon set.');
    } finally {
      setBusy(false);
    }
  };

  const html = `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
<link rel="icon" type="image/png" sizes="192x192" href="/android-chrome-192x192.png" />
<link rel="icon" type="image/png" sizes="512x512" href="/android-chrome-512x512.png" />
<!-- maskable-512x512.png goes in manifest.json with purpose "maskable" -->`;

  return (
    <div className="space-y-4">
      <Panel title="App icon generator" description="Produces apple-touch, Android launcher and maskable icons from one square artwork.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop a square-ish source image" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Maskable background</span>
            <span className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(background) ? background : '#ffffff'} onChange={(e) => setBackground(e.target.value)} aria-label="Maskable background colour" className="h-6 w-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0" />
              <input type="text" value={background} onChange={(e) => setBackground(e.target.value)} spellCheck={false} className="w-full bg-transparent font-mono text-xs uppercase text-[var(--text-primary)] outline-none" />
            </span>
          </label>
          <div className="flex items-end">
            <PrimaryButton onClick={build} disabled={!source} busy={busy} busyLabel="Building icons…">Build icons &amp; download ZIP</PrimaryButton>
          </div>
        </div>
        <div className="mt-3">
          <Callout>The maskable rendition keeps the artwork inside the 80% safe circle over a flat background, so Android can crop it to any launcher shape without clipping the subject.</Callout>
        </div>
      </Panel>
      {preview && (
        <Panel title="512 px preview" description={generated.length > 0 ? generated.join(' · ') : 'Android launcher icon'}>
          <CanvasPreview canvas={preview} maxHeight={256} />
        </Panel>
      )}
      <Panel title="index.html tags" description="Drop these in the document head; the maskable icon is declared in the manifest.">
        <CodeBlock code={html} label="html" language="html" maxHeight={180} />
      </Panel>
      <ErrorCallout message={error} />
    </div>
  );
};

export const ImageEncodeTools: React.FC<{ mode: EncodeMode }> = ({ mode }) => {
  if (mode === 'image-to-base64') return <Base64Tool />;
  if (mode === 'image-to-ico') return <IcoTool />;
  if (mode === 'image-to-ascii') return <AsciiTool />;
  if (mode === 'pixel-art-maker') return <PixelArtTool />;
  return <AppIconTool />;
};
