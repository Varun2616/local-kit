export async function generateQrDataUrl(
  text: string,
  opts: { size?: number; margin?: number; dark?: string; light?: string; ecLevel?: 'L' | 'M' | 'Q' | 'H' } = {}
): Promise<string> {
  if (!text.trim()) throw new Error('Enter content to encode in the QR code.');
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(text, {
    width: opts.size ?? 320,
    margin: opts.margin ?? 2,
    errorCorrectionLevel: opts.ecLevel ?? 'M',
    color: {
      dark: opts.dark ?? '#111318',
      light: opts.light ?? '#ffffff',
    },
  });
}

export async function generateQrSvg(
  text: string,
  opts: { margin?: number; dark?: string; light?: string; ecLevel?: 'L' | 'M' | 'Q' | 'H' } = {}
): Promise<string> {
  if (!text.trim()) throw new Error('Enter content to encode in the QR code.');
  const QRCode = await import('qrcode');
  return QRCode.toString(text, {
    type: 'svg',
    margin: opts.margin ?? 2,
    errorCorrectionLevel: opts.ecLevel ?? 'M',
    color: {
      dark: opts.dark ?? '#111318',
      light: opts.light ?? '#ffffff',
    },
  });
}

export function buildWifiQrPayload(opts: {
  ssid: string;
  password: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  if (!opts.ssid.trim()) throw new Error('Enter a Wi-Fi SSID.');
  return `WIFI:T:${opts.encryption};S:${esc(opts.ssid)};P:${opts.encryption === 'nopass' ? '' : esc(opts.password)};H:${opts.hidden ? 'true' : 'false'};;`;
}

export function buildVcardPayload(opts: {
  firstName: string;
  lastName: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  url?: string;
}): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${opts.lastName};${opts.firstName};;;`,
    `FN:${[opts.firstName, opts.lastName].filter(Boolean).join(' ')}`,
  ];
  if (opts.org) lines.push(`ORG:${opts.org}`);
  if (opts.title) lines.push(`TITLE:${opts.title}`);
  if (opts.phone) lines.push(`TEL;TYPE=CELL:${opts.phone}`);
  if (opts.email) lines.push(`EMAIL:${opts.email}`);
  if (opts.url) lines.push(`URL:${opts.url}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export async function scanQrFromImageData(imageData: ImageData): Promise<string | null> {
  const mod = await import('jsqr');
  const jsQR = mod.default ?? mod;
  const code = jsQR(imageData.data, imageData.width, imageData.height);
  return code ? code.data : null;
}

export async function renderBarcodeSvg(
  svgEl: SVGSVGElement,
  value: string,
  format: 'CODE128' | 'EAN13' | 'UPC' | 'CODE39' | 'ITF14'
): Promise<void> {
  if (!value.trim()) throw new Error('Enter a barcode value.');
  const mod = await import('jsbarcode');
  const JsBarcode = mod.default ?? mod;
  JsBarcode(svgEl, value.trim(), {
    format,
    lineColor: '#111318',
    background: '#ffffff',
    width: 2,
    height: 80,
    displayValue: true,
    margin: 12,
  });
}
