import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import {
  ALL_TOOLS,
  IMPLEMENTED_SLUGS,
  TOOL_BY_SLUG,
} from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';
import {
  computeAllHashes,
  decryptFileAesGcm,
  detectFileSignature,
  encryptFileAesGcm,
} from '../filesEngine';
import {
  bookletPdf,
  getPdfLib,
  inspectPdfDeep,
  mergePdfs,
  nUpPdf,
  removePdfMetadata,
  splitPdf,
  stampTextPages,
  toWinAnsiSafe,
} from '../pdfCore';
import { docxToPdf, textToPdf } from '../pdfConvert';
import { protectPdfWithPassword } from '../pdfSecurity';

describe('Stage 1 Catalog & Tool Route Completeness', () => {
  it('registers all 546 unique tools across 12 categories', () => {
    expect(ALL_TOOLS.length).toBe(546);
  });

  it('implements all 61 pdf tools and 17 files tools with zero missing routes', () => {
    const pdfSlugs = rawCatalog.pdf;
    const filesSlugs = rawCatalog.files;
    expect(pdfSlugs.length).toBe(61);
    expect(filesSlugs.length).toBe(17);

    for (const slug of [...pdfSlugs, ...filesSlugs]) {
      expect(IMPLEMENTED_SLUGS.has(slug)).toBe(true);
      expect(TOOL_BY_SLUG[slug]?.implemented).toBe(true);
      expect(renderImplementedTool(slug)).not.toBeNull();
    }
  });
});

describe('Stage 1 PDF Engine Operations', () => {
  it('creates, merges, splits, imposes, stamps, strips metadata, and encrypts real PDFs', async () => {
    const pdfA = await textToPdf('Hello LocalKit Page 1\n\nSecond paragraph.');
    const { PDFDocument } = await getPdfLib();
    const docB = await PDFDocument.create();
    docB.addPage([595, 842]);
    docB.addPage([595, 842]);
    docB.setAuthor('Test Author');
    const pdfB = await docB.save();

    const merged = await mergePdfs([{ bytes: pdfA }, { bytes: pdfB }]);
    const report = await inspectPdfDeep(merged);
    expect(report.pageCount).toBe(3);

    const parts = await splitPdf(merged, 'every-page', { baseName: 'test.pdf' });
    expect(parts.length).toBe(3);

    const nup = await nUpPdf(merged, 4, { drawBorder: true });
    expect((await inspectPdfDeep(nup)).pageCount).toBe(1);

    const booklet = await bookletPdf(merged);
    expect((await inspectPdfDeep(booklet)).pageCount).toBe(2);

    const stamped = await stampTextPages(merged, {
      getText: (p, t) => `Page ${p} of ${t}`,
      position: 'bottom-center',
    });
    expect((await inspectPdfDeep(stamped)).pageCount).toBe(3);

    const cleaned = await removePdfMetadata(pdfB);
    const cleanedReport = await inspectPdfDeep(cleaned);
    expect(cleanedReport.metadata.author || '').toBe('');

    const encrypted = await protectPdfWithPassword(pdfA, 'secret123', 'owner123');
    const encHeader = new TextDecoder().decode(encrypted.slice(0, 8));
    expect(encHeader.startsWith('%PDF-')).toBe(true);
    const encReport = await inspectPdfDeep(encrypted);
    expect(encReport.encrypted).toBe(true);
  });

  it('sanitizes tabs/CRLF/Unicode cleanly and converts docs without WinAnsi crashes', async () => {
    expect(toWinAnsiSafe('A\tB\r\nTotal:\u20B9500\u2014ok\u00AD')).toBe('A  B Total:Rs. 500--ok');
    const complexText = 'Line\twith\ttabs\r\nand ₹1,200 — plus longtoken:' + 'X'.repeat(160);
    const pdf = await textToPdf(complexText);
    expect(new TextDecoder().decode(pdf.slice(0, 8)).startsWith('%PDF-')).toBe(true);

    const rtfBytes = new TextEncoder().encode('{\\rtf1\\ansi Hello\\tab World\\par Second line}');
    const rtfRes = await docxToPdf(rtfBytes, 'notes.rtf');
    expect(new TextDecoder().decode(rtfRes.pdf.slice(0, 8)).startsWith('%PDF-')).toBe(true);

    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await expect(docxToPdf(ole2, 'legacy.doc')).rejects.toThrow(/Legacy binary Word/i);
  });
});

describe('Stage 1 Files Engine Operations', () => {
  it('computes hashes, detects magic signatures, and round-trips AES-256-GCM encryption', async () => {
    const sample = new TextEncoder().encode('%PDF-1.7\nLocalKit Test Payload');
    const hashes = await computeAllHashes(sample);
    expect(hashes.md5).toHaveLength(32);
    expect(hashes.sha256).toHaveLength(64);
    expect(hashes.crc32).toHaveLength(8);

    const pdfSig = detectFileSignature(sample, 'sample.pdf');
    expect(pdfSig.mimeType).toBe('application/pdf');
    expect(pdfSig.confidence).toBe('Magic bytes');

    const encrypted = await encryptFileAesGcm(sample, 'passphrase-42');
    const encSig = detectFileSignature(encrypted, 'sample.pdf.lkenc');
    expect(encSig.extension).toBe('lkenc');

    const decrypted = await decryptFileAesGcm(encrypted, 'passphrase-42');
    expect(decrypted).toEqual(sample);
  });
});
