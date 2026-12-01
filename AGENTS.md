# Workspace Instructions (`local-kit`)

You are building **LocalKit** in `/home/mchades/local-kit` — a 100% offline-capable React + TypeScript + Vite + Tailwind CSS PWA implementing every tool from `tools-by-category.json` (`546` unique tools across `12` categories).

## Non-Negotiable Engineering Rules
1. **No placeholder stubs:** Never mark a tool as implemented if it shows "Coming soon" or fake output. Every registered tool must perform real client-side processing.
2. **Reuse shared engines:** Group related tools around clean parameterized engines (e.g., `src/engines/pdf.ts`, `src/engines/image.ts`, `src/engines/data.ts`) rather than duplicating logic across 546 files.
3. **Protect 8 GB RAM (`7.43 GiB` usable on this Fedora 44 laptop):**
   - Lazy-load every tool route and heavy library (`pdfjs-dist`, `pdf-lib`, `jszip`, `@ffmpeg/ffmpeg`).
   - Always revoke `Blob` / `ObjectURL` handles and dispose canvases/buffers after export.
   - Avoid running heavy concurrent build watchers or multiple language servers unnecessarily.
4. **Offline-first + GitHub Pages compatible:**
   - Configure `vite-plugin-pwa` so all assets and lazy chunks are cached for offline use.
   - Keep `vite.config.ts` `base` compatible with GitHub Pages deployment (e.g., `base: './'` or repo subpath).
   - Zero external API calls or tracking scripts.
5. **Track progress honestly:** Read `PROJECT_PLAN.md` and `tools-by-category.json` first, build stage-by-stage, and run `npm run build` / tests after each stage.

## Continuation

Before any new work, read `HANDOFF.md` (build status, architecture, remaining slug lists, verification commands, known landmines). It is the source of truth for what is actually done.
