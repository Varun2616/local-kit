import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  CodeBlock,
  CopyButton,
  Field,
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import {
  formatHashtags,
  formatSocialLineBreaks,
  SOCIAL_IMAGE_SPECS,
  SOCIAL_LIMITS,
  splitIntoThread,
} from '../../engines/social';
import { downloadBlobImmediate } from '../../utils/download';

export type SocialMode =
  | 'caption-formatter'
  | 'hashtag-formatter'
  | 'line-break-formatter'
  | 'social-character-counter'
  | 'thread-splitter'
  | 'instagram-post-image'
  | 'instagram-story-image'
  | 'linkedin-banner-image'
  | 'linkedin-post-image'
  | 'profile-picture-maker'
  | 'social-image-maker'
  | 'social-image-resizer'
  | 'x-header-image'
  | 'x-post-image'
  | 'youtube-banner-image'
  | 'youtube-thumbnail-image';

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-sans text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

export const SocialSuite: React.FC<{ mode: SocialMode }> = ({ mode }) => {
  switch (mode) {
    case 'caption-formatter':
    case 'line-break-formatter':
      return <CaptionBreakView mode={mode} />;
    case 'hashtag-formatter':
      return <HashtagView />;
    case 'social-character-counter':
      return <SocialCounterView />;
    case 'thread-splitter':
      return <ThreadSplitterView />;
    default:
      return <SocialCanvasMakerView mode={mode} />;
  }
};

const CaptionBreakView: React.FC<{ mode: 'caption-formatter' | 'line-break-formatter' }> = ({ mode }) => {
  const [text, setText] = useState('LocalKit Stage 4 is live.\n\nEverything runs inside your browser.\n\nTry it offline today.');
  const [invisibleSpacer, setInvisibleSpacer] = useState(true);
  const [hashtags, setHashtags] = useState('offline pwa privacy devtools');

  const formatted = useMemo(() => {
    const body = formatSocialLineBreaks(text, invisibleSpacer);
    if (mode === 'caption-formatter' && hashtags.trim()) {
      return `${body}\n${invisibleSpacer ? '\u2800' : ''}\n${formatHashtags(hashtags, 'camel')}`;
    }
    return body;
  }, [text, invisibleSpacer, hashtags, mode]);

  return (
    <div className="space-y-4">
      <Panel title="Caption & spacing">
        <Field label="Draft text">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className={INPUT_CLASS} />
        </Field>
        {mode === 'caption-formatter' && (
          <div className="mt-3">
            <TextField label="Hashtags (space or comma separated)" value={hashtags} onChange={setHashtags} />
          </div>
        )}
        <div className="mt-3">
          <Toggle label="Preserve blank lines with Braille spacer (⠀)" checked={invisibleSpacer} onChange={setInvisibleSpacer} />
        </div>
      </Panel>
      <Panel title="Formatted post" actions={<CopyButton text={formatted} />}>
        <CodeBlock code={formatted} />
      </Panel>
    </div>
  );
};

const HashtagView: React.FC = () => {
  const [raw, setRaw] = useState('webdev, local first, privacy, typescript, pwa');
  const [style, setStyle] = useState<'camel' | 'lower' | 'preserve'>('camel');
  const out = useMemo(() => formatHashtags(raw, style), [raw, style]);
  return (
    <div className="space-y-4">
      <Panel title="Keywords or tags">
        <TextField label="Topics" value={raw} onChange={setRaw} />
        <div className="mt-3">
          <SelectField
            label="Tag casing"
            value={style}
            onChange={(v) => setStyle(v as typeof style)}
            options={[
              { id: 'camel', label: 'Capitalize (#Webdev)' },
              { id: 'lower', label: 'lowercase (#webdev)' },
              { id: 'preserve', label: 'Preserve input case' },
            ]}
          />
        </div>
      </Panel>
      <Panel title="Formatted hashtags" actions={<CopyButton text={out} />}>
        <CodeBlock code={out} />
      </Panel>
    </div>
  );
};

const SocialCounterView: React.FC = () => {
  const [text, setText] = useState('Shipping an offline-first utility workbench right in the browser with zero server uploads.');
  const len = Array.from(text).length;
  return (
    <div className="space-y-4">
      <Panel title="Draft post">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className={INPUT_CLASS} />
      </Panel>
      <StatGrid
        items={SOCIAL_LIMITS.map((p) => ({
          label: p.platform,
          value: `${len} / ${p.limit}`,
          hint: len > p.limit ? `${len - p.limit} over` : `${p.limit - len} remaining`,
        }))}
      />
    </div>
  );
};

const ThreadSplitterView: React.FC = () => {
  const [text, setText] = useState(
    'Building software that works without an internet connection forces cleaner engineering decisions. Every parser runs locally, every file stays in memory, and zero user data ever touches a remote server. Here is how LocalKit keeps 546 tools fast on an 8 GB laptop.'
  );
  const [maxChars, setMaxChars] = useState(280);
  const [numbered, setNumbered] = useState(true);
  const posts = useMemo(() => splitIntoThread(text, maxChars, numbered), [text, maxChars, numbered]);

  return (
    <div className="space-y-4">
      <Panel title="Long-form draft">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className={INPUT_CLASS} />
        <Grid2 className="mt-3">
          <NumberField label="Max characters per post" value={maxChars} onChange={setMaxChars} min={80} max={2200} />
          <div className="flex items-end pb-1">
            <Toggle label="Append (1/N) counters" checked={numbered} onChange={setNumbered} />
          </div>
        </Grid2>
      </Panel>
      <Panel title={`Split posts (${posts.length})`} actions={<CopyButton text={posts.join('\n\n---\n\n')} />}>
        <div className="space-y-2.5">
          {posts.map((p, i) => (
            <div key={i} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1">
              <div className="flex justify-between text-[var(--text-muted)] font-mono text-[11px]">
                <span>Post {i + 1}</span>
                <span>{p.length} chars</span>
              </div>
              <p className="text-[var(--text-primary)]">{p}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

const SocialCanvasMakerView: React.FC<{ mode: Exclude<SocialMode, 'caption-formatter' | 'hashtag-formatter' | 'line-break-formatter' | 'social-character-counter' | 'thread-splitter'> }> = ({
  mode,
}) => {
  const spec = SOCIAL_IMAGE_SPECS[mode] ?? SOCIAL_IMAGE_SPECS['social-image-maker'];
  const [files, setFiles] = useState<File[]>([]);
  const [targetW, setTargetW] = useState(spec.width);
  const [targetH, setTargetH] = useState(spec.height);
  const [headline, setHeadline] = useState('LocalKit Studio');
  const [subline, setSubline] = useState(spec.note);
  const [bg, setBg] = useState('#11141B');
  const [accent, setAccent] = useState('#2563EB');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');

  React.useEffect(() => {
    setTargetW(spec.width);
    setTargetH(spec.height);
    setSubline(spec.note);
  }, [spec.width, spec.height, spec.note]);

  const exportImage = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, targetW, targetH);

    if (files.length > 0) {
      const url = URL.createObjectURL(files[0]);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Invalid image'));
          el.src = url;
        });
        const fn = fitMode === 'cover' ? Math.max : Math.min;
        const scale = fn(targetW / img.naturalWidth, targetH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        if (mode === 'profile-picture-maker') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(targetW / 2, targetH / 2, Math.min(targetW, targetH) / 2, 0, Math.PI * 2);
          ctx.clip();
        }
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        if (mode === 'profile-picture-maker') ctx.restore();
      } finally {
        URL.revokeObjectURL(url);
      }
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, targetW, Math.max(8, Math.round(targetH * 0.015)));
      const pad = Math.round(targetW * 0.07);
      const headSize = Math.max(28, Math.round(Math.min(targetW, targetH) * 0.08));
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${headSize}px sans-serif`;
      ctx.fillText(headline, pad, Math.round(targetH * 0.48), targetW - pad * 2);
      ctx.fillStyle = '#94A3B8';
      ctx.font = `400 ${Math.round(headSize * 0.52)}px sans-serif`;
      ctx.fillText(subline, pad, Math.round(targetH * 0.48 + headSize * 0.9), targetW - pad * 2);
    }

    canvas.toBlob((blob) => {
      if (blob) downloadBlobImmediate(blob, `${mode}-${targetW}x${targetH}.png`, 'image/png');
      canvas.width = 0;
      canvas.height = 0;
    }, 'image/png');
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={setFiles}
        accept="image/*"
        label="Optional: drop a photo to resize/crop to exact platform dimensions"
      />
      <Panel
        title={spec.label}
        description={`${targetW} × ${targetH} px`}
        actions={
          <PrimaryButton onClick={exportImage} icon={<Download className="h-3.5 w-3.5" />}>
            Export {targetW}×{targetH} PNG
          </PrimaryButton>
        }
      >
        <Grid2>
          <NumberField label="Width (px)" value={targetW} onChange={setTargetW} min={64} max={4096} />
          <NumberField label="Height (px)" value={targetH} onChange={setTargetH} min={64} max={4096} />
          {files.length > 0 ? (
            <SelectField
              label="Crop / fit mode"
              value={fitMode}
              onChange={(v) => setFitMode(v as 'cover' | 'contain')}
              options={[
                { id: 'cover', label: 'Cover (fill & center crop)' },
                { id: 'contain', label: 'Contain (letterbox with background)' },
              ]}
            />
          ) : (
            <>
              <TextField label="Headline" value={headline} onChange={setHeadline} />
              <TextField label="Subtitle" value={subline} onChange={setSubline} />
            </>
          )}
          <Field label="Background color">
            <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-9 w-full rounded border border-[var(--border-subtle)]" />
          </Field>
          {files.length === 0 && (
            <Field label="Accent bar color">
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-9 w-full rounded border border-[var(--border-subtle)]" />
            </Field>
          )}
        </Grid2>
      </Panel>
    </div>
  );
};
