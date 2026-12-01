# LocalKit — Personal Offline-First All-in-One Utility Suite

> **Build status (2026-12-01): 324 of 546 tools live.** Stage 1 (PDF 61 + Files 17) and
> Stage 2 (Images 99 + Design 45) are complete; Stage 3 is complete for Text/Data/Security
> and has 71 /developer tools still pending; Stage 4 (Media/Utilities/Business/Social, 157 new)
> has not started. **Read `HANDOFF.md` before changing anything** — it has the architecture,
> the add-a-tool recipe, the exact remaining slug lists, and the known landmines.

## 1. Project Vision & Requirements
- **Owner:** Single personal user on Fedora 44 Workstation (`mchades`).
- **Purpose:** Replace `jellykit.site` and standalone single-purpose tools (like `lattedit`) with a **100% private, offline-capable Progressive Web App (PWA)** owned by the user, pushed to GitHub, and optionally hosted free on **GitHub Pages** (`$0` forever).
- **Privacy & Security:** Zero server uploads, zero external analytics/trackers, zero sign-up. Every PDF, image, file, audio/video, and data transformation executes locally in browser memory / WebAssembly / Web Workers.
- **Target Scope:** Implement **all 546 unique tools** across all 12 categories listed in `tools-by-category.json` (and `tools-catalog.txt`) without leaving broken stubs or dummy UIs.

---

## 2. Host Hardware & Performance Constraints (Critical)
- **Machine:** Intel Core i5-1235U (10 cores / 12 threads), **`7.43 GiB` usable RAM** (`zram0` `zstd` + `8 GiB` NVMe swapfile), Fedora 44 Workstation.
- **Installed Runtime:** `node v22.23.1`, `npm`, `git`, `gh` CLI. (Rust/`cargo` is intentionally **not** installed right now to save disk/RAM; keep the React + Vite codebase clean so a `src-tauri/` Rust wrapper could optionally be added later without changing UI code.)
- **Memory-Efficiency Rules:**
  1. **Strict route/tool code-splitting (`React.lazy`):** Never bundle `pdfjs-dist`, `pdf-lib`, `@ffmpeg/ffmpeg`, `jszip`, `tesseract.js`, or Monaco/CodeMirror into the main shell. Each engine loads only when the user opens a tool that needs it.
  2. **Clean object URL & buffer disposal:** Always call `URL.revokeObjectURL(...)` and release `Uint8Array` / `Canvas` / `Worker` references when switching tools or clearing files so tab RAM stays low (`~120–250 MiB`).
  3. **Zero background daemons:** Everything runs purely inside the browser tab / Service Worker; when closed, RAM usage is `0 B`.

---

## 3. Recommended Tech Stack & Architecture
- **Core:** React 19 (or 18) + TypeScript + Vite + Tailwind CSS
- **Offline PWA:** `vite-plugin-pwa` (Workbox precache for app shell + offline runtime caching for lazy JS/WASM chunks so every tool works with Wi-Fi off)
- **Icons:** `lucide-react`
- **Processing Engines (installed per stage, lazy-loaded):**
  - **PDF (`61` tools):** `pdf-lib` (merge, split, reorder, rotate, extract, delete, watermark, page numbers, sign, metadata, images↔PDF), `pdfjs-dist` (viewer, search, text extraction, render to PNG/JPG, thumbnails)
  - **Images (`99` tools):** Browser `Canvas` / `OffscreenCanvas` / `createImageBitmap`, `browser-image-compression` or WebP/JPEG/PNG encoders, `gifenc` / `omggif` / `utif` / `ico` helpers
  - **Files (`17` tools):** `jszip`, File System Access API / Blob downloads
  - **Data (`38`) & Developer (`134`) & Text (`68`):** `js-yaml`, `papaparse` (CSV), `marked` + `dompurify` (Markdown), `diff`, `qrcode` + `jsqr`, Web Crypto API (`SubtleCrypto`) for hashing/AES/JWT/UUID, lightweight syntax-highlighted editors
  - **Media (`41` tools):** Web Audio API (`AudioContext` / `OfflineAudioContext` for trim, speed, volume, fade, waveform, spectrogram) + lazy-loaded `@ffmpeg/ffmpeg` WASM for video/audio transcode/compress/crop/GIF
- **Folder Structure:**
  ```text
  local-kit/
  ├── PROJECT_PLAN.md
  ├── AGENTS.md
  ├── tools-catalog.txt           # 546 exact tool slugs
  ├── tools-by-category.json      # 546 tools mapped across 12 categories
  ├── src/
  │   ├── registry/               # Typed metadata + lazy import() per tool
  │   ├── components/             # AppShell, Sidebar, Ctrl+K Palette, Dropzone, ThemeToggle
  │   ├── engines/                # Shared lazy PDF/Image/Canvas/Zip/Crypto/FFmpeg helpers
  │   └── tools/<category>/       # Modular interactive tool components (or parameterized engines)
  └── .github/workflows/deploy.yml # Free GitHub Pages CI deploy
  ```

---

## 4. 4-Stage Execution Plan

### Stage 1 — PWA Foundation + Complete PDF Suite (`61` tools) + Core Files (`17` tools)
- Initialize Vite + React + TypeScript + Tailwind + `vite-plugin-pwa` (`registerType: 'autoUpdate'`, offline manifest + icons).
- Build clean, responsive **AppShell**:
  - Collapsible category sidebar, **`Ctrl+K` instant tool search**, Favorites & Recently Used (`localStorage`), Dark/Light theme toggle, Offline status badge.
  - Reusable drag-and-drop multi-file uploader + batch download / ZIP export helper.
- Implement **all `61` `/pdf` tools** (sharing unified `pdf-lib` & `pdfjs-dist` engines—e.g. PDF Studio/Editor, Viewer, Merge, Split, Extract, Delete/Reorder/Rotate/Duplicate/Reverse/Organizer, Compress, Annotate, Sign, Watermark, Page Numbers, Images↔PDF, PDF→Text, Metadata Inspector/Remover, etc.) and **all `17` `/files` tools** (ZIP creator/extractor, file splitter/joiner, checksum/hash verifier, batch renamer, metadata/MIME inspector, etc.).
- **Gate:** `npm run build` passes cleanly, `vite preview` + offline service worker verified, every Stage 1 tool tested with real PDF/file inputs.

### Stage 2 — Complete Image Suite (`99` tools) + Design (`45` tools)
- Build shared `OffscreenCanvas` / `Canvas` image pipeline (`src/engines/image.ts`) with Web Worker support for batch operations.
- Implement all `99` `/images` tools (resize, crop, rotate, compress, convert PNG/JPG/WebP/SVG/ICO, batch ops, redact/pixelate, filters/effects, palette extractor, EXIF viewer/stripper, screenshot studio, etc.) and all `45` `/design` tools (color pickers, contrast checker, gradient/shadow/border-radius/SVG/CSS generators, favicon/icon makers).
- **Gate:** Clean build, zero memory leaks on repeated image processing (`URL.revokeObjectURL` verified).

### Stage 3 — Developer (`134`), Data (`38`), Text (`68`), Security (`36`)
- Build shared parsers/formatters/crypto engines (`src/engines/data.ts`, `src/engines/crypto.ts`, `src/engines/text.ts`).
- Implement all tools across `/developer`, `/data`, `/text`, and `/security` (JSON/YAML/CSV/XML/TOML/SQL formatters & converters, regex tester, diff checker, JWT/Base64/URL/HTML encoders, Web Crypto AES/RSA/HMAC/SHA/bcrypt/password generators, case/line/word/markdown tools).
- **Gate:** Clean build + unit tests (Vitest) covering core parsers/converters/crypto helpers.

### Stage 4 — Media (`41`), Utilities (`90`), Business (`32`), Social (`33`) + GitHub Pages Deploy
- Implement `/media` (Web Audio tools + lazy-loaded `@ffmpeg/ffmpeg` WASM for video trim/crop/compress/resize/GIF/extract audio—with COOP/COEP or single-thread fallback notes for GitHub Pages!).
- Implement `/utilities`, `/business` (invoice/receipt/calculator/QR/barcode), and `/social` (card/aspect/preview/hashtag/post tools).
- Set up GitHub repository (`gh repo create`) + `.github/workflows/deploy.yml` for **GitHub Pages** free hosting (`base: '/local-kit/'` in `vite.config.ts`).
- **Final Gate:** All `546` slugs in `tools-by-category.json` wired to real working components (0 dead routes, 0 placeholder stubs), full production build + offline PWA audit passing.
