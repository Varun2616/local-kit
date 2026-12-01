# Contributing to LocalKit

Thank you for helping improve **LocalKit**! Every tool in LocalKit runs **100% locally in the browser** with strict memory hygiene and zero external API calls.

## Development Setup

```bash
npm install
npm run dev
```

Before opening a pull request, run the full verification suite:

```bash
npm run verify
```

This runs:
1. `npm run typecheck` (`tsc -b --force`)
2. `npm test` (Vitest unit & catalog tests)
3. `npm run build` (Production Vite + Workbox PWA build)
4. `npm run test:deploy` (Offline invariants + built `dist/` bundle verification)

## Engineering Principles

1. **No placeholder stubs:** Never mark a tool route live without complete client-side processing.
2. **Reuse shared lazy engines:** Place pure processing functions in `src/engines/*.ts` and import heavy libraries (`pdf-lib`, `pdfjs-dist`, `jszip`, `@ffmpeg/ffmpeg`, etc.) dynamically inside engines.
3. **Zero external network calls:** Do not add CDN `<script>`/`<link>` tags or `fetch()` / `XMLHttpRequest` / `WebSocket` calls inside `src/engines/` or `src/tools/`.
4. **Clean resource disposal:** Always revoke `Blob` / `ObjectURL` handles (`revokeDownloadItems`), stop `MediaStream` tracks, close `AudioContext` instances, and zero out temporary `<canvas>` buffers.
5. **Responsive UI:** Verify layout behavior across desktop (`1440px`), tablet (`768px`), and mobile (`390px`) viewports without horizontal overflow.
