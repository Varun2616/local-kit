# LocalKit — Handoff

**Purpose of this file:** a complete, honest snapshot of the build so another agent can continue without re-deriving anything. Read this, then `AGENTS.md` and `PROJECT_PLAN.md`, then start at **§9 Next steps**.

Last updated: 2026-12-01 · branch `main` · repo `Varun2616/local-kit`

---

## 1. What this is

A 100% offline, zero-upload PWA that implements all **601 tools** from `tools-by-category.json` across 12 categories. React 19 + TypeScript (strict) + Vite + Tailwind v4 + `vite-plugin-pwa`. Every operation runs in the browser; there is no backend, no analytics, and no network call anywhere in `src/` (verified by grep).

**Live site:** https://varun2616.github.io/local-kit/ — GitHub Pages, `build_type: workflow`, deploys on every push to `main` via `.github/workflows/deploy.yml`. Last deploy at the time of writing: success.

**Local commands**

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # tsc -b && vite build  (must stay at 0 errors)
npm test           # vitest run (82 tests)
npm run verify     # typecheck + test + build + dist/ deployment verification
npx vite preview --port 4173 --host 127.0.0.1
```

**Machine constraints (important):** Fedora 44, 10 cores, **~7.4 GiB RAM with often only ~1 GiB free**. Run one build at a time. Never start a second watcher/dev server. That is why every heavy library is a lazy chunk and why batch tools process files sequentially, not with `Promise.all`.

---

## 2. Current status at a glance

| # | Category | In catalogue | Live today | Status |
|---|----------|-------------:|-----------:|--------|
| 1 | `pdf` | 61 | 61 | ✅ Stage 1 done |
| 2 | `files` | 17 | 17 | ✅ Stage 1 done |
| 3 | `images` | 99 | 99 | ✅ Stage 2 done |
| 4 | `design` | 45 | 45 | ✅ Stage 2 done |
| 5 | `text` | 68 | 68 | ✅ Stage 3 done |
| 6 | `data` | 38 | 38 | ✅ Stage 3 done |
| 7 | `security` | 36 | 36 | ✅ Stage 3 done |
| 8 | `developer` | 134 | 134 | ✅ Stage 3 done (`DevCodeSuite` + `DevNetSuite`) |
| 9 | `media` | 96 | 96 | ✅ Audio DSP + FFmpeg WASM + speech-to-text + format converters |
| 10 | `utilities` | 90 | 90 | ✅ Stage 4A/4B done |
| 11 | `business` | 32 | 32 | ✅ Stage 4A done |
| 12 | `social` | 33 | 33 | ✅ Stage 4A done |

**Unique live tools: 601 / 601 (100% complete across all 12 categories). Zero placeholder stubs.**

```
npm test        → 8 files, 82 tests (Stages 1–4C, finance & deployment), all passing
npm run verify  → typecheck + test + build + dist/ deployment artifact verification
npm run build   → 0 TypeScript errors; shell 109.67 kB gzip; 138 precached entries + runtime-cached FFmpeg WASM
```

---

## 3. Architecture you must not break

### 3.1 Engines — one implementation per capability

`src/engines/` holds every non-trivial algorithm. Tool components are thin UI over these.

| Engine | Lines | Powers | Notes |
|---|---:|---|---|
| `pdfCore.ts` | 1310 | 40+ PDF tools | pdf-lib + pdfjs-dist, lazy |
| `pdfConvert.ts` | 577 | PDF↔text/html/md/docx/pptx, images→PDF | mammoth, marked, jszip (all lazy) |
| `pdfSecurity.ts` | 99 | protect/restrict/unlock/change-password | unlock **rasterises** encrypted PDFs (see §11) |
| `filesEngine.ts` | 397 | hashes, magic bytes, AES-256-GCM, ZIP | |
| `image.ts` | ~1500 | all 99 image tools | `decodeImage` → canvas ops → `canvasToBlob`; **always `decoded.close()`** |
| `color.ts` | ~600 | palettes, contrast, OKLCH, CVD | `blindnessMatrix()` feeds image simulation |
| `design.ts` | ~500 | CSS/SVG generators | pure string builders |
| `svg.ts` | ~330 | inspect/optimise/rasterise SVG | DOMParser; `rasterizeSvg` via `<img>` |
| `exif.ts` | ~330 | EXIF/GPS/PNG/WebP metadata | manual TIFF IFD parser |
| `text.ts` | ~900 | case, counts, diff, morse, redaction, markdown | pure, sync |
| `csv.ts` | ~500 | RFC-4180 CSV/TSV + profiling + stats | hand-written parser |
| `dev.ts` | **5004** | JSON/SQL/HTML/XML/CSS/YAML/IP/CIDR/cron/semver/curl/git/mock | 62 exports; some throw on invalid input |
| `crypto.ts` | **1453** | hashes, AES-GCM text, JWT, RSA/EC, SSH, TOTP, random | Web Crypto; needs a secure context |
| `units.ts` | ~430 | unit conversion, gcd/lcm, primes, quadratics | temperature is affine, handled apart |

`dev.ts` and `crypto.ts` were written by subagents and are **typed and tested** (see `stage3.test.ts`), but `dev.ts` is deliberately large — if you need to touch it, read the section banners first.

### 3.2 Tool suites — one routed component per category

`src/tools/<category>/<Name>Suite.tsx` (or several `*Tools.tsx`) take a single `mode` prop:

```tsx
export type FooMode = 'slug-a' | 'slug-b';
export const FooSuite: React.FC<{ mode: FooMode }> = ({ mode }) => { /* switch */ }
```

`src/registry/toolRoutes.tsx` maps **every implemented slug** to a lazy component in one giant `switch`. It is ~450 cases and is the only place that knows component names.

### 3.3 The catalogue

`src/registry/catalog.ts` builds `ALL_TOOLS` (601) from `tools-by-category.json` and decides `implemented` + `stage` from `IMPLEMENTED_STAGE`:

```ts
for (const slug of rawMap.pdf ?? [])      IMPLEMENTED_STAGE[slug] = 1;
for (const slug of rawMap.files ?? [])    IMPLEMENTED_STAGE[slug] = 1;
for (const slug of rawMap.images ?? [])   if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 2;
for (const slug of rawMap.design ?? [])   if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 2;
for (const slug of rawMap.data ?? [])     if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.text ?? [])     if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.security ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
const PENDING_SLUGS = new Set<string>(['url-cleaner']);   // delete entries once wired
for (const slug of PENDING_SLUGS) delete IMPLEMENTED_STAGE[slug];
```

**Rule:** a slug is `implemented` only when `renderImplementedTool(slug)` returns a component. `stage3.test.ts` asserts exactly that invariant — never mark a category live before wiring its routes, or the test fails.

`STAGE1_DESCRIPTIONS` / `STAGE2_DESCRIPTIONS` hold hand-written, factual one-liners. Anything missing falls back to a generic "scheduled for Stage N" string — fine temporarily, not acceptable for shipped tools.

### 3.4 Shared UI kit

`src/components/ui/Controls.tsx` — `Panel`, `Field`, `Grid2`, `Segmented`, `Slider`, `NumberField`, `TextField`, `ColorField`, `Toggle`, `SelectField`, `StatGrid`, `CodeBlock`, `CopyButton`, `Callout`, `ErrorCallout`, `PrimaryButton`, `useObjectUrl`, `useDebounced`.

Also `src/tools/shared/TextTransformTool.tsx` (input → live transform → copy/download, option schema) and `CodeTool.tsx` (input + Run button → `CodeBlock`). These two shells cover most text/code utilities — use them instead of writing another textarea+copy panel.

Existing primitives: `FileDropzone` (drag/drop, multi, folder), `ResultBar` (download list + ZIP-all + `formatDelta`), `ToolHeader`, `utils/download.ts` (`createDownloadItem`, `revokeDownloadItems`, `triggerDownload`, `bundleAndDownloadZip`).

### 3.5 Styling rules

Design tokens live in `src/index.css` as CSS variables and drive light/dark plus five accents (`cobalt`, `emerald`, `amber`, `crimson`, `indigo`). Use only: `--bg-canvas`, `--bg-surface`, `--bg-muted`, `--bg-hover`, `--text-primary`, `--text-secondary`, `--text-muted`, `--border-subtle`, `--border-strong`, `--accent`, `--accent-soft`, `--accent-hover`, `--accent-contrast`, `--success`, `--success-soft`, `--warning`, `--danger`, `--danger-soft`. Buttons carry `lk-interactive` (GPU-only transitions, respects `prefers-reduced-motion`). Fonts are offline `@fontsource/geist-sans` + `geist-mono`.

---

## 4. What is done (Stage 1)

61 `/pdf` + 17 `/files` tools, real engines, verified by `stage1.test.ts` (merge/split/N-up/booklet/stamp/metadata-strip/encrypt + hashes/signatures/AES round-trip).

Notable behaviour worth knowing:
- `pdf-unlock` cannot decrypt with pdf-lib, so it renders each page at 180 DPI and rebuilds a PDF (`method: 'rasterized'`). Lossy by design and flagged in the type.
- `pdf-compress` uses object-stream compaction plus optional raster re-encode.

## 5. What is done (Stage 2 — 144 tools)

**Files:** `src/tools/images/*.tsx` (12 components) and `src/tools/design/*.tsx` (7 components).

| Component | Modes |
|---|---|
| `ImageConvertTools` | 14 (convert, compress, jpg/png/webp/avif/bmp) |
| `ImageTransformTools` | 12 (resize, crop w/ drag selection, rotate, flip, circle, rounded, border, split) |
| `ImageFilterTools` | 21 (single filters + stackable chain with reorder) |
| `ImageOverlayTools` | 4 (text, caption, watermark, meme) |
| `ImageCutoutTools` | 5 (green/white/auto key, ink extract, redact) |
| `ImageComposeTools` | 4 (combine, wipe compare, stitch H/V) |
| `ImageMockupTools` | 5 (browser, laptop, phone, macOS, Windows) |
| `ImageEncodeTools` | 5 (base64, ICO, ASCII, pixel art, app icons) |
| `AnimatedImageTools` | 3 (GIF make/frames/to-png) |
| `ImageCaptureTools` | 4 (webcam, screenshot annotate, photo editor, viewer) |
| `ImageInfoTools` | 3 (metadata, strip metadata, batch dimensions) |
| `ImagePaletteTools` | 1 (`image-color-blindness`, seven CVD matrices) |
| `DesignColorTools` | 6 |
| `DesignGradientTools` | 8 |
| `DesignSurfaceTools` | 7 |
| `DesignTypeTools` | 8 |
| `DesignLayoutTools` | 5 |
| `DesignSvgTools` | 9 |
| `DesignCssTools` (`DesignCssTool` singular) | 2 |

Shared slugs (13) are routed **once**, to the design implementation: `background-generator`, `color-blindness-simulator`, `color-extractor`, `css-pattern-generator`, `favicon-generator`, `image-palette`, `mesh-gradient-generator`, `noise-texture-generator`, `pattern-generator`, `placeholder-image`, `sprite-sheet-generator`, `svg-to-png`, `text-favicon`.

## 6. What is done (Stage 3 — complete)

| Suite | File | Modes | Notes |
|---|---|---|---|
| Text | `src/tools/text/TextSuite.tsx` + `textSpecs.tsx` | 62 | 47 spec-driven via `TextTransformTool`; special views: stats (7), diff (2), markdown (4, sanitised preview), unicode table, lorem |
| Data | `src/tools/data/DataSuite.tsx` + `csvToolSpecs.tsx` (3599 lines) | 38 | CSV workbench, SVG charts, JSON tree/formatter/diff/schema/TS/SQL, stats, mock data, YAML |
| Security | `src/tools/security/SecuritySuite.tsx` | 20 | encrypt/decrypt text, hashes, JWT, RSA/EC/SSH keys, passwords/passphrases/PINs, random, TOTP, base64 |
| Developer | `src/tools/developer/DevCodeSuite.tsx` + `DevNetSuite.tsx` | 70 | formatters, regex, playgrounds, encoders, SQL/XML/YAML, cURL/HTTP, IP/CIDR/IPv6, cron, semver, git, URLs |

`exif-remover` and `exif-viewer` are routed to the existing `ImageInfoTools` (`remove-metadata` / `image-metadata`) — same operation, no duplicate engine.

---

## 7. Ready for Stage 4

- `src/engines/finance.ts` is committed and verified by `src/engines/__tests__/finance.test.ts` (ready for Stage 4 utilities/business calculators).
- `src/engines/__tests__/deployment.test.ts`, `.github/workflows/ci.yml`, and `.github/workflows/deploy.yml` run automated typecheck, unit tests, offline/stub invariants, `dist/` PWA verification, `vite preview` smoke checks, and post-deploy HTTP 200 verification on GitHub Pages.
- Remaining Stage 4 engine files to create: `src/engines/words.ts`, `src/engines/qr.ts`, and media audio/video engines.

---

## 8. The recipe for adding tools (follow this exactly)

1. **Enumerate** the slugs from `tools-by-category.json` and subtract `IMPLEMENTED_SLUGS`. Print them; do not guess.
2. **Engine first.** Add the algorithm to the right `src/engines/*.ts` as pure functions with honest errors. No DOM inside pure helpers where avoidable (keeps them testable in Vitest's node environment — jsdom has no canvas 2D, so canvas code can only be tested in a browser).
3. **Build a suite component** in `src/tools/<category>/`, one `mode` prop, `switch` dispatch at the bottom. Reuse `Panel`/`StatGrid`/`CodeBlock`/`ResultBar`/`FileDropzone` and the two shared shells.
4. **Wire routes** in `src/registry/toolRoutes.tsx`: add `const X = lazy(() => import('…').then((m) => ({ default: m.X })))` and one `case '<slug>': return <X mode="<slug>" />;` per slug. Watch for **duplicate cases** — a slug routes exactly once.
5. **Update the catalogue**: add the category to `IMPLEMENTED_STAGE`; remove wired slugs from `PENDING_SLUGS`; add real descriptions (`STAGE3_DESCRIPTIONS` / `STAGE4_DESCRIPTIONS`) rather than the generic fallback.
6. **Tests**: extend `src/engines/__tests__/stageN.test.ts` with (a) every slug in the category is implemented **and** routed, (b) the new engine functions against known values, (c) the running total of live tools.
7. **Verify**: `npx tsc -b --force` → `npm test` → `npm run build` → push (Pages redeploys automatically) → `curl -s -o /dev/null -w '%{http_code}' https://varun2616.github.io/local-kit/`.
8. **Commit** with a stage-scoped message. Do not commit `dist/` (gitignored).

Delegation that worked well: give each subagent (a) the exact file path(s), (b) the exact `export type XMode | …` union, (c) the list of engine functions that exist, (d) the house rules, and (e) "do not run the build, do not edit the registry". Then typecheck centrally — every batch had 0–3 trivial type errors.

---

## 9. Next steps, in order

### 9.1 Stage 4 — 151 new slugs (3 sub-stages, do them in this order)

**A. Utilities + business + social (non-media) — mostly pure UI + `finance.ts`/`units.ts`/`words.ts`/`qr.ts`.**
Group them: converters (`length/area/volume/weight/speed/time/temperature/bytes/unit`), calculators (loan/EMI/mortgage/interest/ROI/CAGR/inflation/savings/SIP/percentage/tip/split/unit-price/fuel/electricity), date & time (add-days/date-difference/duration/time-calculator/working-days/week-number/relative-time/iso-8601/world-clock/timezone), timers (countdown/stopwatch/pomodoro/timer), random (dice/random-number/random-picker/random-color/random-name), text-numbers (number-to-words/amount-in-words/roman-numerals/scientific), codes (qr-generator/qr-scanner/barcode/ean/upc/vcard-qr/wifi-qr), documents (invoice/quote/receipt/bill/credit-note/proforma/purchase-order/packing-slip/expense-report — generate real printable HTML/PDF via the existing `textToPdf`/`htmlToPdf` path in `pdfConvert.ts`), marketing calculators (CPC/CPM/CTR/ROAS/conversion/markup/margin/break-even/commission), and social image makers (OG/Instagram/LinkedIn/X/YouTube sizes drawn on canvas with `image.ts`).

**B. Media audio (~22)** — all Web Audio API, no dependencies: waveform, spectrogram (analyser + canvas), trim (OfflineAudioContext), fade, speed, pitch/tempo, volume, normalize, reverse, joiner, stereo→mono, remove-silence, inspect (duration/sample rate/channels/peak), tone/sweep/noise/binaural/dtmf generators, metronome, voice+webcam recorders (`MediaRecorder`), screen recorder (`getDisplayMedia`).

**C. Media video (~14)** — `video-trim/compress/convert/crop/resize/rotate/speed/frames/thumbnails/to-gif/inspector/mute/extract-audio/gif-maker-media`. This needs **ffmpeg.wasm** (`@ffmpeg/ffmpeg` + `@ffmpeg/core`) and is the one open decision left — see §11.1. Plan: lazy `import()`, single-threaded core (no COOP/COEP needed), and **runtime-cache** the core files instead of precaching them, so the first visit stays ~4 MB.

### 9.2 Final gate

601/601 live · `renderImplementedTool` non-null for every slug · 0 TypeScript errors · all tests green · `vite preview` 200 on `/`, `/sw.js`, `/manifest.webmanifest` · live Pages URL 200 · no "coming soon"/stub strings anywhere.

---

## 10. Verification commands

```bash
npm run verify                          # typecheck + unit tests + vite build + dist/ deployment tests
npx tsc -b --force                      # must print nothing
npm test                                # 67 tests today; grows per stage
npm run build                           # watch the shell size (~102 kB gzip) and precache count
grep -rn "coming soon\|not implemented\|TODO\|FIXME" src   # must stay clean
grep -rn "fetch(\|XMLHttpRequest\|WebSocket" src/engines src/tools  # must stay clean (offline app)
```

Catalogue sanity (prints live vs total per category): see the snippet used to build §2 — recompute after every stage.

---

## 11. Open decisions and known landmines

1. **ffmpeg.wasm for video.** Not installed yet. `vite.config.ts` has `maximumFileSizeToCacheInBytes: 12 MB`, so a 30 MB core must be excluded from precache (`globIgnores`) and added to `workbox.runtimeCaching` as `CacheFirst`. Without this, the media video tools cannot exist. Alternatives considered and rejected: WebCodecs (too much muxer work), cloud (violates offline).
2. **`pdf-unlock` is lossy.** Rasterises to 180 DPI. If text-preserving unlock matters, that needs a real decryption library; none is installed.
3. **Dead branch:** `TextSuite` implements `lorem-ipsum` but the route points at `DesignTypeTools` (written first). Harmless, but either re-point the route to `TextSuite` and delete the design branch, or delete the text one.
4. **`IMPORTED but unused`:** `src/tools/shared/TextTransformTool.tsx` exports `textFieldPlaceholder`, `selectOption`, `toggleOption`, `rangeOption`, `numberOption`, `textOption` helpers — they are used across specs; keep them consistent if you edit the shell.
5. **CSS shorthand trap:** `meshGradientCss()` returns a value for the `background` **shorthand** (it ends in a colour), not for `background-image`. Emit it as `background:`; the design suite already does.
6. **`svg.ts` `optimizeSvg`** normalises `<x></x>` to `<x/>` (DOM behaviour). It is also deliberately conservative: it never rewrites path geometry, only rounds decimals.
7. **`crypto.ts`** requires a secure context (`https:` or `localhost`). Every UI path wraps calls in try/catch, but if you add a tool, do the same.
8. **Vitest runs in node**, so anything touching `document`/canvas cannot be unit-tested here without jsdom + a canvas backend. Test the pure engines; verify canvas tools by hand in the browser.
9. **Duplicate route cases are silent.** When wiring a shared slug (e.g. `json-formatter` lives in both `/data` and `/developer`), check first with `grep "case 'slug'" src/registry/toolRoutes.tsx` — only one `case` may exist.
10. **`exif-remover`/`exif-viewer`** intentionally reuse `ImageInfoTools`; do not write a second implementation.
11. **Build scratch noise:** `tsconfig.app.tsbuildinfo` is tracked and changes on every build. Commit it or add it to `.gitignore` — currently it is tracked (it will show as modified in `git status`).

---

## 11a. Dependencies added for this work

Runtime: `js-yaml` (YAML in `/data`), `gifenc` + `gifuct-js` (GIF encode/decode in `/images`), and `qrcode` + `jsqr` + `jsbarcode` — **installed for Stage 4's QR/barcode tools but not yet imported by any file**. They are dormant (tree-shaken out of the bundle) until `src/engines/qr.ts` exists; either use them or uninstall them. Dev-only: `@types/js-yaml`, `@types/qrcode`.

## 12. Environment and access

- **GitHub CLI** is authenticated as `Varun2616` with `repo` + `workflow` scopes and **admin** on the repository, so Pages settings, workflow runs, and pushes all work non-interactively (`gh run list`, `gh api repos/Varun2616/local-kit/pages`).
- **GitHub Pages** is enabled with `build_type: workflow`; the first deploy failed only because Pages had never been enabled — that is fixed. Re-run with `gh workflow run deploy.yml`.
- **Agent skills** installed globally at `~/.dsh/skills/` (DSH loads them live): `frontend-design`, `theme-factory`, `impeccable`, `antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-code`, `antislop-human`, `design-taste-frontend`, `color-expert`, `vercel-react-best-practices`, `vercel-composition-patterns`, `vercel-react-view-transitions`, `web-design-guidelines`, `writing-guidelines`, `modern-web-guidance`, `chrome-extensions`. The earlier Gemini session also dropped a copy under `~/.gemini/config/skills/`.
- **Mobbin** was requested but is a paid product: there is no downloadable skill. `@aos-engineer/mobbin-mcp` exists on npm but needs a Mobbin subscription/API key; it was **not** installed and nothing in the app depends on it. Do not claim it is available.

---

## 13. Definition of done for the whole project

- 601/601 slugs routed to real components; `IMPLEMENTED_SLUGS.size === 601`; every category stage ≤ 4.
- No slug renders a placeholder; nothing says "coming soon".
- `tsc -b` clean, `npm run build` clean, tests cover each engine's core operations and the catalogue invariants.
- Offline audit: load once, go offline, every visited tool still works (Workbox precache covers shell + all lazy chunks; any runtime-cached asset like ffmpeg core must be documented).
- Pages deploy green and the live URL serves the current build.

## Speech-to-text tools (added 2026-12-28)

Six `media` tools share one screen, `src/tools/media/TranscribeSuite.tsx`: `video-transcriber`, `webm-to-text`, `mp4-to-text`, `audio-to-text`, `voice-to-text`, `subtitle-generator`.

- **Flow:** `extractSpeechAudio` (FFmpeg → mono 16 kHz PCM, then FFmpeg is shut down to free memory) → `src/engines/transcribe.worker.ts` (Whisper base, 8-bit, via `@huggingface/transformers` on the CPU) → segments → TXT / SRT / VTT.
- **Model files are not in git.** `scripts/fetch-model.mjs` runs before `dev` and `build`, downloads a pinned revision (~80 MB) into `public/models/` and checks each SHA-256. The first build needs internet. To change the model, update `REVISION` and the hashes there and `SPEECH_MODEL_ID` in `src/engines/transcribe.ts`.
- **No outside requests at runtime.** The worker sets `allowRemoteModels = false` and points ONNX Runtime at bundled files; without `wasmPaths` the library falls back to a public CDN.
- **Offline:** the service worker stores the model and `ort-wasm*` on first use (`speech-model-cache`); they are kept out of the precache.
- **Windowing:** 30 s windows; a sentence cut by the window edge is dropped and heard again from its start. Silence is skipped because Whisper invents text for it.

## Media converters (added 2026-12-28)

- **46 "X to Y" tools** come from one table, `src/registry/mediaConversions.ts`. To add one, add it there and to `media` in `tools-by-category.json`; the route, description and screen (`src/tools/media/MediaConvertSuite.tsx`) follow from it.
- **`video-joiner`, `add-audio-to-video`, `add-subtitles-to-video`** share `src/tools/media/MediaCombineSuite.tsx`.
- **Commands** live in `src/engines/convert.ts`. H.264 4:2:0 video is copied into MP4/MOV/MKV instead of re-encoded; everything else is re-encoded.
- **`useMediaJob`** owns progress, results and Stop. Stop shuts FFmpeg down, because a running command cannot be interrupted any other way.
