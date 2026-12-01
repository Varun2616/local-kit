import React, { lazy } from 'react';

const PdfViewerSuite = lazy(() =>
  import('../tools/pdf/PdfViewerSuite').then((m) => ({ default: m.PdfViewerSuite }))
);
const PdfCompareTool = lazy(() =>
  import('../tools/pdf/PdfCompareTool').then((m) => ({ default: m.PdfCompareTool }))
);
const PdfMergeInterleaveTool = lazy(() =>
  import('../tools/pdf/PdfMergeInterleaveTool').then((m) => ({
    default: m.PdfMergeInterleaveTool,
  }))
);
const PdfSplitExtractTool = lazy(() =>
  import('../tools/pdf/PdfSplitExtractTool').then((m) => ({ default: m.PdfSplitExtractTool }))
);
const PdfPageOrganizerTool = lazy(() =>
  import('../tools/pdf/PdfPageOrganizerTool').then((m) => ({ default: m.PdfPageOrganizerTool }))
);
const PdfLayoutGeometryTool = lazy(() =>
  import('../tools/pdf/PdfLayoutGeometryTool').then((m) => ({
    default: m.PdfLayoutGeometryTool,
  }))
);
const PdfOptimizeFlattenColorTool = lazy(() =>
  import('../tools/pdf/PdfOptimizeFlattenColorTool').then((m) => ({
    default: m.PdfOptimizeFlattenColorTool,
  }))
);
const PdfStampTools = lazy(() =>
  import('../tools/pdf/PdfStampTools').then((m) => ({ default: m.PdfStampTools }))
);
const PdfCanvasAnnotateTool = lazy(() =>
  import('../tools/pdf/PdfCanvasAnnotateTool').then((m) => ({
    default: m.PdfCanvasAnnotateTool,
  }))
);
const PdfSecurityTools = lazy(() =>
  import('../tools/pdf/PdfSecurityTools').then((m) => ({ default: m.PdfSecurityTools }))
);
const PdfInspectorSuite = lazy(() =>
  import('../tools/pdf/PdfInspectorSuite').then((m) => ({ default: m.PdfInspectorSuite }))
);
const PdfConversionSuite = lazy(() =>
  import('../tools/pdf/PdfConversionSuite').then((m) => ({ default: m.PdfConversionSuite }))
);

const ZipTools = lazy(() =>
  import('../tools/files/ZipTools').then((m) => ({ default: m.ZipTools }))
);
const FileSecurityHashTools = lazy(() =>
  import('../tools/files/FileSecurityHashTools').then((m) => ({
    default: m.FileSecurityHashTools,
  }))
);
const FileInspectorSuite = lazy(() =>
  import('../tools/files/FileInspectorSuite').then((m) => ({ default: m.FileInspectorSuite }))
);
const FileCompareHexRenameTools = lazy(() =>
  import('../tools/files/FileCompareHexRenameTools').then((m) => ({
    default: m.FileCompareHexRenameTools,
  }))
);
const BatchImageContactSheetTools = lazy(() =>
  import('../tools/files/BatchImageContactSheetTools').then((m) => ({
    default: m.BatchImageContactSheetTools,
  }))
);

export function renderImplementedTool(slug: string): React.ReactNode | null {
  switch (slug) {
    // PDF Viewer / Presenter / Screenshot (3)
    case 'pdf-viewer':
      return <PdfViewerSuite mode="viewer" />;
    case 'pdf-presentation':
      return <PdfViewerSuite mode="presentation" />;
    case 'pdf-screenshot':
      return <PdfViewerSuite mode="screenshot" />;

    // PDF Compare (1)
    case 'pdf-compare':
      return <PdfCompareTool />;

    // PDF Merge & Interleave (2)
    case 'pdf-merge':
      return <PdfMergeInterleaveTool mode="merge" />;
    case 'pdf-interleave':
      return <PdfMergeInterleaveTool mode="interleave" />;

    // PDF Split & Extract (3)
    case 'pdf-split':
      return <PdfSplitExtractTool mode="split" />;
    case 'pdf-extract':
      return <PdfSplitExtractTool mode="extract" />;
    case 'pdf-extract-odd-even':
      return <PdfSplitExtractTool mode="odd-even" />;

    // PDF Page Organizer & Studio (8)
    case 'pdf-organizer':
      return <PdfPageOrganizerTool mode="organizer" />;
    case 'pdf-studio':
      return <PdfPageOrganizerTool mode="studio" />;
    case 'pdf-delete-pages':
      return <PdfPageOrganizerTool mode="delete-pages" />;
    case 'pdf-reorder':
      return <PdfPageOrganizerTool mode="reorder" />;
    case 'pdf-rotate':
      return <PdfPageOrganizerTool mode="rotate" />;
    case 'pdf-duplicate':
      return <PdfPageOrganizerTool mode="duplicate" />;
    case 'pdf-reverse':
      return <PdfPageOrganizerTool mode="reverse" />;
    case 'pdf-delete-blank':
      return <PdfPageOrganizerTool mode="delete-blank" />;

    // PDF Layout & Geometry (5)
    case 'pdf-resize':
      return <PdfLayoutGeometryTool mode="resize" />;
    case 'pdf-crop':
      return <PdfLayoutGeometryTool mode="crop" />;
    case 'pdf-margins':
      return <PdfLayoutGeometryTool mode="margins" />;
    case 'pdf-n-up':
      return <PdfLayoutGeometryTool mode="n-up" />;
    case 'pdf-booklet':
      return <PdfLayoutGeometryTool mode="booklet" />;

    // PDF Optimize / Flatten / Color / Version (4)
    case 'pdf-compress':
      return <PdfOptimizeFlattenColorTool mode="compress" />;
    case 'pdf-flatten':
      return <PdfOptimizeFlattenColorTool mode="flatten" />;
    case 'pdf-color-space':
      return <PdfOptimizeFlattenColorTool mode="color-space" />;
    case 'pdf-version':
      return <PdfOptimizeFlattenColorTool mode="version" />;

    // PDF Stamps & Watermarks (5)
    case 'pdf-page-numbers':
      return <PdfStampTools mode="page-numbers" />;
    case 'pdf-bates':
      return <PdfStampTools mode="bates" />;
    case 'pdf-header-footer':
      return <PdfStampTools mode="header-footer" />;
    case 'pdf-watermark':
      return <PdfStampTools mode="watermark" />;
    case 'pdf-add-date':
      return <PdfStampTools mode="add-date" />;

    // PDF Interactive Canvas Annotate / Editor / Sign / Redact (4)
    case 'pdf-annotate':
      return <PdfCanvasAnnotateTool mode="annotate" />;
    case 'pdf-editor':
      return <PdfCanvasAnnotateTool mode="editor" />;
    case 'pdf-sign':
      return <PdfCanvasAnnotateTool mode="sign" />;
    case 'pdf-redact':
      return <PdfCanvasAnnotateTool mode="redact" />;

    // PDF Security & Metadata (5)
    case 'pdf-protect':
      return <PdfSecurityTools mode="protect" />;
    case 'pdf-restrict':
      return <PdfSecurityTools mode="restrict" />;
    case 'pdf-unlock':
      return <PdfSecurityTools mode="unlock" />;
    case 'pdf-change-password':
      return <PdfSecurityTools mode="change-password" />;
    case 'pdf-remove-metadata':
      return <PdfSecurityTools mode="remove-metadata" />;

    // PDF Inspectors & Extractors (8)
    case 'pdf-inspector':
      return <PdfInspectorSuite mode="inspector" />;
    case 'pdf-page-counter':
      return <PdfInspectorSuite mode="page-counter" />;
    case 'pdf-page-dimensions':
      return <PdfInspectorSuite mode="page-dimensions" />;
    case 'pdf-fonts':
      return <PdfInspectorSuite mode="fonts" />;
    case 'pdf-size-analyzer':
      return <PdfInspectorSuite mode="size-analyzer" />;
    case 'pdf-structure':
      return <PdfInspectorSuite mode="structure" />;
    case 'pdf-attachments':
      return <PdfInspectorSuite mode="attachments" />;
    case 'pdf-images':
      return <PdfInspectorSuite mode="images" />;

    // PDF Conversions (13)
    case 'images-to-pdf':
      return <PdfConversionSuite mode="images-to-pdf" />;
    case 'pdf-to-images':
      return <PdfConversionSuite mode="pdf-to-images" />;
    case 'pdf-to-png':
      return <PdfConversionSuite mode="pdf-to-png" />;
    case 'pdf-to-jpg':
      return <PdfConversionSuite mode="pdf-to-jpg" />;
    case 'pdf-to-webp':
      return <PdfConversionSuite mode="pdf-to-webp" />;
    case 'pdf-to-text':
      return <PdfConversionSuite mode="pdf-to-text" />;
    case 'pdf-word-counter':
      return <PdfConversionSuite mode="pdf-word-counter" />;
    case 'pdf-to-html':
      return <PdfConversionSuite mode="pdf-to-html" />;
    case 'text-to-pdf':
      return <PdfConversionSuite mode="text-to-pdf" />;
    case 'markdown-to-pdf':
      return <PdfConversionSuite mode="markdown-to-pdf" />;
    case 'html-to-pdf':
      return <PdfConversionSuite mode="html-to-pdf" />;
    case 'docx-to-pdf':
      return <PdfConversionSuite mode="docx-to-pdf" />;
    case 'pptx-to-pdf':
      return <PdfConversionSuite mode="pptx-to-pdf" />;

    // Files & Archives (17)
    case 'zip-browser':
      return <ZipTools mode="browser" />;
    case 'zip-create':
      return <ZipTools mode="create" />;
    case 'zip-tool':
      return <ZipTools mode="tool" />;
    case 'file-hash':
      return <FileSecurityHashTools mode="hash" />;
    case 'encrypt-file':
      return <FileSecurityHashTools mode="encrypt" />;
    case 'decrypt-file':
      return <FileSecurityHashTools mode="decrypt" />;
    case 'file-inspector':
      return <FileInspectorSuite mode="file-inspector" />;
    case 'file-type-detector':
      return <FileInspectorSuite mode="file-type-detector" />;
    case 'file-size-analyzer':
      return <FileInspectorSuite mode="file-size-analyzer" />;
    case 'folder-inspector':
      return <FileInspectorSuite mode="folder-inspector" />;
    case 'duplicate-files':
      return <FileInspectorSuite mode="duplicate-files" />;
    case 'mime-lookup':
      return <FileInspectorSuite mode="mime-lookup" />;
    case 'file-compare':
      return <FileCompareHexRenameTools mode="file-compare" />;
    case 'hex-viewer':
      return <FileCompareHexRenameTools mode="hex-viewer" />;
    case 'batch-rename':
      return <FileCompareHexRenameTools mode="batch-rename" />;
    case 'batch-images':
      return <BatchImageContactSheetTools mode="batch-images" />;
    case 'contact-sheet':
      return <BatchImageContactSheetTools mode="contact-sheet" />;

    default:
      return null;
  }
}
