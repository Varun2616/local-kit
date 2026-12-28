import React, { lazy } from 'react';
import { MEDIA_CONVERSIONS } from './mediaConversions';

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

const TextSuite = lazy(() =>
  import('../tools/text/TextSuite').then((m) => ({ default: m.TextSuite }))
);

const DataSuite = lazy(() =>
  import('../tools/data/DataSuite').then((m) => ({ default: m.DataSuite }))
);

const SecuritySuite = lazy(() =>
  import('../tools/security/SecuritySuite').then((m) => ({ default: m.SecuritySuite }))
);

const DevCodeSuite = lazy(() =>
  import('../tools/developer/DevCodeSuite').then((m) => ({ default: m.DevCodeSuite }))
);
const DevNetSuite = lazy(() =>
  import('../tools/developer/DevNetSuite').then((m) => ({ default: m.DevNetSuite }))
);

const UtilitiesConvertMathSuite = lazy(() =>
  import('../tools/utilities/UtilitiesConvertMathSuite').then((m) => ({
    default: m.UtilitiesConvertMathSuite,
  }))
);
const UtilitiesDateTimerRandomSuite = lazy(() =>
  import('../tools/utilities/UtilitiesDateTimerRandomSuite').then((m) => ({
    default: m.UtilitiesDateTimerRandomSuite,
  }))
);
const FinanceCalculatorsSuite = lazy(() =>
  import('../tools/utilities/FinanceCalculatorsSuite').then((m) => ({
    default: m.FinanceCalculatorsSuite,
  }))
);
const BusinessDocsSuite = lazy(() =>
  import('../tools/business/BusinessDocsSuite').then((m) => ({
    default: m.BusinessDocsSuite,
  }))
);
const SocialSuite = lazy(() =>
  import('../tools/social/SocialSuite').then((m) => ({ default: m.SocialSuite }))
);
const AudioProcessingSuite = lazy(() =>
  import('../tools/media/AudioProcessingSuite').then((m) => ({
    default: m.AudioProcessingSuite,
  }))
);
const AudioGeneratorsRecordersSuite = lazy(() =>
  import('../tools/media/AudioGeneratorsRecordersSuite').then((m) => ({
    default: m.AudioGeneratorsRecordersSuite,
  }))
);
const MediaVideoSuite = lazy(() =>
  import('../tools/media/MediaVideoSuite').then((m) => ({
    default: m.MediaVideoSuite,
  }))
);

const MediaConvertSuite = lazy(() =>
  import('../tools/media/MediaConvertSuite').then((m) => ({ default: m.MediaConvertSuite }))
);
const MediaCombineSuite = lazy(() =>
  import('../tools/media/MediaCombineSuite').then((m) => ({ default: m.MediaCombineSuite }))
);
const TranscribeSuite = lazy(() =>
  import('../tools/media/TranscribeSuite').then((m) => ({ default: m.TranscribeSuite }))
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
  const conversion = MEDIA_CONVERSIONS[slug];
  if (conversion) return <MediaConvertSuite key={slug} {...conversion} />;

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

    // ---- Stage 3 · Text ----
    case 'bold-text-generator':
      return <TextSuite mode="bold-text-generator" />;
    case 'bubble-text':
      return <TextSuite mode="bubble-text" />;
    case 'camel-case':
      return <TextSuite mode="camel-case" />;
    case 'case-converter':
      return <TextSuite mode="case-converter" />;
    case 'character-counter':
      return <TextSuite mode="character-counter" />;
    case 'constant-case':
      return <TextSuite mode="constant-case" />;
    case 'cursive-text-generator':
      return <TextSuite mode="cursive-text-generator" />;
    case 'dot-case':
      return <TextSuite mode="dot-case" />;
    case 'duplicate-word-finder':
      return <TextSuite mode="duplicate-word-finder" />;
    case 'extract-emails':
      return <TextSuite mode="extract-emails" />;
    case 'extract-hashtags':
      return <TextSuite mode="extract-hashtags" />;
    case 'extract-mentions':
      return <TextSuite mode="extract-mentions" />;
    case 'extract-numbers':
      return <TextSuite mode="extract-numbers" />;
    case 'extract-phone-numbers':
      return <TextSuite mode="extract-phone-numbers" />;
    case 'extract-urls':
      return <TextSuite mode="extract-urls" />;
    case 'fancy-text-generator':
      return <TextSuite mode="fancy-text-generator" />;
    case 'fancy-to-plain-text':
      return <TextSuite mode="fancy-to-plain-text" />;
    case 'find-replace':
      return <TextSuite mode="find-replace" />;
    case 'html-to-markdown':
      return <TextSuite mode="html-to-markdown" />;
    case 'italic-text-generator':
      return <TextSuite mode="italic-text-generator" />;
    case 'kebab-case':
      return <TextSuite mode="kebab-case" />;
    case 'line-counter':
      return <TextSuite mode="line-counter" />;
    case 'line-numbers':
      return <TextSuite mode="line-numbers" />;
    case 'lowercase':
      return <TextSuite mode="lowercase" />;
    case 'markdown-diff':
      return <TextSuite mode="markdown-diff" />;
    case 'markdown-editor':
      return <TextSuite mode="markdown-editor" />;
    case 'markdown-formatter':
      return <TextSuite mode="markdown-formatter" />;
    case 'markdown-link-extractor':
      return <TextSuite mode="markdown-link-extractor" />;
    case 'markdown-preview':
      return <TextSuite mode="markdown-preview" />;
    case 'markdown-to-html':
      return <TextSuite mode="markdown-to-html" />;
    case 'markdown-toc':
      return <TextSuite mode="markdown-toc" />;
    case 'paragraph-counter':
      return <TextSuite mode="paragraph-counter" />;
    case 'pascal-case':
      return <TextSuite mode="pascal-case" />;
    case 'path-case':
      return <TextSuite mode="path-case" />;
    case 'reading-time':
      return <TextSuite mode="reading-time" />;
    case 'remove-duplicate-lines':
      return <TextSuite mode="remove-duplicate-lines" />;
    case 'remove-empty-lines':
      return <TextSuite mode="remove-empty-lines" />;
    case 'remove-extra-spaces':
      return <TextSuite mode="remove-extra-spaces" />;
    case 'repeated-phrase-finder':
      return <TextSuite mode="repeated-phrase-finder" />;
    case 'reverse-lines':
      return <TextSuite mode="reverse-lines" />;
    case 'sentence-case':
      return <TextSuite mode="sentence-case" />;
    case 'sentence-counter':
      return <TextSuite mode="sentence-counter" />;
    case 'shuffle-lines':
      return <TextSuite mode="shuffle-lines" />;
    case 'slug-generator':
      return <TextSuite mode="slug-generator" />;
    case 'small-caps-text':
      return <TextSuite mode="small-caps-text" />;
    case 'smart-quotes':
      return <TextSuite mode="smart-quotes" />;
    case 'snake-case':
      return <TextSuite mode="snake-case" />;
    case 'sort-lines':
      return <TextSuite mode="sort-lines" />;
    case 'strikethrough-text':
      return <TextSuite mode="strikethrough-text" />;
    case 'strip-html-tags':
      return <TextSuite mode="strip-html-tags" />;
    case 'text-analyzer':
      return <TextSuite mode="text-analyzer" />;
    case 'text-cleaner':
      return <TextSuite mode="text-cleaner" />;
    case 'text-diff':
      return <TextSuite mode="text-diff" />;
    case 'text-redactor':
      return <TextSuite mode="text-redactor" />;
    case 'title-case':
      return <TextSuite mode="title-case" />;
    case 'trim-whitespace':
      return <TextSuite mode="trim-whitespace" />;
    case 'unicode-inspector':
      return <TextSuite mode="unicode-inspector" />;
    case 'uppercase':
      return <TextSuite mode="uppercase" />;
    case 'upside-down-text':
      return <TextSuite mode="upside-down-text" />;
    case 'whitespace-visualizer':
      return <TextSuite mode="whitespace-visualizer" />;
    case 'word-counter':
      return <TextSuite mode="word-counter" />;

    // ---- Stage 3 · Data ----
    case 'csv-analyzer':
      return <DataSuite mode="csv-analyzer" />;
    case 'csv-chart':
      return <DataSuite mode="csv-chart" />;
    case 'csv-cleaner':
      return <DataSuite mode="csv-cleaner" />;
    case 'csv-delimiter-converter':
      return <DataSuite mode="csv-delimiter-converter" />;
    case 'csv-duplicates':
      return <DataSuite mode="csv-duplicates" />;
    case 'csv-formatter':
      return <DataSuite mode="csv-formatter" />;
    case 'csv-merge-columns':
      return <DataSuite mode="csv-merge-columns" />;
    case 'csv-missing':
      return <DataSuite mode="csv-missing" />;
    case 'csv-sort-filter':
      return <DataSuite mode="csv-sort-filter" />;
    case 'csv-split-column':
      return <DataSuite mode="csv-split-column" />;
    case 'csv-studio':
      return <DataSuite mode="csv-studio" />;
    case 'csv-to-json':
      return <DataSuite mode="csv-to-json" />;
    case 'csv-to-sql':
      return <DataSuite mode="csv-to-sql" />;
    case 'csv-to-tsv':
      return <DataSuite mode="csv-to-tsv" />;
    case 'csv-validator':
      return <DataSuite mode="csv-validator" />;
    case 'json-diff':
      return <DataSuite mode="json-diff" />;
    case 'json-escape':
      return <DataSuite mode="json-escape" />;
    case 'json-flatten':
      return <DataSuite mode="json-flatten" />;
    case 'json-formatter':
      return <DataSuite mode="json-formatter" />;
    case 'json-minifier':
      return <DataSuite mode="json-minifier" />;
    case 'json-path':
      return <DataSuite mode="json-path" />;
    case 'json-schema':
      return <DataSuite mode="json-schema" />;
    case 'json-sort-keys':
      return <DataSuite mode="json-sort-keys" />;
    case 'json-studio':
      return <DataSuite mode="json-studio" />;
    case 'json-to-csv':
      return <DataSuite mode="json-to-csv" />;
    case 'json-to-sql':
      return <DataSuite mode="json-to-sql" />;
    case 'json-to-typescript':
      return <DataSuite mode="json-to-typescript" />;
    case 'json-unescape':
      return <DataSuite mode="json-unescape" />;
    case 'json-unflatten':
      return <DataSuite mode="json-unflatten" />;
    case 'json-validator':
      return <DataSuite mode="json-validator" />;
    case 'json-viewer':
      return <DataSuite mode="json-viewer" />;
    case 'mock-csv':
      return <DataSuite mode="mock-csv" />;
    case 'mock-data-generator':
      return <DataSuite mode="mock-data-generator" />;
    case 'percentile-calculator':
      return <DataSuite mode="percentile-calculator" />;
    case 'standard-deviation':
      return <DataSuite mode="standard-deviation" />;
    case 'statistics-calculator':
      return <DataSuite mode="statistics-calculator" />;
    case 'tsv-to-csv':
      return <DataSuite mode="tsv-to-csv" />;
    case 'yaml-json':
      return <DataSuite mode="yaml-json" />;

    // ---- Stage 3 · Security ----
    case 'exif-remover':
      return <ImageInfoTools mode="remove-metadata" />;
    case 'exif-viewer':
      return <ImageInfoTools mode="image-metadata" />;
    case 'encrypt-text':
      return <SecuritySuite mode="encrypt-text" />;
    case 'decrypt-text':
      return <SecuritySuite mode="decrypt-text" />;
    case 'hash-generator':
      return <SecuritySuite mode="hash-generator" />;
    case 'jwt-decoder':
      return <SecuritySuite mode="jwt-decoder" />;
    case 'jwt-generator':
      return <SecuritySuite mode="jwt-generator" />;
    case 'jwt-inspect':
      return <SecuritySuite mode="jwt-inspect" />;
    case 'rsa-key-generator':
      return <SecuritySuite mode="rsa-key-generator" />;
    case 'key-pair-generator':
      return <SecuritySuite mode="key-pair-generator" />;
    case 'ssh-key-generator':
      return <SecuritySuite mode="ssh-key-generator" />;
    case 'password-generator':
      return <SecuritySuite mode="password-generator" />;
    case 'passphrase-generator':
      return <SecuritySuite mode="passphrase-generator" />;
    case 'pin-generator':
      return <SecuritySuite mode="pin-generator" />;
    case 'secret-generator':
      return <SecuritySuite mode="secret-generator" />;
    case 'random-string':
      return <SecuritySuite mode="random-string" />;
    case 'random-hex':
      return <SecuritySuite mode="random-hex" />;
    case 'random-base64':
      return <SecuritySuite mode="random-base64" />;
    case 'uuid-generator':
      return <SecuritySuite mode="uuid-generator" />;
    case 'nanoid-generator':
      return <SecuritySuite mode="nanoid-generator" />;
    case 'totp-generator':
      return <SecuritySuite mode="totp-generator" />;
    case 'base64':
      return <SecuritySuite mode="base64" />;

    // ---- Stage 3 · Developer (70 new routes; 64 shared with Stage 1–3) ----
    case 'ascii-converter':
      return <DevCodeSuite mode="ascii-converter" />;
    case 'ascii-table':
      return <DevCodeSuite mode="ascii-table" />;
    case 'base32-encoder':
      return <DevCodeSuite mode="base32-encoder" />;
    case 'base64-decode':
      return <DevCodeSuite mode="base64-decode" />;
    case 'binary-converter':
      return <DevCodeSuite mode="binary-converter" />;
    case 'browser-info':
      return <DevCodeSuite mode="browser-info" />;
    case 'code-point-converter':
      return <DevCodeSuite mode="code-point-converter" />;
    case 'css-minifier':
      return <DevCodeSuite mode="css-minifier" />;
    case 'diff-checker':
      return <DevCodeSuite mode="diff-checker" />;
    case 'hex-decoder':
      return <DevCodeSuite mode="hex-decoder" />;
    case 'hex-encoder':
      return <DevCodeSuite mode="hex-encoder" />;
    case 'html-decode':
      return <DevCodeSuite mode="html-decode" />;
    case 'html-entities':
      return <DevCodeSuite mode="html-entities" />;
    case 'html-formatter':
      return <DevCodeSuite mode="html-formatter" />;
    case 'html-minifier':
      return <DevCodeSuite mode="html-minifier" />;
    case 'html-playground':
      return <DevCodeSuite mode="html-playground" />;
    case 'javascript-playground':
      return <DevCodeSuite mode="javascript-playground" />;
    case 'keyboard-tester':
      return <DevCodeSuite mode="keyboard-tester" />;
    case 'mock-json':
      return <DevCodeSuite mode="mock-json" />;
    case 'morse-code':
      return <DevCodeSuite mode="morse-code" />;
    case 'number-base-converter':
      return <DevCodeSuite mode="number-base-converter" />;
    case 'octal-converter':
      return <DevCodeSuite mode="octal-converter" />;
    case 'og-image-maker':
      return <DevCodeSuite mode="og-image-maker" />;
    case 'regex-escape':
      return <DevCodeSuite mode="regex-escape" />;
    case 'regex-library':
      return <DevCodeSuite mode="regex-library" />;
    case 'regex-match-extractor':
      return <DevCodeSuite mode="regex-match-extractor" />;
    case 'regex-splitter':
      return <DevCodeSuite mode="regex-splitter" />;
    case 'regex-tester':
      return <DevCodeSuite mode="regex-tester" />;
    case 'rot13':
      return <DevCodeSuite mode="rot13" />;
    case 'sql-formatter':
      return <DevCodeSuite mode="sql-formatter" />;
    case 'sql-in-clause':
      return <DevCodeSuite mode="sql-in-clause" />;
    case 'sql-insert-generator':
      return <DevCodeSuite mode="sql-insert-generator" />;
    case 'sql-minifier':
      return <DevCodeSuite mode="sql-minifier" />;
    case 'unicode-converter':
      return <DevCodeSuite mode="unicode-converter" />;
    case 'xml-formatter':
      return <DevCodeSuite mode="xml-formatter" />;
    case 'xml-validator':
      return <DevCodeSuite mode="xml-validator" />;
    case 'yaml-formatter':
      return <DevCodeSuite mode="yaml-formatter" />;

    case 'axios-generator':
      return <DevNetSuite mode="axios-generator" />;
    case 'chmod-calculator':
      return <DevNetSuite mode="chmod-calculator" />;
    case 'cidr-splitter':
      return <DevNetSuite mode="cidr-splitter" />;
    case 'conventional-commit':
      return <DevNetSuite mode="conventional-commit" />;
    case 'cron-helper':
      return <DevNetSuite mode="cron-helper" />;
    case 'curl-converter':
      return <DevNetSuite mode="curl-converter" />;
    case 'curl-generator':
      return <DevNetSuite mode="curl-generator" />;
    case 'fetch-generator':
      return <DevNetSuite mode="fetch-generator" />;
    case 'git-branch-name':
      return <DevNetSuite mode="git-branch-name" />;
    case 'git-commands':
      return <DevNetSuite mode="git-commands" />;
    case 'github-url-parser':
      return <DevNetSuite mode="github-url-parser" />;
    case 'gitignore-generator':
      return <DevNetSuite mode="gitignore-generator" />;
    case 'http-client':
      return <DevNetSuite mode="http-client" />;
    case 'http-headers-reference':
      return <DevNetSuite mode="http-headers-reference" />;
    case 'http-status':
      return <DevNetSuite mode="http-status" />;
    case 'httpie-generator':
      return <DevNetSuite mode="httpie-generator" />;
    case 'ip-converter':
      return <DevNetSuite mode="ip-converter" />;
    case 'ip-range-to-cidr':
      return <DevNetSuite mode="ip-range-to-cidr" />;
    case 'ipv6-calculator':
      return <DevNetSuite mode="ipv6-calculator" />;
    case 'query-string-builder':
      return <DevNetSuite mode="query-string-builder" />;
    case 'query-string-parser':
      return <DevNetSuite mode="query-string-parser" />;
    case 'semver-calculator':
      return <DevNetSuite mode="semver-calculator" />;
    case 'semver-parser':
      return <DevNetSuite mode="semver-parser" />;
    case 'subnet-calculator':
      return <DevNetSuite mode="subnet-calculator" />;
    case 'timestamp-converter':
      return <DevNetSuite mode="timestamp-converter" />;
    case 'unix-timestamp':
      return <DevNetSuite mode="unix-timestamp" />;
    case 'url-cleaner':
      return <DevNetSuite mode="url-cleaner" />;
    case 'url-decoder':
      return <DevNetSuite mode="url-decoder" />;
    case 'url-encoder':
      return <DevNetSuite mode="url-encoder" />;
    case 'url-parser':
      return <DevNetSuite mode="url-parser" />;
    case 'user-agent':
      return <DevNetSuite mode="user-agent" />;
    case 'utm-builder':
      return <DevNetSuite mode="utm-builder" />;
    case 'utm-cleaner':
      return <DevNetSuite mode="utm-cleaner" />;

    // ---- Stage 4A · Utilities, Business, Social (113 routes) ----
    case 'length-converter':
      return <UtilitiesConvertMathSuite mode="length-converter" />;
    case 'area-converter':
      return <UtilitiesConvertMathSuite mode="area-converter" />;
    case 'volume-converter':
      return <UtilitiesConvertMathSuite mode="volume-converter" />;
    case 'weight-converter':
      return <UtilitiesConvertMathSuite mode="weight-converter" />;
    case 'speed-converter':
      return <UtilitiesConvertMathSuite mode="speed-converter" />;
    case 'temperature-converter':
      return <UtilitiesConvertMathSuite mode="temperature-converter" />;
    case 'bytes-converter':
      return <UtilitiesConvertMathSuite mode="bytes-converter" />;
    case 'unit-converter':
      return <UtilitiesConvertMathSuite mode="unit-converter" />;
    case 'average-calculator':
      return <UtilitiesConvertMathSuite mode="average-calculator" />;
    case 'weighted-average':
      return <UtilitiesConvertMathSuite mode="weighted-average" />;
    case 'exponent-calculator':
      return <UtilitiesConvertMathSuite mode="exponent-calculator" />;
    case 'factorial-calculator':
      return <UtilitiesConvertMathSuite mode="factorial-calculator" />;
    case 'fraction-calculator':
      return <UtilitiesConvertMathSuite mode="fraction-calculator" />;
    case 'gcd-lcm':
      return <UtilitiesConvertMathSuite mode="gcd-lcm" />;
    case 'logarithm-calculator':
      return <UtilitiesConvertMathSuite mode="logarithm-calculator" />;
    case 'modulo-calculator':
      return <UtilitiesConvertMathSuite mode="modulo-calculator" />;
    case 'percentage-calculator':
      return <UtilitiesConvertMathSuite mode="percentage-calculator" />;
    case 'percentage-change':
      return <UtilitiesConvertMathSuite mode="percentage-change" />;
    case 'prime-checker':
      return <UtilitiesConvertMathSuite mode="prime-checker" />;
    case 'proportion-calculator':
      return <UtilitiesConvertMathSuite mode="proportion-calculator" />;
    case 'quadratic-solver':
      return <UtilitiesConvertMathSuite mode="quadratic-solver" />;
    case 'ratio-calculator':
      return <UtilitiesConvertMathSuite mode="ratio-calculator" />;
    case 'resolution-calculator':
      return <UtilitiesConvertMathSuite mode="resolution-calculator" />;
    case 'scientific-calculator':
      return <UtilitiesConvertMathSuite mode="scientific-calculator" />;
    case 'number-to-words':
      return <UtilitiesConvertMathSuite mode="number-to-words" />;
    case 'amount-in-words':
      return <UtilitiesConvertMathSuite mode="amount-in-words" />;
    case 'roman-numerals':
      return <UtilitiesConvertMathSuite mode="roman-numerals" />;

    case 'add-days':
      return <UtilitiesDateTimerRandomSuite mode="add-days" />;
    case 'age-calculator':
      return <UtilitiesDateTimerRandomSuite mode="age-calculator" />;
    case 'date-difference':
      return <UtilitiesDateTimerRandomSuite mode="date-difference" />;
    case 'duration-calculator':
      return <UtilitiesDateTimerRandomSuite mode="duration-calculator" />;
    case 'time-calculator':
      return <UtilitiesDateTimerRandomSuite mode="time-calculator" />;
    case 'working-days':
      return <UtilitiesDateTimerRandomSuite mode="working-days" />;
    case 'week-number':
      return <UtilitiesDateTimerRandomSuite mode="week-number" />;
    case 'relative-time':
      return <UtilitiesDateTimerRandomSuite mode="relative-time" />;
    case 'iso-8601-formatter':
      return <UtilitiesDateTimerRandomSuite mode="iso-8601-formatter" />;
    case 'timezone-converter':
      return <UtilitiesDateTimerRandomSuite mode="timezone-converter" />;
    case 'world-clock':
      return <UtilitiesDateTimerRandomSuite mode="world-clock" />;
    case 'countdown-timer':
      return <UtilitiesDateTimerRandomSuite mode="countdown-timer" />;
    case 'stopwatch':
      return <UtilitiesDateTimerRandomSuite mode="stopwatch" />;
    case 'pomodoro-timer':
      return <UtilitiesDateTimerRandomSuite mode="pomodoro-timer" />;
    case 'timer':
      return <UtilitiesDateTimerRandomSuite mode="timer" />;
    case 'dice-roller':
      return <UtilitiesDateTimerRandomSuite mode="dice-roller" />;
    case 'random-number':
      return <UtilitiesDateTimerRandomSuite mode="random-number" />;
    case 'random-picker':
      return <UtilitiesDateTimerRandomSuite mode="random-picker" />;
    case 'random-color':
      return <UtilitiesDateTimerRandomSuite mode="random-color" />;
    case 'random-name':
      return <UtilitiesDateTimerRandomSuite mode="random-name" />;
    case 'qr-generator':
      return <UtilitiesDateTimerRandomSuite mode="qr-generator" />;
    case 'qr-scanner':
      return <UtilitiesDateTimerRandomSuite mode="qr-scanner" />;
    case 'vcard-qr':
      return <UtilitiesDateTimerRandomSuite mode="vcard-qr" />;
    case 'wifi-qr':
      return <UtilitiesDateTimerRandomSuite mode="wifi-qr" />;
    case 'barcode-generator':
      return <UtilitiesDateTimerRandomSuite mode="barcode-generator" />;
    case 'ean-barcode':
      return <UtilitiesDateTimerRandomSuite mode="ean-barcode" />;
    case 'upc-barcode':
      return <UtilitiesDateTimerRandomSuite mode="upc-barcode" />;

    case 'bmi-calculator':
      return <FinanceCalculatorsSuite mode="bmi-calculator" />;
    case 'cagr-calculator':
      return <FinanceCalculatorsSuite mode="cagr-calculator" />;
    case 'calorie-calculator':
      return <FinanceCalculatorsSuite mode="calorie-calculator" />;
    case 'compound-interest':
      return <FinanceCalculatorsSuite mode="compound-interest" />;
    case 'discount-calculator':
      return <FinanceCalculatorsSuite mode="discount-calculator" />;
    case 'electricity-cost-calculator':
      return <FinanceCalculatorsSuite mode="electricity-cost-calculator" />;
    case 'emi-calculator':
      return <FinanceCalculatorsSuite mode="emi-calculator" />;
    case 'freelance-rate-calculator':
      return <FinanceCalculatorsSuite mode="freelance-rate-calculator" />;
    case 'fuel-cost-calculator':
      return <FinanceCalculatorsSuite mode="fuel-cost-calculator" />;
    case 'inflation-calculator':
      return <FinanceCalculatorsSuite mode="inflation-calculator" />;
    case 'loan-calculator':
      return <FinanceCalculatorsSuite mode="loan-calculator" />;
    case 'mortgage-calculator':
      return <FinanceCalculatorsSuite mode="mortgage-calculator" />;
    case 'pace-calculator':
      return <FinanceCalculatorsSuite mode="pace-calculator" />;
    case 'roi-calculator':
      return <FinanceCalculatorsSuite mode="roi-calculator" />;
    case 'rule-of-72':
      return <FinanceCalculatorsSuite mode="rule-of-72" />;
    case 'salary-calculator':
      return <FinanceCalculatorsSuite mode="salary-calculator" />;
    case 'savings-goal':
      return <FinanceCalculatorsSuite mode="savings-goal" />;
    case 'simple-interest':
      return <FinanceCalculatorsSuite mode="simple-interest" />;
    case 'sip-calculator':
      return <FinanceCalculatorsSuite mode="sip-calculator" />;
    case 'split-bill':
      return <FinanceCalculatorsSuite mode="split-bill" />;
    case 'tip-calculator':
      return <FinanceCalculatorsSuite mode="tip-calculator" />;
    case 'unit-price':
      return <FinanceCalculatorsSuite mode="unit-price" />;
    case 'vat-calculator':
      return <FinanceCalculatorsSuite mode="vat-calculator" />;
    case 'break-even-calculator':
      return <FinanceCalculatorsSuite mode="break-even-calculator" />;
    case 'commission-calculator':
      return <FinanceCalculatorsSuite mode="commission-calculator" />;
    case 'conversion-rate':
      return <FinanceCalculatorsSuite mode="conversion-rate" />;
    case 'cpc-calculator':
      return <FinanceCalculatorsSuite mode="cpc-calculator" />;
    case 'cpm-calculator':
      return <FinanceCalculatorsSuite mode="cpm-calculator" />;
    case 'ctr-calculator':
      return <FinanceCalculatorsSuite mode="ctr-calculator" />;
    case 'invoice-hours':
      return <FinanceCalculatorsSuite mode="invoice-hours" />;
    case 'markup-calculator':
      return <FinanceCalculatorsSuite mode="markup-calculator" />;
    case 'profit-margin':
      return <FinanceCalculatorsSuite mode="profit-margin" />;
    case 'revenue-calculator':
      return <FinanceCalculatorsSuite mode="revenue-calculator" />;
    case 'roas-calculator':
      return <FinanceCalculatorsSuite mode="roas-calculator" />;

    case 'invoice-generator':
      return <BusinessDocsSuite mode="invoice-generator" />;
    case 'quote-generator':
      return <BusinessDocsSuite mode="quote-generator" />;
    case 'receipt-generator':
      return <BusinessDocsSuite mode="receipt-generator" />;
    case 'bill-generator':
      return <BusinessDocsSuite mode="bill-generator" />;
    case 'credit-note':
      return <BusinessDocsSuite mode="credit-note" />;
    case 'proforma-invoice':
      return <BusinessDocsSuite mode="proforma-invoice" />;
    case 'purchase-order':
      return <BusinessDocsSuite mode="purchase-order" />;
    case 'packing-slip':
      return <BusinessDocsSuite mode="packing-slip" />;
    case 'expense-report':
      return <BusinessDocsSuite mode="expense-report" />;

    case 'caption-formatter':
      return <SocialSuite mode="caption-formatter" />;
    case 'hashtag-formatter':
      return <SocialSuite mode="hashtag-formatter" />;
    case 'line-break-formatter':
      return <SocialSuite mode="line-break-formatter" />;
    case 'social-character-counter':
      return <SocialSuite mode="social-character-counter" />;
    case 'thread-splitter':
      return <SocialSuite mode="thread-splitter" />;
    case 'instagram-post-image':
      return <SocialSuite mode="instagram-post-image" />;
    case 'instagram-story-image':
      return <SocialSuite mode="instagram-story-image" />;
    case 'linkedin-banner-image':
      return <SocialSuite mode="linkedin-banner-image" />;
    case 'linkedin-post-image':
      return <SocialSuite mode="linkedin-post-image" />;
    case 'profile-picture-maker':
      return <SocialSuite mode="profile-picture-maker" />;
    case 'social-image-maker':
      return <SocialSuite mode="social-image-maker" />;
    case 'social-image-resizer':
      return <SocialSuite mode="social-image-resizer" />;
    case 'x-header-image':
      return <SocialSuite mode="x-header-image" />;
    case 'x-post-image':
      return <SocialSuite mode="x-post-image" />;
    case 'youtube-banner-image':
      return <SocialSuite mode="youtube-banner-image" />;
    case 'youtube-thumbnail-image':
      return <SocialSuite mode="youtube-thumbnail-image" />;

    // ---- Stage 4B · Audio Processing, Generators & Recorders (24 routes) ----
    case 'audio-converter':
      return <AudioProcessingSuite mode="audio-converter" />;
    case 'audio-fade':
      return <AudioProcessingSuite mode="audio-fade" />;
    case 'audio-inspector':
      return <AudioProcessingSuite mode="audio-inspector" />;
    case 'audio-joiner':
      return <AudioProcessingSuite mode="audio-joiner" />;
    case 'audio-pitch':
      return <AudioProcessingSuite mode="audio-pitch" />;
    case 'audio-spectrogram':
      return <AudioProcessingSuite mode="audio-spectrogram" />;
    case 'audio-speed':
      return <AudioProcessingSuite mode="audio-speed" />;
    case 'audio-tempo':
      return <AudioProcessingSuite mode="audio-tempo" />;
    case 'audio-trimmer':
      return <AudioProcessingSuite mode="audio-trimmer" />;
    case 'audio-volume':
      return <AudioProcessingSuite mode="audio-volume" />;
    case 'audio-waveform':
      return <AudioProcessingSuite mode="audio-waveform" />;
    case 'normalize-audio':
      return <AudioProcessingSuite mode="normalize-audio" />;
    case 'remove-silence':
      return <AudioProcessingSuite mode="remove-silence" />;
    case 'reverse-audio':
      return <AudioProcessingSuite mode="reverse-audio" />;
    case 'stereo-to-mono':
      return <AudioProcessingSuite mode="stereo-to-mono" />;
    case 'binaural-beats':
      return <AudioGeneratorsRecordersSuite mode="binaural-beats" />;
    case 'dtmf-generator':
      return <AudioGeneratorsRecordersSuite mode="dtmf-generator" />;
    case 'frequency-sweep':
      return <AudioGeneratorsRecordersSuite mode="frequency-sweep" />;
    case 'metronome':
      return <AudioGeneratorsRecordersSuite mode="metronome" />;
    case 'noise-generator':
      return <AudioGeneratorsRecordersSuite mode="noise-generator" />;
    case 'tone-generator':
      return <AudioGeneratorsRecordersSuite mode="tone-generator" />;
    case 'voice-recorder':
      return <AudioGeneratorsRecordersSuite mode="voice-recorder" />;
    case 'webcam-recorder':
      return <AudioGeneratorsRecordersSuite mode="webcam-recorder" />;
    case 'screen-recorder':
      return <AudioGeneratorsRecordersSuite mode="screen-recorder" />;

    // ---- Stage 4C · Video & FFmpeg WASM Suite (14 routes) ----
    case 'extract-audio':
      return <MediaVideoSuite mode="extract-audio" />;
    case 'gif-maker-media':
      return <MediaVideoSuite mode="gif-maker-media" />;
    case 'mute-video':
      return <MediaVideoSuite mode="mute-video" />;
    case 'video-compress':
      return <MediaVideoSuite mode="video-compress" />;
    case 'video-converter':
      return <MediaVideoSuite mode="video-converter" />;
    case 'video-crop':
      return <MediaVideoSuite mode="video-crop" />;
    case 'video-frames':
      return <MediaVideoSuite mode="video-frames" />;
    case 'video-inspector':
      return <MediaVideoSuite mode="video-inspector" />;
    case 'video-resize':
      return <MediaVideoSuite mode="video-resize" />;
    case 'video-rotate':
      return <MediaVideoSuite mode="video-rotate" />;
    case 'video-speed':
      return <MediaVideoSuite mode="video-speed" />;
    case 'video-thumbnails':
      return <MediaVideoSuite mode="video-thumbnails" />;
    case 'video-to-gif':
      return <MediaVideoSuite mode="video-to-gif" />;
    case 'video-trim':
      return <MediaVideoSuite mode="video-trim" />;
    case 'audio-to-text':
      return <TranscribeSuite mode="audio-to-text" />;
    case 'mp4-to-text':
      return <TranscribeSuite mode="mp4-to-text" />;
    case 'subtitle-generator':
      return <TranscribeSuite mode="subtitle-generator" />;
    case 'video-transcriber':
      return <TranscribeSuite mode="video-transcriber" />;
    case 'voice-to-text':
      return <TranscribeSuite mode="voice-to-text" />;
    case 'webm-to-text':
      return <TranscribeSuite mode="webm-to-text" />;

    case 'add-audio-to-video':
      return <MediaCombineSuite mode="add-audio-to-video" />;
    case 'add-subtitles-to-video':
      return <MediaCombineSuite mode="add-subtitles-to-video" />;
    case 'video-joiner':
      return <MediaCombineSuite mode="video-joiner" />;

    default:
      return null;
  }
}
