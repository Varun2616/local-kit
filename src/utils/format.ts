export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value.toFixed(i === 0 ? 0 : decimals)} ${sizes[i]}`;
}

export function formatDelta(before: number, after: number): string {
  if (before <= 0) return '';
  const diff = after - before;
  const pct = Math.round((diff / before) * 100);
  if (pct === 0) return '0%';
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function slugToTitle(slug: string): string {
  const acronyms = new Map<string, string>([
    ['pdf', 'PDF'],
    ['zip', 'ZIP'],
    ['jpg', 'JPG'],
    ['png', 'PNG'],
    ['webp', 'WebP'],
    ['svg', 'SVG'],
    ['ico', 'ICO'],
    ['avif', 'AVIF'],
    ['bmp', 'BMP'],
    ['gif', 'GIF'],
    ['mp4', 'MP4'],
    ['mp3', 'MP3'],
    ['wav', 'WAV'],
    ['m4a', 'M4A'],
    ['ogg', 'OGG'],
    ['flac', 'FLAC'],
    ['aac', 'AAC'],
    ['wma', 'WMA'],
    ['amr', 'AMR'],
    ['mov', 'MOV'],
    ['mkv', 'MKV'],
    ['avi', 'AVI'],
    ['wmv', 'WMV'],
    ['flv', 'FLV'],
    ['3gp', '3GP'],
    ['mpg', 'MPG'],
    ['srt', 'SRT'],
    ['vtt', 'VTT'],
    ['ass', 'ASS'],
    ['webm', 'WebM'],
    ['html', 'HTML'],
    ['css', 'CSS'],
    ['csv', 'CSV'],
    ['tsv', 'TSV'],
    ['json', 'JSON'],
    ['yaml', 'YAML'],
    ['xml', 'XML'],
    ['sql', 'SQL'],
    ['docx', 'DOCX'],
    ['pptx', 'PPTX'],
    ['mime', 'MIME'],
    ['hex', 'Hex'],
    ['jwt', 'JWT'],
    ['rsa', 'RSA'],
    ['ssh', 'SSH'],
    ['totp', 'TOTP'],
    ['uuid', 'UUID'],
    ['url', 'URL'],
    ['utm', 'UTM'],
    ['ip', 'IP'],
    ['ipv6', 'IPv6'],
    ['cidr', 'CIDR'],
    ['dpi', 'DPI'],
    ['px', 'PX'],
    ['rem', 'REM'],
    ['qr', 'QR'],
    ['upc', 'UPC'],
    ['ean', 'EAN'],
    ['vat', 'VAT'],
    ['roi', 'ROI'],
    ['roas', 'ROAS'],
    ['cagr', 'CAGR'],
    ['cpc', 'CPC'],
    ['cpm', 'CPM'],
    ['ctr', 'CTR'],
    ['bmi', 'BMI'],
    ['emi', 'EMI'],
    ['sip', 'SIP'],
    ['gcd', 'GCD'],
    ['lcm', 'LCM'],
    ['iso', 'ISO'],
    ['og', 'OG'],
    ['exif', 'EXIF'],
    ['dtmf', 'DTMF'],
    ['ascii', 'ASCII'],
    ['rot13', 'ROT13'],
    ['n-up', 'N-Up'],
    ['to', 'to'],
    ['in', 'in'],
    ['and', 'and'],
    ['of', 'of'],
  ]);

  if (slug === 'pdf-n-up') return 'PDF N-Up';

  return slug
    .split('-')
    .map((part, idx) => {
      const lower = part.toLowerCase();
      if (acronyms.has(lower)) {
        const mapped = acronyms.get(lower)!;
        return idx === 0 ? mapped.charAt(0).toUpperCase() + mapped.slice(1) : mapped;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'output';
}
