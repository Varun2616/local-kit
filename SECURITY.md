# Security Policy

## Local-Only Processing Model

LocalKit processes all documents, images, audio, video, hashes, keys, and financial calculations exclusively inside your browser:

- Zero backend servers or telemetry scripts.
- Continuous test enforcement via [`src/engines/__tests__/deployment.test.ts`](src/engines/__tests__/deployment.test.ts), verifying zero outbound network requests (`fetch`, `XMLHttpRequest`, `WebSocket`) inside tool engines/suites and zero external CDN links in `index.html`.
- Cryptographic features use browser-native Web Crypto (`crypto.subtle` and `crypto.getRandomValues`).

## Reporting a Vulnerability

If you discover a security bug (such as an XSS vector in SVG/HTML/Markdown previewing, prototype pollution in data parsers, or unexpected network egress):

1. **Do not** disclose exploit details in a public GitHub issue before a fix is available.
2. Report privately via **GitHub Security Advisories** (`Security` → `Advisories` → `Report a vulnerability` in this repository).
3. Include minimal reproduction steps, affected tool slug, and browser environment so it can be reproduced and patched quickly.
