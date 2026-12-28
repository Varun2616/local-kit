import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_TOOLS } from '../../registry/catalog';
import { SPEECH_MODEL_ID } from '../transcribe';
import { renderImplementedTool } from '../../registry/toolRoutes';

const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

function walkFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Deployment & Offline Security Invariants', () => {
  it('contains zero placeholder stubs or unfinished TODO markers in source', () => {
    const files = walkFiles(SRC, ['.ts', '.tsx']);
    const forbidden = /\b(coming soon|not implemented|TODO|FIXME)\b/i;
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (forbidden.test(line)) {
          // HTTP 501 status definition in dev.ts is RFC metadata, not a stub
          if (file.endsWith('dev.ts') && line.includes("name: 'Not Implemented'")) return;
          violations.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it('makes zero outbound network requests (fetch / XMLHttpRequest / WebSocket) in engines or tools', () => {
    const files = [
      ...walkFiles(path.join(SRC, 'engines'), ['.ts', '.tsx']),
      ...walkFiles(path.join(SRC, 'tools'), ['.ts', '.tsx']),
    ];
    const violations: string[] = [];

    for (const file of files) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      if (/\bnew\s+(XMLHttpRequest|WebSocket)\b/.test(content)) {
        violations.push(`${rel}: constructs XMLHttpRequest or WebSocket`);
      }
      // dev.ts contains code-generator string literals for curlToFetch / fetchToCurl docs/errors
      if (rel !== 'src/engines/dev.ts' && /\bfetch\s*\(/.test(content)) {
        violations.push(`${rel}: contains fetch(...) call`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('routes every implemented tool without duplicate switch cases', () => {
    for (const tool of ALL_TOOLS.filter((t) => t.implemented)) {
      expect(
        renderImplementedTool(tool.slug),
        `Implemented tool "${tool.slug}" resolved to null`
      ).not.toBeNull();
    }

    const routeSource = fs.readFileSync(path.join(SRC, 'registry/toolRoutes.tsx'), 'utf8');
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const m of routeSource.matchAll(/case '([a-z0-9-]+)':/g)) {
      if (seen.has(m[1])) duplicates.push(m[1]);
      seen.add(m[1]);
    }
    expect(duplicates).toEqual([]);
  });

  it('keeps GitHub Pages relative base and zero external CDNs in index.html & vite.config.ts', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html).not.toMatch(/https?:\/\//i);

    const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toMatch(/base:\s*['"]\.\/['"]/);
    expect(viteCfg).toMatch(/VitePWA\(/);
  });
});

const verifyDist =
  process.env.LOCAL_KIT_VERIFY_DIST === '1' || fs.existsSync(path.join(DIST, 'index.html'));

describe.runIf(verifyDist)('Built Deployment Artifact & PWA Verification (dist/)', () => {
  it('emits GitHub-Pages-safe relative asset paths in dist/index.html', () => {
    const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
    expect(indexHtml).toContain('./assets/');
    expect(indexHtml).not.toMatch(/\ssrc="\/assets\//);
    expect(indexHtml).not.toMatch(/\shref="\/assets\//);
  });

  it('emits a valid PWA manifest whose icons exist in dist/', () => {
    const manifestPath = path.join(DIST, 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      icons: { src: string }[];
    };
    expect(manifest.short_name).toBe('LocalKit');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(1);
    for (const icon of manifest.icons) {
      const cleanRel = icon.src.replace(/^\.\//, '');
      expect(fs.existsSync(path.join(DIST, cleanRel)), `Missing icon ${cleanRel}`).toBe(true);
    }
  });

  it('generates a Workbox service worker precaching shell, lazy engines, and offline PDF worker', () => {
    const swPath = path.join(DIST, 'sw.js');
    expect(fs.existsSync(swPath)).toBe(true);
    const swContent = fs.readFileSync(swPath, 'utf8');
    expect(swContent).toContain('index.html');
    expect(swContent).toContain('manifest.webmanifest');
    expect(swContent).toMatch(/engine-pdf-lib-[A-Za-z0-9_-]+\.js/);
    expect(swContent).toMatch(/engine-pdfjs-[A-Za-z0-9_-]+\.js/);
    expect(swContent).toMatch(/engine-jszip-[A-Za-z0-9_-]+\.js/);
    expect(swContent).toMatch(/pdf\.worker\.min-[A-Za-z0-9_-]+\.mjs/);
  });

  it('ships the speech model and runtime itself, cached on first use instead of precached', () => {
    const models = path.join(DIST, 'models', SPEECH_MODEL_ID);
    for (const file of ['config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']) {
      expect(fs.existsSync(path.join(models, file)), `Missing model file ${file}`).toBe(true);
    }
    const assets = fs.readdirSync(path.join(DIST, 'assets'));
    expect(assets.filter((f) => /^ort-wasm.*\.wasm$/.test(f))).toHaveLength(1);
    const swContent = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
    expect(swContent).toContain('speech-model-cache');
    expect(swContent).not.toMatch(/ort-wasm-simd-threaded-[A-Za-z0-9_-]+\.wasm/);
  });

  it('keeps the main entry JS bundle compact (heavy engines remain lazy-loaded)', () => {
    const assetsDir = path.join(DIST, 'assets');
    const files = fs.readdirSync(assetsDir);
    const entryJs = files.find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f));
    expect(entryJs).toBeDefined();
    const entrySize = fs.statSync(path.join(assetsDir, entryJs!)).size;
    expect(entrySize).toBeLessThan(450 * 1024);
  });
});
