## Summary

Brief summary of changes and affected tools/engines.

## Checklist

- [ ] No placeholder stubs or fake outputs added
- [ ] Heavy dependencies stay lazy-loaded (`src/engines/`)
- [ ] Zero outbound network requests (`fetch`, `XMLHttpRequest`, `WebSocket`) or external CDNs added
- [ ] Temporary `ObjectURL`, `<canvas>`, `AudioContext`, and `MediaStream` resources are cleaned up
- [ ] `npm run verify` passes locally (`typecheck`, `test`, `build`, `test:deploy`)
- [ ] Checked responsive layout on desktop (`1440px`), tablet (`768px`), and mobile (`390px`)
