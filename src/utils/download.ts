export interface DownloadItem {
  name: string;
  blob: Blob;
  url: string;
  size: number;
  mimeType: string;
}

export function createDownloadItem(data: Uint8Array | Blob | string, name: string, mimeType: string): DownloadItem {
  let blob: Blob;
  if (data instanceof Blob) {
    blob = data;
  } else if (typeof data === 'string') {
    blob = new Blob([data], { type: mimeType });
  } else {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    blob = new Blob([copy], { type: mimeType });
  }
  const url = URL.createObjectURL(blob);
  return {
    name,
    blob,
    url,
    size: blob.size,
    mimeType: blob.type || mimeType,
  };
}

export function triggerDownload(item: DownloadItem): void {
  const a = document.createElement('a');
  a.href = item.url;
  a.download = item.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadBlobImmediate(data: Uint8Array | Blob | string, name: string, mimeType: string): void {
  const item = createDownloadItem(data, name, mimeType);
  triggerDownload(item);
  setTimeout(() => URL.revokeObjectURL(item.url), 4000);
}

export function revokeDownloadItems(items: DownloadItem[]): void {
  for (const item of items) {
    URL.revokeObjectURL(item.url);
  }
}

export async function bundleAndDownloadZip(
  items: { name: string; data: Uint8Array | Blob | string }[],
  zipFilename: string
): Promise<Uint8Array> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const entry of items) {
    zip.file(entry.name, entry.data);
  }
  const out = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  downloadBlobImmediate(out, zipFilename, 'application/zip');
  return out;
}
