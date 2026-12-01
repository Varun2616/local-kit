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

const ImageConvertTools = lazy(() =>
  import('../tools/images/ImageConvertTools').then((m) => ({ default: m.ImageConvertTools }))
);
const ImageTransformTools = lazy(() =>
  import('../tools/images/ImageTransformTools').then((m) => ({ default: m.ImageTransformTools }))
);
const ImageFilterTools = lazy(() =>
  import('../tools/images/ImageFilterTools').then((m) => ({ default: m.ImageFilterTools }))
);
const ImageOverlayTools = lazy(() =>
  import('../tools/images/ImageOverlayTools').then((m) => ({ default: m.ImageOverlayTools }))
);
const ImageCutoutTools = lazy(() =>
  import('../tools/images/ImageCutoutTools').then((m) => ({ default: m.ImageCutoutTools }))
);
const ImageComposeTools = lazy(() =>
  import('../tools/images/ImageComposeTools').then((m) => ({ default: m.ImageComposeTools }))
);
const ImageMockupTools = lazy(() =>
  import('../tools/images/ImageMockupTools').then((m) => ({ default: m.ImageMockupTools }))
);
const ImageEncodeTools = lazy(() =>
  import('../tools/images/ImageEncodeTools').then((m) => ({ default: m.ImageEncodeTools }))
);
const AnimatedImageTools = lazy(() =>
  import('../tools/images/AnimatedImageTools').then((m) => ({ default: m.AnimatedImageTools }))
);
const ImageCaptureTools = lazy(() =>
  import('../tools/images/ImageCaptureTools').then((m) => ({ default: m.ImageCaptureTools }))
);
const ImageInfoTools = lazy(() =>
  import('../tools/images/ImageInfoTools').then((m) => ({ default: m.ImageInfoTools }))
);
const ImagePaletteTools = lazy(() =>
  import('../tools/images/ImagePaletteTools').then((m) => ({ default: m.ImagePaletteTools }))
);
const DesignColorTools = lazy(() =>
  import('../tools/design/DesignColorTools').then((m) => ({ default: m.DesignColorTools }))
);
const DesignGradientTools = lazy(() =>
  import('../tools/design/DesignGradientTools').then((m) => ({ default: m.DesignGradientTools }))
);
const DesignSurfaceTools = lazy(() =>
  import('../tools/design/DesignSurfaceTools').then((m) => ({ default: m.DesignSurfaceTools }))
);
const DesignTypeTools = lazy(() =>
  import('../tools/design/DesignTypeTools').then((m) => ({ default: m.DesignTypeTools }))
);
const DesignLayoutTools = lazy(() =>
  import('../tools/design/DesignLayoutTools').then((m) => ({ default: m.DesignLayoutTools }))
);
const DesignSvgTools = lazy(() =>
  import('../tools/design/DesignSvgTools').then((m) => ({ default: m.DesignSvgTools }))
);
const DesignCssTool = lazy(() =>
  import('../tools/design/DesignCssTools').then((m) => ({ default: m.DesignCssTool }))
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

    // ---- Stage 2 · Images ----
    // ImageConvertTools
    case 'image-convert':
      return <ImageConvertTools mode="image-convert" />;
    case 'image-optimizer':
      return <ImageConvertTools mode="image-optimizer" />;
    case 'image-compress':
      return <ImageConvertTools mode="image-compress" />;
    case 'batch-compress':
      return <ImageConvertTools mode="batch-compress" />;
    case 'batch-convert':
      return <ImageConvertTools mode="batch-convert" />;
    case 'jpg-to-png':
      return <ImageConvertTools mode="jpg-to-png" />;
    case 'png-to-jpg':
      return <ImageConvertTools mode="png-to-jpg" />;
    case 'png-to-webp':
      return <ImageConvertTools mode="png-to-webp" />;
    case 'webp-to-png':
      return <ImageConvertTools mode="webp-to-png" />;
    case 'webp-to-jpg':
      return <ImageConvertTools mode="webp-to-jpg" />;
    case 'jpg-to-webp':
      return <ImageConvertTools mode="jpg-to-webp" />;
    case 'avif-to-png':
      return <ImageConvertTools mode="avif-to-png" />;
    case 'avif-to-jpg':
      return <ImageConvertTools mode="avif-to-jpg" />;
    case 'bmp-to-png':
      return <ImageConvertTools mode="bmp-to-png" />;

    // ImageTransformTools
    case 'image-resize':
      return <ImageTransformTools mode="image-resize" />;
    case 'batch-resize':
      return <ImageTransformTools mode="batch-resize" />;
    case 'image-crop':
      return <ImageTransformTools mode="image-crop" />;
    case 'batch-crop':
      return <ImageTransformTools mode="batch-crop" />;
    case 'image-rotate':
      return <ImageTransformTools mode="image-rotate" />;
    case 'batch-rotate':
      return <ImageTransformTools mode="batch-rotate" />;
    case 'image-flip':
      return <ImageTransformTools mode="image-flip" />;
    case 'image-transform':
      return <ImageTransformTools mode="image-transform" />;
    case 'circle-crop':
      return <ImageTransformTools mode="circle-crop" />;
    case 'rounded-corners':
      return <ImageTransformTools mode="rounded-corners" />;
    case 'image-border':
      return <ImageTransformTools mode="image-border" />;
    case 'image-split':
      return <ImageTransformTools mode="image-split" />;

    // ImageFilterTools
    case 'image-filters':
      return <ImageFilterTools mode="image-filters" />;
    case 'image-effects':
      return <ImageFilterTools mode="image-effects" />;
    case 'grayscale-image':
      return <ImageFilterTools mode="grayscale-image" />;
    case 'sepia-filter':
      return <ImageFilterTools mode="sepia-filter" />;
    case 'invert-image':
      return <ImageFilterTools mode="invert-image" />;
    case 'blur-image':
      return <ImageFilterTools mode="blur-image" />;
    case 'sharpen-image':
      return <ImageFilterTools mode="sharpen-image" />;
    case 'emboss-image':
      return <ImageFilterTools mode="emboss-image" />;
    case 'edge-detection':
      return <ImageFilterTools mode="edge-detection" />;
    case 'threshold-image':
      return <ImageFilterTools mode="threshold-image" />;
    case 'posterize-image':
      return <ImageFilterTools mode="posterize-image" />;
    case 'solarize-image':
      return <ImageFilterTools mode="solarize-image" />;
    case 'halftone-generator':
      return <ImageFilterTools mode="halftone-generator" />;
    case 'hue-shift':
      return <ImageFilterTools mode="hue-shift" />;
    case 'gamma-correction':
      return <ImageFilterTools mode="gamma-correction" />;
    case 'vignette-effect':
      return <ImageFilterTools mode="vignette-effect" />;
    case 'film-grain':
      return <ImageFilterTools mode="film-grain" />;
    case 'image-pixelate':
      return <ImageFilterTools mode="image-pixelate" />;
    case 'duotone-generator':
      return <ImageFilterTools mode="duotone-generator" />;
    case 'colorize-image':
      return <ImageFilterTools mode="colorize-image" />;
    case 'photo-to-sketch':
      return <ImageFilterTools mode="photo-to-sketch" />;

    // ImageOverlayTools
    case 'add-text-to-image':
      return <ImageOverlayTools mode="add-text-to-image" />;
    case 'add-caption':
      return <ImageOverlayTools mode="add-caption" />;
    case 'image-watermark':
      return <ImageOverlayTools mode="image-watermark" />;
    case 'meme-generator':
      return <ImageOverlayTools mode="meme-generator" />;

    // ImageCutoutTools
    case 'green-screen-remover':
      return <ImageCutoutTools mode="green-screen-remover" />;
    case 'remove-white-background':
      return <ImageCutoutTools mode="remove-white-background" />;
    case 'remove-background':
      return <ImageCutoutTools mode="remove-background" />;
    case 'signature-extractor':
      return <ImageCutoutTools mode="signature-extractor" />;
    case 'image-redact':
      return <ImageCutoutTools mode="image-redact" />;

    // ImageComposeTools
    case 'image-combine':
      return <ImageComposeTools mode="image-combine" />;
    case 'image-compare':
      return <ImageComposeTools mode="image-compare" />;
    case 'screenshot-stitch-horizontal':
      return <ImageComposeTools mode="screenshot-stitch-horizontal" />;
    case 'screenshot-stitch-vertical':
      return <ImageComposeTools mode="screenshot-stitch-vertical" />;

    // ImageMockupTools
    case 'browser-mockup':
      return <ImageMockupTools mode="browser-mockup" />;
    case 'laptop-mockup':
      return <ImageMockupTools mode="laptop-mockup" />;
    case 'phone-mockup':
      return <ImageMockupTools mode="phone-mockup" />;
    case 'macos-window-frame':
      return <ImageMockupTools mode="macos-window-frame" />;
    case 'windows-window-frame':
      return <ImageMockupTools mode="windows-window-frame" />;

    // ImageEncodeTools
    case 'image-to-base64':
      return <ImageEncodeTools mode="image-to-base64" />;
    case 'image-to-ico':
      return <ImageEncodeTools mode="image-to-ico" />;
    case 'image-to-ascii':
      return <ImageEncodeTools mode="image-to-ascii" />;
    case 'pixel-art-maker':
      return <ImageEncodeTools mode="pixel-art-maker" />;
    case 'app-icon-generator':
      return <ImageEncodeTools mode="app-icon-generator" />;

    // AnimatedImageTools
    case 'gif-maker':
      return <AnimatedImageTools mode="gif-maker" />;
    case 'gif-frames':
      return <AnimatedImageTools mode="gif-frames" />;
    case 'gif-to-png':
      return <AnimatedImageTools mode="gif-to-png" />;

    // ImageCaptureTools
    case 'webcam-photo':
      return <ImageCaptureTools mode="webcam-photo" />;
    case 'screenshot-studio':
      return <ImageCaptureTools mode="screenshot-studio" />;
    case 'photo-editor':
      return <ImageCaptureTools mode="photo-editor" />;
    case 'image-viewer':
      return <ImageCaptureTools mode="image-viewer" />;

    // ImageInfoTools
    case 'image-metadata':
      return <ImageInfoTools mode="image-metadata" />;
    case 'remove-metadata':
      return <ImageInfoTools mode="remove-metadata" />;
    case 'image-dimensions':
      return <ImageInfoTools mode="image-dimensions" />;

    // ImagePaletteTools
    case 'image-color-blindness':
      return <ImagePaletteTools mode="image-color-blindness" />;

    // DesignColorTools
    case 'color-tools':
      return <DesignColorTools mode="color-tools" />;
    case 'contrast-checker':
      return <DesignColorTools mode="contrast-checker" />;
    case 'palette-generator':
      return <DesignColorTools mode="palette-generator" />;
    case 'color-extractor':
      return <DesignColorTools mode="color-extractor" />;
    case 'image-palette':
      return <DesignColorTools mode="image-palette" />;
    case 'color-blindness-simulator':
      return <DesignColorTools mode="color-blindness-simulator" />;

    // DesignGradientTools
    case 'gradient-generator':
      return <DesignGradientTools mode="gradient-generator" />;
    case 'mesh-gradient-generator':
      return <DesignGradientTools mode="mesh-gradient-generator" />;
    case 'background-generator':
      return <DesignGradientTools mode="background-generator" />;
    case 'pattern-generator':
      return <DesignGradientTools mode="pattern-generator" />;
    case 'css-pattern-generator':
      return <DesignGradientTools mode="css-pattern-generator" />;
    case 'noise-texture-generator':
      return <DesignGradientTools mode="noise-texture-generator" />;
    case 'css-noise-generator':
      return <DesignGradientTools mode="css-noise-generator" />;
    case 'css-blob-generator':
      return <DesignGradientTools mode="css-blob-generator" />;

    // DesignSurfaceTools
    case 'css-shadow':
      return <DesignSurfaceTools mode="css-shadow" />;
    case 'text-shadow-generator':
      return <DesignSurfaceTools mode="text-shadow-generator" />;
    case 'border-radius':
      return <DesignSurfaceTools mode="border-radius" />;
    case 'glassmorphism-generator':
      return <DesignSurfaceTools mode="glassmorphism-generator" />;
    case 'neumorphism-generator':
      return <DesignSurfaceTools mode="neumorphism-generator" />;
    case 'neo-brutalism-generator':
      return <DesignSurfaceTools mode="neo-brutalism-generator" />;
    case 'css-button-generator':
      return <DesignSurfaceTools mode="css-button-generator" />;

    // DesignTypeTools
    case 'type-scale':
      return <DesignTypeTools mode="type-scale" />;
    case 'clamp-generator':
      return <DesignTypeTools mode="clamp-generator" />;
    case 'px-to-rem':
      return <DesignTypeTools mode="px-to-rem" />;
    case 'responsive-font-calculator':
      return <DesignTypeTools mode="responsive-font-calculator" />;
    case 'font-pairing':
      return <DesignTypeTools mode="font-pairing" />;
    case 'font-inspector':
      return <DesignTypeTools mode="font-inspector" />;
    case 'golden-ratio':
      return <DesignTypeTools mode="golden-ratio" />;
    case 'lorem-ipsum':
      return <DesignTypeTools mode="lorem-ipsum" />;

    // DesignLayoutTools
    case 'aspect-ratio':
      return <DesignLayoutTools mode="aspect-ratio" />;
    case 'grid-calculator':
      return <DesignLayoutTools mode="grid-calculator" />;
    case 'spacing-calculator':
      return <DesignLayoutTools mode="spacing-calculator" />;
    case 'viewport-calculator':
      return <DesignLayoutTools mode="viewport-calculator" />;
    case 'dpi-calculator':
      return <DesignLayoutTools mode="dpi-calculator" />;

    // DesignSvgTools
    case 'svg-inspector':
      return <DesignSvgTools mode="svg-inspector" />;
    case 'svg-optimizer':
      return <DesignSvgTools mode="svg-optimizer" />;
    case 'svg-tools':
      return <DesignSvgTools mode="svg-tools" />;
    case 'svg-to-png':
      return <DesignSvgTools mode="svg-to-png" />;
    case 'sprite-sheet-generator':
      return <DesignSvgTools mode="sprite-sheet-generator" />;
    case 'code-to-image':
      return <DesignSvgTools mode="code-to-image" />;
    case 'placeholder-image':
      return <DesignSvgTools mode="placeholder-image" />;
    case 'favicon-generator':
      return <DesignSvgTools mode="favicon-generator" />;
    case 'text-favicon':
      return <DesignSvgTools mode="text-favicon" />;

    // DesignCssTool
    case 'css-formatter':
      return <DesignCssTool mode="css-formatter" />;
    case 'css-playground':
      return <DesignCssTool mode="css-playground" />;

    default:
      return null;
  }
}
