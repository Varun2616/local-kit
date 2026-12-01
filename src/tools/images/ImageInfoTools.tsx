import React, { useEffect, useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { Callout, CopyButton, ErrorCallout, Panel, PrimaryButton, Segmented, Slider, StatGrid } from '../../components/ui/Controls';
import { formatGps, readMetadata, type MetadataReport } from '../../engines/exif';
import { canvasToBlob, createCanvas, decodeImage, fileBaseName, type RasterFormat } from '../../engines/image';
import { formatBytes, formatDelta } from '../../utils/format';
import { downloadBlobImmediate } from '../../utils/download';

export type InfoMode = 'image-metadata' | 'remove-metadata' | 'image-dimensions';

const GROUPS = ['Container', 'Image', 'Camera', 'Exposure', 'GPS'] as const;
const EXPOSURE_TAGS = new Set(['ExposureTime', 'FNumber', 'ExposureProgram', 'ISOSpeedRatings', 'ShutterSpeedValue', 'ApertureValue', 'ExposureBiasValue', 'MeteringMode', 'Flash', 'FocalLength', 'FocalLengthIn35mmFilm', 'SceneCaptureType']);

/* ---------------------------- metadata ---------------------------- */

const MetadataTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<MetadataReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setReport(null);
    setError('');
    setBusy(false);
    if (!files[0]) return;
    let cancelled = false;
    setBusy(true);
    void (async () => {
      try {
        const next = await readMetadata(files[0]);
        if (!cancelled) setReport(next);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not read this file.');
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  return (
    <div className="space-y-4">
      <Panel title="Image metadata" description="Reads JPEG APP1 (TIFF/Exif/GPS) and PNG text/eXIf chunks locally. Nothing is uploaded or rewritten.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image to inspect" />
        {busy && <p className="mt-3 text-xs text-[var(--text-muted)]">Reading container metadata…</p>}
      </Panel>

      {report && (
        <>
          <Panel
            title="Summary"
            description="Container facts come from the file headers; camera fields come from the embedded Exif IFDs."
            actions={<CopyButton text={JSON.stringify(report, null, 2)} label="Copy as JSON" />}
          >
            <StatGrid
              columns={4}
              items={[
                { label: 'Format', value: report.format || 'unknown' },
                { label: 'Pixels', value: `${report.width} × ${report.height}` },
                { label: 'File size', value: formatBytes(report.bytes) },
                { label: 'Exif present', value: report.hasExif ? 'Yes' : 'No', hint: `${report.fields.length} fields` },
              ]}
            />
          </Panel>

          {report.gps && (
            <Panel title="GPS position" description="Decimal degrees, formatted from the GPS IFD.">
              <p className="font-mono text-sm text-[var(--text-primary)]">{formatGps(report.gps)}</p>
            </Panel>
          )}

          {report.warnings.length > 0 && (
            <Callout tone="warn">
              <ul className="list-disc space-y-1 pl-4">
                {report.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </Callout>
          )}

          {GROUPS.map((group) => {
            const fields = report.fields.filter((field) => (field.group === 'Camera' && EXPOSURE_TAGS.has(field.tag) ? 'Exposure' : field.group) === group);
            if (fields.length === 0) return null;
            return (
              <Panel key={group} title={group} description={`${fields.length} field${fields.length === 1 ? '' : 's'}`}>
                <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
                  <table className="w-full table-fixed text-left text-xs">
                    <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                      {fields.map((field, index) => (
                        <tr key={`${field.tag}-${index}`}>
                          <th scope="row" className="w-2/5 px-3 py-1.5 align-top font-medium text-[var(--text-muted)]">{field.tag}</th>
                          <td className="break-words px-3 py-1.5 font-mono text-[var(--text-primary)]">{field.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            );
          })}

          {!report.hasExif && (
            <Callout>
              No Exif payload was found. The file may have been stripped by a messaging app, a screenshot tool or a
              previous export — those containers often keep only the pixels.
            </Callout>
          )}
        </>
      )}

      <ErrorCallout message={error} />
    </div>
  );
};

/* ---------------------------- strip metadata ---------------------------- */

const StripTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [format, setFormat] = useState<RasterFormat>('jpeg');
  const [qualityPct, setQualityPct] = useState(90);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSource(null);
    setOutput(null);
    setError('');
    if (!files[0]) return;
    let cancelled = false;
    setBusy(true);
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
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => {
    setOutput(null);
    if (!source) return;
    let cancelled = false;
    void (async () => {
      try {
        const { canvas, ctx } = createCanvas(source.width, source.height, true);
        if (format === 'jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(source, 0, 0);
        const blob = await canvasToBlob(canvas, format, qualityPct / 100);
        if (!cancelled) setOutput(blob);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not encode the clean copy.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, format, qualityPct]);

  const download = () => {
    if (!output || !files[0]) return;
    downloadBlobImmediate(output, `${fileBaseName(files[0].name)}-clean.${format === 'jpeg' ? 'jpg' : 'png'}`, output.type || `image/${format}`);
  };

  return (
    <div className="space-y-4">
      <Panel title="Remove metadata" description="Re-encode the pixels through a canvas so every ancillary block is dropped from the output file.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image to strip" />
        {files[0] && (
          <div className="mt-4 space-y-4">
            <Segmented
              ariaLabel="Output format"
              value={format}
              onChange={setFormat}
              options={[
                { id: 'jpeg', label: 'JPEG' },
                { id: 'png', label: 'PNG' },
              ]}
            />
            {format === 'jpeg' && (
              <Slider label="JPEG quality" value={qualityPct} onChange={setQualityPct} min={30} max={95} unit="%" hint="Applies only to the JPEG output; PNG is encoded losslessly." />
            )}
            {busy && <p className="text-xs text-[var(--text-muted)]">Decoding the source…</p>}
            {source && (
              <StatGrid
                columns={3}
                items={[
                  { label: 'Before', value: formatBytes(files[0].size) },
                  { label: 'After', value: output ? formatBytes(output.size) : 'encoding…' },
                  { label: 'Change', value: output ? formatDelta(files[0].size, output.size) : '—', hint: `${source.width} × ${source.height} px` },
                ]}
              />
            )}
            <PrimaryButton onClick={download} disabled={!output}>
              Download stripped image
            </PrimaryButton>
          </div>
        )}
      </Panel>

      <Callout tone="warn">
        This is a pixel re-encode, not a metadata-only edit. The image is decoded, drawn onto a canvas and encoded again,
        which removes EXIF, GPS, ICC profiles, XMP and every other ancillary chunk. It is not lossless: JPEG output is
        re-compressed at the quality above (and transparency becomes white), and PNG output is a brand-new PNG. Any EXIF
        rotation the browser applied is baked into the pixels, so the result is upright.
      </Callout>

      <ErrorCallout message={error} />
    </div>
  );
};

/* ---------------------------- dimensions ---------------------------- */

interface DimRow {
  name: string;
  width: number;
  height: number;
  ratio: string;
  megapixels: number;
  bytes: number;
}

function simplifyRatio(width: number, height: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(width), Math.round(height)) || 1;
  return `${Math.round(width) / divisor}:${Math.round(height) / divisor}`;
}

const DimensionsTool: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<DimRow[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRows([]);
    setSkipped([]);
    if (files.length === 0) {
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    void (async () => {
      const next: DimRow[] = [];
      const failed: string[] = [];
      for (const file of files) {
        try {
          const decoded = await decodeImage(file);
          try {
            next.push({
              name: file.name,
              width: decoded.width,
              height: decoded.height,
              ratio: simplifyRatio(decoded.width, decoded.height),
              megapixels: (decoded.width * decoded.height) / 1_000_000,
              bytes: file.size,
            });
          } finally {
            decoded.close();
          }
        } catch {
          failed.push(file.name);
        }
      }
      if (cancelled) return;
      setRows(next);
      setSkipped(failed);
      setBusy(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  const totals = rows.reduce(
    (sum, row) => ({ bytes: sum.bytes + row.bytes, megapixels: sum.megapixels + row.megapixels }),
    { bytes: 0, megapixels: 0 }
  );
  const csv = [
    'Filename,Width,Height,Aspect,Megapixels,Bytes',
    ...rows.map(
      (row) =>
        `"${row.name.replace(/"/g, '""')}",${row.width},${row.height},${row.ratio},${row.megapixels.toFixed(2)},${row.bytes}`
    ),
  ].join('\n');

  return (
    <div className="space-y-4">
      <Panel title="Image dimensions" description="Batch-drop images to measure pixel size, simplified aspect ratio, megapixels and file size.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" multiple label="Drop one or more images" />
        {busy && <p className="mt-3 text-xs text-[var(--text-muted)]">Measuring {files.length} {files.length === 1 ? 'image' : 'images'}…</p>}
      </Panel>

      {rows.length > 0 && (
        <Panel
          title="Measurements"
          description={`${rows.length} decoded · ${formatBytes(totals.bytes)} total · ${totals.megapixels.toFixed(2)} MP total`}
          actions={<CopyButton text={csv} label="Copy as CSV" />}
        >
          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-muted)] text-[var(--text-secondary)]">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">File</th>
                  <th scope="col" className="px-3 py-2 font-medium">Pixels</th>
                  <th scope="col" className="px-3 py-2 font-medium">Aspect</th>
                  <th scope="col" className="px-3 py-2 font-medium">Megapixels</th>
                  <th scope="col" className="px-3 py-2 font-medium">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                {rows.map((row, index) => (
                  <tr key={`${row.name}-${index}`}>
                    <td className="max-w-[260px] truncate px-3 py-1.5 text-[var(--text-primary)]" title={row.name}>{row.name}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[var(--text-primary)] tabular-nums">{row.width} × {row.height}</td>
                    <td className="px-3 py-1.5 font-mono text-[var(--text-secondary)]">{row.ratio}</td>
                    <td className="px-3 py-1.5 font-mono text-[var(--text-secondary)] tabular-nums">{row.megapixels.toFixed(2)}</td>
                    <td className="px-3 py-1.5 font-mono text-[var(--text-secondary)] tabular-nums">{formatBytes(row.bytes)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]">
                <tr>
                  <td className="px-3 py-2">{rows.length} images</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{totals.megapixels.toFixed(2)}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{formatBytes(totals.bytes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}

      {skipped.length > 0 && (
        <Callout tone="warn">
          {skipped.length} file{skipped.length === 1 ? '' : 's'} could not be decoded and {skipped.length === 1 ? 'was' : 'were'} left out: {skipped.join(', ')}.
        </Callout>
      )}

      {rows.length === 0 && !busy && (
        <Callout>
          The simplified ratio divides both sides by their greatest common divisor, so 1920 × 1080 becomes 16:9 and
          3000 × 2000 becomes 3:2.
        </Callout>
      )}
    </div>
  );
};

export const ImageInfoTools: React.FC<{ mode: InfoMode }> = ({ mode }) => {
  if (mode === 'image-metadata') return <MetadataTool />;
  if (mode === 'remove-metadata') return <StripTool />;
  return <DimensionsTool />;
};
