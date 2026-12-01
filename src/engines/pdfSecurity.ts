import {
  canvasToUint8Array,
  closePdfJsDocument,
  disposeCanvas,
  getPdfLib,
  openPdfJsDocument,
  renderPdfPageToCanvas,
} from './pdfCore';

export interface PdfPermissionFlags {
  allowPrinting: boolean;
  allowModifying: boolean;
  allowCopying: boolean;
  allowAnnotating: boolean;
  allowFillingForms: boolean;
  allowExtraction: boolean;
  allowAssembly: boolean;
  allowHighQualityPrint: boolean;
}

export async function protectPdfWithPassword(
  pdfBytes: Uint8Array,
  userPassword: string,
  ownerPassword?: string,
  permissions?: Partial<PdfPermissionFlags>
): Promise<Uint8Array> {
  const { encryptPDF } = await import('@pdfsmaller/pdf-encrypt-lite');
  const { PDFDocument } = await getPdfLib();

  // Normalize through pdf-lib first if already unencrypted to ensure clean cross-ref table
  const doc = await PDFDocument.load(pdfBytes);
  const cleanBytes = await doc.save({ useObjectStreams: false });

  return encryptPDF(cleanBytes, userPassword, {
    ownerPassword: ownerPassword || userPassword || 'localkit-owner',
    allowPrinting: permissions?.allowPrinting ?? true,
    allowModifying: permissions?.allowModifying ?? true,
    allowCopying: permissions?.allowCopying ?? true,
    allowAnnotating: permissions?.allowAnnotating ?? true,
    allowFillingForms: permissions?.allowFillingForms ?? true,
    allowExtraction: permissions?.allowExtraction ?? true,
    allowAssembly: permissions?.allowAssembly ?? true,
    allowHighQualityPrint: permissions?.allowHighQualityPrint ?? true,
  });
}

export async function unlockPdfWithPassword(
  pdfBytes: Uint8Array,
  password: string,
  dpi = 180
): Promise<{ bytes: Uint8Array; method: 'direct' | 'rasterized' }> {
  const { PDFDocument } = await getPdfLib();

  // Verify password via pdfjs-dist first
  const pdfJsDoc = await openPdfJsDocument(pdfBytes, password || undefined);
  try {
    // Check if document can be loaded directly by pdf-lib without encryption error
    const probe = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const hasEncrypt = Boolean(probe.context.trailerInfo.Encrypt);
    if (!hasEncrypt) {
      return { bytes: await probe.save({ useObjectStreams: true }), method: 'direct' };
    }

    // Encrypted PDF streams cannot be decrypted by pdf-lib directly; render unlocked pages cleanly
    const outDoc = await PDFDocument.create();
    const scale = dpi / 72;
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const pngBytes = await canvasToUint8Array(canvas, 'image/png');
      disposeCanvas(canvas);
      const img = await outDoc.embedPng(pngBytes);
      const origPage = await pdfJsDoc.getPage(p);
      const vp1 = origPage.getViewport({ scale: 1 });
      origPage.cleanup();
      const page = outDoc.addPage([vp1.width, vp1.height]);
      page.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
    return {
      bytes: await outDoc.save({ useObjectStreams: true }),
      method: 'rasterized',
    };
  } finally {
    await closePdfJsDocument(pdfJsDoc);
  }
}

export async function changePdfPassword(
  pdfBytes: Uint8Array,
  currentPassword: string,
  newUserPassword: string,
  newOwnerPassword?: string
): Promise<Uint8Array> {
  const unlocked = await unlockPdfWithPassword(pdfBytes, currentPassword);
  return protectPdfWithPassword(
    unlocked.bytes,
    newUserPassword,
    newOwnerPassword || newUserPassword
  );
}
