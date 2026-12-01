import React, { useMemo, useState } from 'react';
import {
  Callout,
  CodeBlock,
  CopyButton,
  ErrorCallout,
  Field,
  Grid2,
  NumberField,
  Panel,
  Segmented,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import {
  buildQueryString,
  buildUtmUrl,
  chmodToOctal,
  cleanUrl,
  cleanUtm,
  compareSemver,
  conventionalCommit,
  convertIp,
  curlToAxios,
  curlToFetch,
  curlToHttpie,
  dateToUnix,
  explainCron,
  gitBranchName,
  gitignoreTemplate,
  httpStatusLookup,
  ipRangeToCidrs,
  nextSemver,
  octalToChmod,
  parseCidr,
  parseGithubUrl,
  parseIpv6,
  parseQueryString,
  parseSemver,
  parseUrl,
  parseUserAgent,
  satisfiesSemver,
  splitCidr,
  unixToDate,
} from '../../engines/dev';
import { TextTransformTool } from '../shared/TextTransformTool';

export type DevNetMode =
  | 'axios-generator'
  | 'chmod-calculator'
  | 'cidr-splitter'
  | 'conventional-commit'
  | 'cron-helper'
  | 'curl-converter'
  | 'curl-generator'
  | 'fetch-generator'
  | 'git-branch-name'
  | 'git-commands'
  | 'github-url-parser'
  | 'gitignore-generator'
  | 'http-client'
  | 'http-headers-reference'
  | 'http-status'
  | 'httpie-generator'
  | 'ip-converter'
  | 'ip-range-to-cidr'
  | 'ipv6-calculator'
  | 'query-string-builder'
  | 'query-string-parser'
  | 'semver-calculator'
  | 'semver-parser'
  | 'subnet-calculator'
  | 'timestamp-converter'
  | 'unix-timestamp'
  | 'url-cleaner'
  | 'url-decoder'
  | 'url-encoder'
  | 'url-parser'
  | 'user-agent'
  | 'utm-builder'
  | 'utm-cleaner';

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]';

const GIT_CHEATSHEET: { category: string; command: string; summary: string }[] = [
  { category: 'Branching', command: 'git switch -c feat/my-feature', summary: 'Create and switch to a new branch' },
  { category: 'Branching', command: 'git branch -d feat/done', summary: 'Delete a merged local branch' },
  { category: 'Commits', command: 'git commit --amend --no-edit', summary: 'Add staged changes to the previous commit' },
  { category: 'Commits', command: 'git rebase -i HEAD~3', summary: 'Squash or reorder the last 3 commits' },
  { category: 'Undo', command: 'git restore --staged <file>', summary: 'Unstage a file while keeping working edits' },
  { category: 'Undo', command: 'git reset --soft HEAD~1', summary: 'Undo last commit and keep changes staged' },
  { category: 'Undo', command: 'git revert <sha>', summary: 'Create a new commit that reverses a past commit' },
  { category: 'Inspection', command: 'git log --oneline --graph --decorate -n 20', summary: 'Compact branch history graph' },
  { category: 'Inspection', command: 'git diff --staged', summary: 'Inspect staged changes before committing' },
  { category: 'Stash', command: 'git stash push -u -m "wip"', summary: 'Stash tracked and untracked files with a message' },
  { category: 'Stash', command: 'git stash pop', summary: 'Re-apply most recent stash and drop it' },
  { category: 'Remote', command: 'git fetch --prune', summary: 'Fetch updates and prune deleted remote branches' },
];

const HTTP_HEADERS_REF: { name: string; scope: string; description: string }[] = [
  { name: 'Authorization', scope: 'Request', description: 'Credentials such as Bearer <token> or Basic <base64>.' },
  { name: 'Content-Type', scope: 'Both', description: 'Media type of the body (application/json, multipart/form-data).' },
  { name: 'Accept', scope: 'Request', description: 'Content types the client can process.' },
  { name: 'Cache-Control', scope: 'Both', description: 'Caching directives (no-store, max-age=3600, immutable).' },
  { name: 'ETag', scope: 'Response', description: 'Opaque validator tag for conditional GET (If-None-Match).' },
  { name: 'Location', scope: 'Response', description: 'Redirect target URL for 3xx or newly created 201 resource.' },
  { name: 'Set-Cookie', scope: 'Response', description: 'Sends a cookie with HttpOnly, Secure, SameSite attributes.' },
  { name: 'Strict-Transport-Security', scope: 'Response', description: 'Enforces HTTPS connections (HSTS).' },
  { name: 'Content-Security-Policy', scope: 'Response', description: 'Restricts allowed script, style, and resource origins.' },
  { name: 'X-Content-Type-Options', scope: 'Response', description: 'Prevents MIME-type sniffing when set to nosniff.' },
  { name: 'Access-Control-Allow-Origin', scope: 'Response', description: 'CORS origin allowed to read the response.' },
  { name: 'Retry-After', scope: 'Response', description: 'Seconds or HTTP-date to wait after 429 or 503.' },
];

const HTTP_STATUS_SAMPLE_CODES = [200, 201, 204, 301, 302, 304, 307, 308, 400, 401, 403, 404, 405, 409, 413, 415, 422, 429, 500, 502, 503, 504];

export const DevNetSuite: React.FC<{ mode: DevNetMode }> = ({ mode }) => {
  switch (mode) {
    case 'url-encoder':
      return (
        <TextTransformTool
          outputFileName="encoded-url.txt"
          spec={{
            inputLabel: 'Plain text / URL component',
            outputLabel: 'Percent-encoded output',
            placeholder: 'Enter text or parameter value to URL-encode…',
            sample: 'https://example.com/search?q=local kit & privacy=100%',
            options: [
              {
                id: 'scope',
                label: 'Mode',
                kind: 'select',
                value: 'component',
                options: [
                  { id: 'component', label: 'encodeURIComponent' },
                  { id: 'full', label: 'encodeURI (preserve URL delimiters)' },
                ],
              },
            ],
            transform: (input, opts) => ({
              output: opts.scope === 'full' ? encodeURI(input) : encodeURIComponent(input),
            }),
          }}
        />
      );

    case 'url-decoder':
      return (
        <TextTransformTool
          outputFileName="decoded-url.txt"
          spec={{
            inputLabel: 'Encoded URL or component',
            outputLabel: 'Decoded text',
            placeholder: 'Paste %XX encoded string…',
            sample: 'https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dlocal%20kit',
            options: [{ id: 'plus', label: 'Convert + to space', kind: 'toggle', value: true }],
            transform: (input, opts) => {
              const prepared = opts.plus ? input.replace(/\+/g, ' ') : input;
              return { output: decodeURIComponent(prepared) };
            },
          }}
        />
      );

    case 'url-cleaner':
      return (
        <TextTransformTool
          outputFileName="cleaned-url.txt"
          spec={{
            inputLabel: 'Dirty URL',
            outputLabel: 'Cleaned URL',
            placeholder: 'https://www.example.com/post?utm_source=x&fbclid=123&id=42#top',
            sample: 'https://www.example.com/post?utm_source=twitter&fbclid=abc123&ref=share&id=42#section',
            options: [
              { id: 'stripTracking', label: 'Strip tracking params (utm_*, fbclid, gclid…)', kind: 'toggle', value: true },
              { id: 'stripHash', label: 'Remove #fragment', kind: 'toggle', value: false },
              { id: 'stripWww', label: 'Strip www.', kind: 'toggle', value: false },
              { id: 'uppercaseParams', label: 'Uppercase param keys', kind: 'toggle', value: false },
            ],
            transform: (input, opts) => ({
              output: cleanUrl(input, {
                stripTracking: Boolean(opts.stripTracking),
                stripHash: Boolean(opts.stripHash),
                stripWww: Boolean(opts.stripWww),
                uppercaseParams: Boolean(opts.uppercaseParams),
              }),
            }),
          }}
        />
      );

    case 'utm-cleaner':
      return (
        <TextTransformTool
          outputFileName="no-utm-url.txt"
          spec={{
            inputLabel: 'URL with UTM parameters',
            outputLabel: 'URL without utm_* parameters',
            placeholder: 'https://example.com/page?utm_source=newsletter&id=9',
            sample: 'https://example.com/page?utm_source=newsletter&utm_medium=email&id=9',
            transform: (input) => ({ output: cleanUtm(input) }),
          }}
        />
      );

    case 'url-parser':
      return <UrlParserView />;

    case 'query-string-parser':
      return <QueryParserView />;

    case 'query-string-builder':
      return <QueryBuilderView />;

    case 'utm-builder':
      return <UtmBuilderView />;

    case 'curl-converter':
    case 'curl-generator':
    case 'fetch-generator':
    case 'axios-generator':
    case 'httpie-generator':
    case 'http-client':
      return <HttpRequestSuiteView mode={mode} />;

    case 'http-status':
      return <HttpStatusView />;

    case 'http-headers-reference':
      return <HttpHeadersView />;

    case 'user-agent':
      return <UserAgentView />;

    case 'subnet-calculator':
    case 'cidr-splitter':
      return <CidrView mode={mode} />;

    case 'ip-range-to-cidr':
      return <IpRangeCidrView />;

    case 'ip-converter':
      return <IpConverterView />;

    case 'ipv6-calculator':
      return <Ipv6View />;

    case 'chmod-calculator':
      return <ChmodView />;

    case 'cron-helper':
      return <CronHelperView />;

    case 'semver-parser':
    case 'semver-calculator':
      return <SemverView mode={mode} />;

    case 'timestamp-converter':
    case 'unix-timestamp':
      return <TimestampView />;

    case 'conventional-commit':
      return <ConventionalCommitView />;

    case 'git-branch-name':
      return <GitBranchView />;

    case 'gitignore-generator':
      return <GitignoreView />;

    case 'git-commands':
      return <GitCommandsView />;

    case 'github-url-parser':
      return <GithubUrlView />;
  }
};

const UrlParserView: React.FC = () => {
  const [url, setUrl] = useState('https://user@api.example.com:8443/v1/items?page=2&sort=desc#top');
  const parsed = useMemo(() => {
    try {
      return { data: parseUrl(url), error: '' };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid URL' };
    }
  }, [url]);

  return (
    <div className="space-y-4">
      <Panel title="URL input">
        <TextField label="URL" value={url} onChange={setUrl} mono />
      </Panel>
      {parsed.error && <ErrorCallout message={parsed.error} />}
      {parsed.data && (
        <>
          <StatGrid
            items={[
              { label: 'Protocol', value: parsed.data.protocol || '—' },
              { label: 'Hostname', value: parsed.data.hostname || '—' },
              { label: 'Port', value: parsed.data.port || '(default)' },
              { label: 'Pathname', value: parsed.data.pathname || '/' },
              { label: 'Hash', value: parsed.data.hash || '—' },
              { label: 'Query params', value: String(parsed.data.params.length) },
            ]}
          />
          {parsed.data.params.length > 0 && (
            <Panel title="Query parameters">
              <div className="divide-y divide-[var(--border-subtle)] text-xs font-mono">
                {parsed.data.params.map(([k, v], i) => (
                  <div key={i} className="flex justify-between gap-4 py-1.5">
                    <span className="font-semibold text-[var(--accent)]">{k}</span>
                    <span className="truncate text-[var(--text-primary)]">{v}</span>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
};

const QueryParserView: React.FC = () => {
  const [raw, setRaw] = useState('?q=local+kit&tag=pdf&tag=files&page=2');
  const rows = useMemo(() => parseQueryString(raw), [raw]);
  const json = useMemo(() => JSON.stringify(rows, null, 2), [rows]);

  return (
    <div className="space-y-4">
      <Panel title="Query string or full URL">
        <TextField label="Input" value={raw} onChange={setRaw} mono />
      </Panel>
      <Panel title={`Parsed parameters (${rows.length})`} actions={<CopyButton text={json} />}>
        {rows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No query parameters found.</p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] text-xs font-mono">
            {rows.map((r, i) => (
              <div key={i} className="flex justify-between gap-4 py-1.5">
                <span className="font-semibold text-[var(--accent)]">{r.key}</span>
                <span>{r.decoded}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};

const QueryBuilderView: React.FC = () => {
  const [baseUrl, setBaseUrl] = useState('https://example.com/search');
  const [pairsText, setPairsText] = useState('q=local kit\nstage=3\noffline=true');

  const built = useMemo(() => {
    const pairs = pairsText
      .split(/\r?\n/)
      .map((line) => {
        const idx = line.indexOf('=');
        if (idx <= 0) return null;
        return { key: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      })
      .filter((p): p is { key: string; value: string } => Boolean(p && p.key));
    const qs = buildQueryString(pairs);
    const sep = baseUrl.includes('?') ? '&' : '?';
    return qs ? `${baseUrl.trim()}${sep}${qs}` : baseUrl.trim();
  }, [baseUrl, pairsText]);

  return (
    <div className="space-y-4">
      <Panel title="Base URL & key=value lines">
        <div className="space-y-3">
          <TextField label="Base URL" value={baseUrl} onChange={setBaseUrl} mono />
          <Field label="Parameters (key=value per line)">
            <textarea value={pairsText} onChange={(e) => setPairsText(e.target.value)} rows={5} className={INPUT_CLASS} />
          </Field>
        </div>
      </Panel>
      <Panel title="Encoded URL" actions={<CopyButton text={built} />}>
        <CodeBlock code={built} />
      </Panel>
    </div>
  );
};

const UtmBuilderView: React.FC = () => {
  const [base, setBase] = useState('https://varun2616.github.io/local-kit/');
  const [source, setSource] = useState('github');
  const [medium, setMedium] = useState('readme');
  const [campaign, setCampaign] = useState('launch');
  const [term, setTerm] = useState('');
  const [content, setContent] = useState('');

  const result = useMemo(() => {
    try {
      return {
        url: buildUtmUrl(base, { source, medium, campaign, term, content }),
        error: '',
      };
    } catch (e) {
      return { url: '', error: e instanceof Error ? e.message : 'Invalid URL' };
    }
  }, [base, source, medium, campaign, term, content]);

  return (
    <div className="space-y-4">
      <Panel title="UTM campaign parameters">
        <div className="space-y-3">
          <TextField label="Destination URL" value={base} onChange={setBase} mono />
          <Grid2>
            <TextField label="utm_source" value={source} onChange={setSource} />
            <TextField label="utm_medium" value={medium} onChange={setMedium} />
            <TextField label="utm_campaign" value={campaign} onChange={setCampaign} />
            <TextField label="utm_term (optional)" value={term} onChange={setTerm} />
            <TextField label="utm_content (optional)" value={content} onChange={setContent} />
          </Grid2>
        </div>
      </Panel>
      {result.error ? (
        <ErrorCallout message={result.error} />
      ) : (
        <Panel title="Tagged URL" actions={<CopyButton text={result.url} />}>
          <CodeBlock code={result.url} />
        </Panel>
      )}
    </div>
  );
};

const HttpRequestSuiteView: React.FC<{
  mode: 'curl-converter' | 'curl-generator' | 'fetch-generator' | 'axios-generator' | 'httpie-generator' | 'http-client';
}> = ({ mode }) => {
  const [curlInput, setCurlInput] = useState(
    `curl -X POST 'https://api.example.com/v1/items' -H 'Content-Type: application/json' -H 'Authorization: Bearer token123' -d '{"name":"LocalKit","offline":true}'`
  );
  const [target, setTarget] = useState<'fetch' | 'axios' | 'httpie'>(
    mode === 'axios-generator' ? 'axios' : mode === 'httpie-generator' ? 'httpie' : 'fetch'
  );
  const [method, setMethod] = useState('POST');
  const [url, setUrl] = useState('https://api.example.com/v1/items');
  const [headersRaw, setHeadersRaw] = useState('Content-Type: application/json\nAccept: application/json');
  const [body, setBody] = useState('{\n  "name": "LocalKit",\n  "offline": true\n}');

  const builtCurl = useMemo(() => {
    const headerFlags = headersRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((h) => `-H '${h.replace(/'/g, "'\\''")}'`)
      .join(' ');
    const bodyFlag = method !== 'GET' && body.trim() ? `-d '${body.trim().replace(/'/g, "'\\''")}'` : '';
    return ['curl', `-X ${method}`, `'${url.trim()}'`, headerFlags, bodyFlag].filter(Boolean).join(' ');
  }, [method, url, headersRaw, body]);

  const activeCurl = mode === 'curl-converter' ? curlInput : builtCurl;

  const converted = useMemo(() => {
    try {
      const fetchCode = curlToFetch(activeCurl);
      const axiosCode = curlToAxios(activeCurl);
      const httpieCode = curlToHttpie(activeCurl);
      const parsedHeaders = headersRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const wire = `${method} ${url.trim()} HTTP/1.1\n${parsedHeaders.join('\n')}${body.trim() && method !== 'GET' ? `\n\n${body.trim()}` : ''}`;
      return {
        fetchCode,
        axiosCode,
        httpieCode,
        curl: activeCurl,
        wire,
        error: '',
      };
    } catch (e) {
      return {
        fetchCode: '',
        axiosCode: '',
        httpieCode: '',
        curl: activeCurl,
        wire: '',
        error: e instanceof Error ? e.message : 'Unable to parse request.',
      };
    }
  }, [activeCurl, body, headersRaw, method, url]);

  const displayedCode =
    mode === 'curl-generator'
      ? converted.curl
      : mode === 'http-client'
        ? converted.wire
        : target === 'axios'
          ? converted.axiosCode
          : target === 'httpie'
            ? converted.httpieCode
            : converted.fetchCode;

  return (
    <div className="space-y-4">
      {mode === 'http-client' && (
        <Callout tone="info">
          LocalKit runs 100% offline with zero outbound requests. This HTTP workbench builds, validates, and exports raw HTTP/1.1 wire payloads, cURL, Fetch, Axios, and HTTPie snippets locally.
        </Callout>
      )}

      {mode === 'curl-converter' ? (
        <Panel title="cURL command">
          <textarea value={curlInput} onChange={(e) => setCurlInput(e.target.value)} rows={5} className={INPUT_CLASS} />
          <div className="mt-3">
            <Segmented
              value={target}
              onChange={setTarget}
              options={[
                { id: 'fetch', label: 'Fetch API' },
                { id: 'axios', label: 'Axios' },
                { id: 'httpie', label: 'HTTPie' },
              ]}
            />
          </div>
        </Panel>
      ) : (
        <Panel title="Request builder">
          <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <SelectField
              label="Method"
              value={method}
              onChange={setMethod}
              options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].map((m) => ({ id: m, label: m }))}
            />
            <TextField label="URL" value={url} onChange={setUrl} mono />
          </div>
          <Grid2 className="mt-3">
            <Field label="Headers (Key: Value per line)">
              <textarea value={headersRaw} onChange={(e) => setHeadersRaw(e.target.value)} rows={5} className={INPUT_CLASS} />
            </Field>
            <Field label="Body">
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} className={INPUT_CLASS} />
            </Field>
          </Grid2>
        </Panel>
      )}

      {converted.error ? (
        <ErrorCallout message={converted.error} />
      ) : (
        <Panel
          title={
            mode === 'curl-generator'
              ? 'Generated cURL'
              : mode === 'http-client'
                ? 'Raw HTTP/1.1 wire preview'
                : `Generated ${target} snippet`
          }
          actions={<CopyButton text={displayedCode} />}
        >
          <CodeBlock code={displayedCode} />
        </Panel>
      )}
    </div>
  );
};

const HttpStatusView: React.FC = () => {
  const [code, setCode] = useState(429);
  const info = useMemo(() => httpStatusLookup(code), [code]);

  return (
    <div className="space-y-4">
      <Panel title="Status code lookup">
        <NumberField label="HTTP Status Code" value={code} onChange={setCode} min={100} max={599} />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {HTTP_STATUS_SAMPLE_CODES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCode(c)}
              className={[
                'rounded border px-2 py-0.5 font-mono text-[11px]',
                code === c
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
              ].join(' ')}
            >
              {c}
            </button>
          ))}
        </div>
      </Panel>
      {info ? (
        <Panel title={`${info.code} ${info.name}`} description={info.category}>
          <p className="text-xs text-[var(--text-secondary)]">{info.description}</p>
        </Panel>
      ) : (
        <ErrorCallout message={`HTTP status ${code} is not in the standard RFC table.`} />
      )}
    </div>
  );
};

const HttpHeadersView: React.FC = () => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HTTP_HEADERS_REF.filter(
      (h) => !q || h.name.toLowerCase().includes(q) || h.description.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <Panel title="HTTP Headers Reference">
      <TextField label="Filter headers" value={query} onChange={setQuery} placeholder="Authorization, Cache-Control, CSP…" />
      <div className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
        {filtered.map((h) => (
          <div key={h.name} className="py-2.5 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[var(--accent)]">{h.name}</span>
              <span className="rounded bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                {h.scope}
              </span>
            </div>
            <p className="text-[var(--text-secondary)]">{h.description}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
};

const UserAgentView: React.FC = () => {
  const [ua, setUa] = useState(() => (typeof navigator !== 'undefined' ? navigator.userAgent : 'Mozilla/5.0'));
  const parsed = useMemo(() => parseUserAgent(ua), [ua]);

  return (
    <div className="space-y-4">
      <Panel title="User-Agent string">
        <textarea value={ua} onChange={(e) => setUa(e.target.value)} rows={3} className={INPUT_CLASS} />
      </Panel>
      <StatGrid
        items={[
          { label: 'Browser', value: `${parsed.browser} ${parsed.version}`.trim() },
          { label: 'Engine', value: parsed.engine },
          { label: 'OS', value: `${parsed.os} ${parsed.osVersion}`.trim() },
          { label: 'Device', value: parsed.device },
          { label: 'Mobile', value: parsed.isMobile ? 'Yes' : 'No' },
          { label: 'Bot', value: parsed.isBot ? 'Yes' : 'No' },
        ]}
      />
    </div>
  );
};

const CidrView: React.FC<{ mode: 'subnet-calculator' | 'cidr-splitter' }> = ({ mode }) => {
  const [cidr, setCidr] = useState('192.168.1.0/24');
  const [newPrefix, setNewPrefix] = useState(26);

  const info = useMemo(() => {
    try {
      const parsed = parseCidr(cidr);
      const splits = mode === 'cidr-splitter' ? splitCidr(cidr, newPrefix) : [];
      return { parsed, splits, error: '' };
    } catch (e) {
      return { parsed: null, splits: [], error: e instanceof Error ? e.message : 'Invalid CIDR' };
    }
  }, [cidr, newPrefix, mode]);

  return (
    <div className="space-y-4">
      <Panel title="CIDR block">
        <Grid2>
          <TextField label="IPv4 CIDR" value={cidr} onChange={setCidr} mono />
          {mode === 'cidr-splitter' && (
            <NumberField label="Target subnet prefix" value={newPrefix} onChange={setNewPrefix} min={1} max={32} />
          )}
        </Grid2>
      </Panel>
      {info.error && <ErrorCallout message={info.error} />}
      {info.parsed && (
        <StatGrid
          items={[
            { label: 'Network', value: info.parsed.network },
            { label: 'Broadcast', value: info.parsed.broadcast },
            { label: 'Netmask', value: info.parsed.netmask },
            { label: 'Host range', value: `${info.parsed.firstHost} – ${info.parsed.lastHost}` },
            { label: 'Usable hosts', value: String(info.parsed.usableHosts) },
            { label: 'Class / Scope', value: `${info.parsed.ipClass} · ${info.parsed.isPrivate ? 'Private' : 'Public'}` },
          ]}
        />
      )}
      {mode === 'cidr-splitter' && info.splits.length > 0 && (
        <Panel title={`Subnets (${info.splits.length})`} actions={<CopyButton text={info.splits.join('\n')} />}>
          <CodeBlock code={info.splits.join('\n')} />
        </Panel>
      )}
    </div>
  );
};

const IpRangeCidrView: React.FC = () => {
  const [startIp, setStartIp] = useState('10.0.0.0');
  const [endIp, setEndIp] = useState('10.0.0.255');

  const res = useMemo(() => {
    try {
      return { cidrs: ipRangeToCidrs(startIp, endIp), error: '' };
    } catch (e) {
      return { cidrs: [], error: e instanceof Error ? e.message : 'Invalid IP range' };
    }
  }, [startIp, endIp]);

  return (
    <div className="space-y-4">
      <Panel title="IPv4 range">
        <Grid2>
          <TextField label="Start IP" value={startIp} onChange={setStartIp} mono />
          <TextField label="End IP" value={endIp} onChange={setEndIp} mono />
        </Grid2>
      </Panel>
      {res.error ? (
        <ErrorCallout message={res.error} />
      ) : (
        <Panel title={`CIDR blocks (${res.cidrs.length})`} actions={<CopyButton text={res.cidrs.join('\n')} />}>
          <CodeBlock code={res.cidrs.join('\n')} />
        </Panel>
      )}
    </div>
  );
};

const IpConverterView: React.FC = () => {
  const [ip, setIp] = useState('192.168.1.1');
  const res = useMemo(() => {
    try {
      return { data: convertIp(ip), error: '' };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid IPv4' };
    }
  }, [ip]);

  return (
    <div className="space-y-4">
      <Panel title="IPv4 address">
        <TextField label="Address (dotted, decimal, or hex)" value={ip} onChange={setIp} mono />
      </Panel>
      {res.error && <ErrorCallout message={res.error} />}
      {res.data && (
        <StatGrid
          items={[
            { label: 'Decimal (uint32)', value: String(res.data.decimal) },
            { label: 'Hexadecimal', value: `0x${res.data.hex}` },
            { label: 'IPv4-mapped IPv6', value: res.data.ipv4Mapped ?? '—' },
            { label: 'Binary', value: res.data.binary },
          ]}
        />
      )}
    </div>
  );
};

const Ipv6View: React.FC = () => {
  const [addr, setAddr] = useState('2001:db8::1/64');
  const res = useMemo(() => {
    try {
      return { data: parseIpv6(addr), error: '' };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid IPv6' };
    }
  }, [addr]);

  return (
    <div className="space-y-4">
      <Panel title="IPv6 address / prefix">
        <TextField label="IPv6" value={addr} onChange={setAddr} mono />
      </Panel>
      {res.error && <ErrorCallout message={res.error} />}
      {res.data && (
        <StatGrid
          items={[
            { label: 'Compressed', value: res.data.compressed },
            { label: 'Expanded', value: res.data.expanded },
            { label: 'Prefix', value: `/${res.data.prefix}` },
            { label: 'Network', value: res.data.network },
            { label: 'Interface ID', value: res.data.interfaceId },
          ]}
        />
      )}
    </div>
  );
};

const ChmodView: React.FC = () => {
  const [octal, setOctal] = useState('755');
  const [symbolic, setSymbolic] = useState('rwxr-xr-x');
  const [error, setError] = useState('');

  const updateOctal = (val: string) => {
    setOctal(val);
    try {
      setSymbolic(octalToChmod(val));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid octal mode');
    }
  };

  const updateSymbolic = (val: string) => {
    setSymbolic(val);
    try {
      setOctal(chmodToOctal(val));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid symbolic mode');
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="POSIX file permissions">
        <Grid2>
          <TextField label="Octal (e.g. 755 or 0644)" value={octal} onChange={updateOctal} mono />
          <TextField label="Symbolic (e.g. rwxr-xr-x)" value={symbolic} onChange={updateSymbolic} mono />
        </Grid2>
      </Panel>
      {error && <ErrorCallout message={error} />}
      <Panel title="Command">
        <CodeBlock code={`chmod ${octal.trim() || '755'} <file>`} />
      </Panel>
    </div>
  );
};

const CronHelperView: React.FC = () => {
  const [expr, setExpr] = useState('0 */6 * * 1-5');
  const res = useMemo(() => explainCron(expr), [expr]);

  return (
    <div className="space-y-4">
      <Panel title="5-field cron expression">
        <TextField label="Cron expression (min hour dom month dow)" value={expr} onChange={setExpr} mono />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['* * * * *', '*/15 * * * *', '0 9 * * 1-5', '0 0 1 * *'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setExpr(preset)}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px]"
            >
              {preset}
            </button>
          ))}
        </div>
      </Panel>
      {!res.valid ? (
        <ErrorCallout message={res.error ?? 'Invalid cron expression'} />
      ) : (
        <>
          <Panel title="Schedule summary">
            <p className="text-sm font-medium text-[var(--text-primary)]">{res.description}</p>
          </Panel>
          <Panel title="Next 5 runs">
            <CodeBlock code={res.next.join('\n')} />
          </Panel>
        </>
      )}
    </div>
  );
};

const SemverView: React.FC<{ mode: 'semver-parser' | 'semver-calculator' }> = ({ mode }) => {
  const [version, setVersion] = useState('1.4.2-beta.1');
  const [compareWith, setCompareWith] = useState('1.4.2');
  const [range, setRange] = useState('^1.2.0');

  const parsed = useMemo(() => parseSemver(version), [version]);

  const bumped = useMemo(() => {
    if (!parsed) return null;
    try {
      return {
        patch: nextSemver(version, 'patch'),
        minor: nextSemver(version, 'minor'),
        major: nextSemver(version, 'major'),
        cmp: compareSemver(version, compareWith),
        matches: satisfiesSemver(version, range),
      };
    } catch {
      return null;
    }
  }, [version, compareWith, range, parsed]);

  return (
    <div className="space-y-4">
      <Panel title="Semantic version">
        <Grid2>
          <TextField label="Version" value={version} onChange={setVersion} mono />
          {mode === 'semver-calculator' && (
            <>
              <TextField label="Compare against" value={compareWith} onChange={setCompareWith} mono />
              <TextField label="Range check (e.g. ^1.2.0)" value={range} onChange={setRange} mono />
            </>
          )}
        </Grid2>
      </Panel>
      {!parsed ? (
        <ErrorCallout message="Not a valid SemVer 2.0.0 string." />
      ) : (
        <StatGrid
          items={[
            { label: 'Major', value: String(parsed.major) },
            { label: 'Minor', value: String(parsed.minor) },
            { label: 'Patch', value: String(parsed.patch) },
            { label: 'Prerelease', value: parsed.prerelease.join('.') || '—' },
            ...(bumped && mode === 'semver-calculator'
              ? [
                  { label: 'Next patch', value: bumped.patch },
                  { label: 'Next minor', value: bumped.minor },
                  { label: 'Next major', value: bumped.major },
                  { label: 'Satisfies range', value: bumped.matches ? 'Yes' : 'No' },
                  {
                    label: `vs ${compareWith}`,
                    value: bumped.cmp === 0 ? 'Equal' : bumped.cmp > 0 ? 'Newer' : 'Older',
                  },
                ]
              : []),
          ]}
        />
      )}
    </div>
  );
};

const TimestampView: React.FC = () => {
  const [unixInput, setUnixInput] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState<'s' | 'ms'>('s');
  const [isoInput, setIsoInput] = useState(() => new Date().toISOString());

  const fromUnix = useMemo(() => {
    try {
      return { data: unixToDate(unixInput, unit), error: '' };
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Invalid timestamp' };
    }
  }, [unixInput, unit]);

  const fromDate = useMemo(() => {
    const d = new Date(isoInput);
    if (Number.isNaN(d.getTime())) return null;
    return dateToUnix(d);
  }, [isoInput]);

  return (
    <div className="space-y-4">
      <Panel title="Unix epoch → Human date">
        <Grid2>
          <TextField label="Timestamp" value={unixInput} onChange={setUnixInput} mono />
          <div className="flex items-end">
            <Segmented
              value={unit}
              onChange={setUnit}
              options={[
                { id: 's', label: 'Seconds' },
                { id: 'ms', label: 'Milliseconds' },
              ]}
            />
          </div>
        </Grid2>
        {fromUnix.error ? (
          <div className="mt-3">
            <ErrorCallout message={fromUnix.error} />
          </div>
        ) : (
          fromUnix.data && (
            <div className="mt-3">
              <StatGrid
                items={[
                  { label: 'ISO-8601', value: fromUnix.data.iso },
                  { label: 'UTC', value: fromUnix.data.utc },
                  { label: 'Local', value: fromUnix.data.local },
                  { label: 'Relative', value: fromUnix.data.relative },
                ]}
              />
            </div>
          )
        )}
      </Panel>

      <Panel title="Date string → Unix epoch">
        <TextField label="ISO / Date string" value={isoInput} onChange={setIsoInput} mono />
        {fromDate && (
          <div className="mt-3">
            <StatGrid
              items={[
                { label: 'Seconds', value: String(fromDate.seconds) },
                { label: 'Milliseconds', value: String(fromDate.milliseconds) },
              ]}
            />
          </div>
        )}
      </Panel>
    </div>
  );
};

const ConventionalCommitView: React.FC = () => {
  const [type, setType] = useState('feat');
  const [scope, setScope] = useState('pdf');
  const [subject, setSubject] = useState('add lossless metadata stripper');
  const [body, setBody] = useState('');
  const [breaking, setBreaking] = useState(false);

  const commitMsg = useMemo(
    () => conventionalCommit(type, scope, subject, body, breaking),
    [type, scope, subject, body, breaking]
  );

  return (
    <div className="space-y-4">
      <Panel title="Commit details">
        <Grid2>
          <SelectField
            label="Type"
            value={type}
            onChange={setType}
            options={['feat', 'fix', 'docs', 'refactor', 'perf', 'test', 'build', 'ci', 'chore'].map((t) => ({
              id: t,
              label: t,
            }))}
          />
          <TextField label="Scope (optional)" value={scope} onChange={setScope} />
        </Grid2>
        <div className="mt-3 space-y-3">
          <TextField label="Subject" value={subject} onChange={setSubject} />
          <Field label="Body (optional)">
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={INPUT_CLASS} />
          </Field>
          <Toggle label="Breaking change (!)" checked={breaking} onChange={setBreaking} />
        </div>
      </Panel>
      <Panel title="Commit message" actions={<CopyButton text={commitMsg} />}>
        <CodeBlock code={commitMsg} />
      </Panel>
    </div>
  );
};

const GitBranchView: React.FC = () => {
  const [title, setTitle] = useState('Fix PDF encryption with non-ASCII passwords #142');
  const [prefix, setPrefix] = useState('fix');
  const branch = useMemo(() => gitBranchName(title, prefix), [title, prefix]);

  return (
    <div className="space-y-4">
      <Panel title="Issue or task title">
        <Grid2>
          <SelectField
            label="Prefix"
            value={prefix}
            onChange={setPrefix}
            options={['feat', 'fix', 'chore', 'docs', 'refactor', 'hotfix'].map((p) => ({ id: p, label: p }))}
          />
          <TextField label="Task description" value={title} onChange={setTitle} />
        </Grid2>
      </Panel>
      <Panel title="Branch name" actions={<CopyButton text={`git checkout -b ${branch}`} />}>
        <CodeBlock code={branch} />
      </Panel>
    </div>
  );
};

const GitignoreView: React.FC = () => {
  const stacks = ['node', 'react', 'vue', 'python', 'go', 'rust', 'java', 'macos', 'windows', 'vscode', 'jetbrains'];
  const [stack, setStack] = useState('node');
  const tpl = useMemo(() => gitignoreTemplate(stack), [stack]);

  return (
    <div className="space-y-4">
      <Panel title="Stack template">
        <Segmented value={stack} onChange={setStack} options={stacks.map((s) => ({ id: s, label: s }))} />
      </Panel>
      <Panel title={`.gitignore (${stack})`} actions={<CopyButton text={tpl} />}>
        <CodeBlock code={tpl} maxHeight={350} />
      </Panel>
    </div>
  );
};

const GitCommandsView: React.FC = () => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GIT_CHEATSHEET.filter(
      (g) => !q || g.command.toLowerCase().includes(q) || g.summary.toLowerCase().includes(q) || g.category.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <Panel title="Git Command Reference">
      <TextField label="Search commands" value={query} onChange={setQuery} placeholder="rebase, stash, restore…" />
      <div className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
        {filtered.map((item) => (
          <div key={item.command} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div>
              <code className="font-mono font-semibold text-[var(--accent)]">{item.command}</code>
              <p className="mt-0.5 text-[var(--text-secondary)]">{item.summary}</p>
            </div>
            <CopyButton text={item.command} />
          </div>
        ))}
      </div>
    </Panel>
  );
};

const GithubUrlView: React.FC = () => {
  const [url, setUrl] = useState('https://github.com/Varun2616/local-kit/blob/main/src/App.tsx');
  const parsed = useMemo(() => parseGithubUrl(url), [url]);

  return (
    <div className="space-y-4">
      <Panel title="GitHub URL or SSH remote">
        <TextField label="URL" value={url} onChange={setUrl} mono />
      </Panel>
      {!parsed ? (
        <ErrorCallout message="Enter a valid github.com URL or git@github.com:owner/repo.git remote." />
      ) : (
        <StatGrid
          items={[
            { label: 'Owner', value: parsed.owner },
            { label: 'Repository', value: parsed.repo },
            { label: 'Resource type', value: parsed.type },
            { label: 'Ref / Branch', value: parsed.ref ?? '—' },
            { label: 'Path', value: parsed.path ?? '—' },
            { label: 'Number', value: parsed.number ? `#${parsed.number}` : '—' },
          ]}
        />
      )}
    </div>
  );
};
