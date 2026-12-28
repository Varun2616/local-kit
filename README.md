# LocalKit

[![CI Verification](https://github.com/Varun2616/local-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/Varun2616/local-kit/actions/workflows/ci.yml)
[![Deploy LocalKit to GitHub Pages](https://github.com/Varun2616/local-kit/actions/workflows/deploy.yml/badge.svg)](https://github.com/Varun2616/local-kit/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**601 offline-capable browser tools across 12 suites — processed 100% in local memory with zero uploads, zero tracking, and offline PWA support.**

**Live App:** [varun2616.github.io/local-kit](https://varun2616.github.io/local-kit/)

---

## Tool Suites (`601 / 601` Live)

| Suite | Tools | Capabilities |
|---|---:|---|
| **PDF Suite** | 61 | View, annotate, merge, split, compress, impose booklets/N-up, redact, sign, password-protect, inspect, convert DOCX/PPTX/ODT/RTF/Markdown/HTML/Images ↔ PDF |
| **Files & Archives** | 17 | ZIP browser & builder, MD5/SHA-256/CRC32 hashing, AES-256-GCM encryption, magic-byte file identification, hex viewer, batch rename, duplicate detection |
| **Images** | 99 | Resize, crop, rotate, compress, convert PNG/JPG/WebP, SVG rasterization, Exif/metadata stripping, filters, watermarks, pixel art, ICO & contact sheets |
| **Design** | 45 | OKLCH palettes, WCAG contrast checker, shadow/border-radius/mesh/gradient generators, fluid clamp typography, CSS/SVG optimization |
| **Developer** | 134 | JSON/YAML/XML/SQL/HTML/CSS formatters, regex tester, JWT inspector, AST/diff tools, SemVer, CIDR/IPv6 subnetting, URL & query builders |
| **Data** | 38 | CSV ↔ JSON/TSV/SQL/YAML/Markdown conversion, JSON Schema validator, schema inference, statistics, deduplication |
| **Text** | 68 | Markdown editor/TOC/diff, case converters, entity encoding, readability & frequency metrics, slug/list/diff utilities |
| **Security** | 36 | Web Crypto symmetric/asymmetric utilities, password & passphrase CSPRNG generators, entropy checker, TOTP 2FA, CSR/JWT inspection |
| **Utilities** | 90 | Unit & bytes converters, scientific/quadratic/prime math, date/timezone calculators, QR/Wi-Fi/vCard/Barcode generators & scanners, timers, metronome |
| **Business** | 32 | Invoices, receipts, quotes, purchase orders, credit notes & packing slips (PDF export), EMI/loan/ROI/CAGR/margin/ROAS/CPC/CPM calculators |
| **Social** | 33 | Instagram/X/LinkedIn/YouTube image makers & batch resizers, thread splitter, caption/hashtag/line-break formatters, platform character counters |
| **Media** | 96 | Web Audio DSP (trim, fade, WSOLA tempo/pitch shift, silence gate, STFT spectrogram, WAV export), tone/noise/DTMF generators, voice/webcam/screen recorders, FFmpeg WASM video suite |

Some tools appear in more than one suite, so the suite counts add up to more than 601. Video and speech tools download their engine the first time you use them; after that, they work offline too.

---

## Architecture & Offline Guarantees

- **React 19 + TypeScript + Vite + Tailwind CSS v4 + `vite-plugin-pwa`**
- **Lazy-Loaded Heavy Engines:** Heavy WASM and document libraries (`pdf-lib`, `pdfjs-dist`, `jszip`, `mammoth`, `marked`, `qrcode`, `jsqr`, `jsbarcode`, `@ffmpeg/ffmpeg`) are isolated behind dynamic imports in `src/engines/`, keeping the initial shell bundle compact.
- **Zero-Network Invariants:** Every pull request and build runs [deployment.test.ts](src/engines/__tests__/deployment.test.ts), verifying zero outbound `fetch` / `XMLHttpRequest` / `WebSocket` calls inside `src/engines/` and `src/tools/`, zero external CDN references in `index.html`, and zero placeholder stubs.
- **PWA Offline Caching:** Workbox precaches the app shell, fonts, tool chunks, and PDF worker; `@ffmpeg/core` (~30 MB WASM) is bundled locally and runtime-cached with `CacheFirst` on first use.
- **Format Converters:** 46 one-click video, audio, GIF, and subtitle conversions (MP4 to MP3, WebM to MP4, …), plus joining videos and adding sound or subtitles, all on the bundled FFmpeg build.
- **Offline Speech-to-Text:** The transcription and subtitle tools run [Whisper base](https://huggingface.co/onnx-community/whisper-base) (OpenAI, Apache-2.0) in a Web Worker. The model (~80 MB) is fetched and checksum-verified before `dev` / `build`, served from the app's own origin, and cached on first use.

---

## Local Development

```bash
npm install
npm run dev        # Start local dev server (http://127.0.0.1:5173)
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit & catalog tests
npm run verify     # Full gate: typecheck + test + build + dist/ deployment verification
npx vite preview --port 4173 --host 127.0.0.1
```

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md).
- To report a security issue, see [SECURITY.md](./SECURITY.md).
- Licensed under the [MIT License](./LICENSE).
