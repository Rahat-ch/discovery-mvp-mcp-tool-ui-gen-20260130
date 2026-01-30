'use client';

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useMemo, useState } from 'react';

type JsonSchema = any;

type McpTool = {
  name: string;
  description?: string;
  inputSchema?: JsonSchema;
};

type ParseResult =
  | { ok: true; tools: McpTool[]; raw: any }
  | { ok: false; error: string };

function safeJsonParse(text: string): ParseResult {
  if (!text.trim()) return { ok: true, tools: [], raw: null };
  try {
    const raw = JSON.parse(text);
    const tools = Array.isArray(raw) ? raw : raw?.tools;
    if (!Array.isArray(tools)) {
      return {
        ok: false,
        error:
          'Expected an array of tools, or an object like { "tools": [...] }. Paste the MCP listTools JSON and try again.',
      };
    }
    const normalized: McpTool[] = tools
      .map((t: any) => ({
        name: String(t?.name ?? ''),
        description: typeof t?.description === 'string' ? t.description : undefined,
        inputSchema: t?.inputSchema,
      }))
      .filter((t: McpTool) => t.name);

    if (normalized.length === 0 && tools.length > 0) {
      return { ok: false, error: 'No valid tools found (missing tool.name).'};
    }

    return { ok: true, tools: normalized, raw };
  } catch (e: any) {
    return { ok: false, error: `Invalid JSON: ${e?.message ?? String(e)}` };
  }
}

function isObjectSchema(schema: any): schema is { type?: string; properties?: any; required?: string[] } {
  return schema && typeof schema === 'object' && (schema.type === 'object' || schema.properties);
}

function schemaProperties(schema: any): Record<string, any> {
  if (!isObjectSchema(schema)) return {};
  const props = schema.properties;
  return props && typeof props === 'object' ? props : {};
}

function schemaRequired(schema: any): Set<string> {
  if (!isObjectSchema(schema)) return new Set();
  const req = Array.isArray(schema.required) ? schema.required : [];
  return new Set(req.filter((x) => typeof x === 'string'));
}

function pretty(obj: any) {
  return JSON.stringify(obj, null, 2);
}

function inferDefaultForSchema(schema: any) {
  if (!schema || typeof schema !== 'object') return undefined;
  if (schema.default !== undefined) return schema.default;
  if (schema.enum && Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  switch (schema.type) {
    case 'string':
      return '';
    case 'number':
    case 'integer':
      return 0;
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'object':
      return {};
    default:
      return undefined;
  }
}

function InputField({
  name,
  schema,
  required,
  value,
  onChange,
}: {
  name: string;
  schema: any;
  required: boolean;
  value: any;
  onChange: (v: any) => void;
}) {
  const type = schema?.type;
  const title = schema?.title ?? name;
  const desc = schema?.description;

  const label = (
    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
      <span style={{ fontWeight: 600 }}>{title}</span>
      {required ? <span style={{ fontSize: 12, color: '#b91c1c' }}>(required)</span> : null}
    </div>
  );

  if (schema?.enum && Array.isArray(schema.enum)) {
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        {label}
        {desc ? <div style={{ fontSize: 12, opacity: 0.75 }}>{desc}</div> : null}
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8 }}
        >
          {schema.enum.map((opt: any) => (
            <option key={String(opt)} value={String(opt)}>
              {String(opt)}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (type === 'boolean') {
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        {label}
        {desc ? <div style={{ fontSize: 12, opacity: 0.75 }}>{desc}</div> : null}
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          <span style={{ fontSize: 13, opacity: 0.8 }}>true/false</span>
        </label>
      </div>
    );
  }

  if (type === 'number' || type === 'integer') {
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        {label}
        {desc ? <div style={{ fontSize: 12, opacity: 0.75 }}>{desc}</div> : null}
        <input
          type="number"
          value={value ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '') return onChange(undefined);
            const n = type === 'integer' ? parseInt(v, 10) : parseFloat(v);
            onChange(Number.isFinite(n) ? n : undefined);
          }}
          style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8 }}
        />
      </div>
    );
  }

  if (type === 'array' && schema?.items?.type === 'string') {
    const text = Array.isArray(value) ? value.join('\n') : '';
    return (
      <div style={{ display: 'grid', gap: 6 }}>
        {label}
        {desc ? <div style={{ fontSize: 12, opacity: 0.75 }}>{desc}</div> : null}
        <textarea
          value={text}
          onChange={(e) => {
            const lines = e.target.value
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean);
            onChange(lines);
          }}
          placeholder="One value per line"
          rows={4}
          style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' }}
        />
      </div>
    );
  }

  // fallback: string
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {label}
      {desc ? <div style={{ fontSize: 12, opacity: 0.75 }}>{desc}</div> : null}
      <input
        type="text"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        style={{ padding: 8, border: '1px solid #e5e7eb', borderRadius: 8 }}
      />
    </div>
  );
}

function ToolCard({ tool }: { tool: McpTool }) {
  const props = schemaProperties(tool.inputSchema);
  const required = schemaRequired(tool.inputSchema);
  const [args, setArgs] = useState<Record<string, any>>(() => {
    const initial: Record<string, any> = {};
    for (const key of Object.keys(props)) {
      const def = inferDefaultForSchema(props[key]);
      if (def !== undefined) initial[key] = def;
    }
    return initial;
  });
  const [submitted, setSubmitted] = useState<any>(null);

  const tsSnippet = useMemo(() => {
    const a = submitted ?? args;
    return `// Pseudo-code: use your MCP client implementation\nconst toolName = ${JSON.stringify(tool.name)};\nconst args = ${pretty(a)};\n\n// Example shape\n// await client.callTool({ name: toolName, arguments: args });\n\nconst result = await client.callTool({\n  name: toolName,\n  arguments: args,\n});\nconsole.log(result);\n`;
  }, [tool.name, args, submitted]);

  const rpcSnippet = useMemo(() => {
    const a = submitted ?? args;
    return pretty({
      jsonrpc: '2.0',
      id: '1',
      method: 'tools/call',
      params: { name: tool.name, arguments: a },
    });
  }, [tool.name, args, submitted]);

  const fieldKeys = Object.keys(props);

  return (
    <details open style={{ border: '1px solid #e5e7eb', borderRadius: 12, padding: 12, background: '#fff' }}>
      <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{tool.name}</div>
            {tool.description ? <div style={{ fontSize: 13, opacity: 0.8 }}>{tool.description}</div> : null}
          </div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>click to collapse</div>
        </div>
      </summary>

      <div style={{ height: 10 }} />

      {fieldKeys.length === 0 ? (
        <div style={{ fontSize: 13, opacity: 0.8 }}>
          No input schema (or unsupported schema). This tool likely takes no arguments.
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // Remove undefined / empty optional strings for cleaner output
            const cleaned: Record<string, any> = {};
            for (const k of fieldKeys) {
              const v = args[k];
              if (v === undefined) continue;
              if (typeof v === 'string' && v === '' && !required.has(k)) continue;
              cleaned[k] = v;
            }
            setSubmitted(cleaned);
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          {fieldKeys.map((k) => (
            <InputField
              key={k}
              name={k}
              schema={props[k]}
              required={required.has(k)}
              value={args[k]}
              onChange={(v) => setArgs((prev) => ({ ...prev, [k]: v }))}
            />
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="submit"
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid #111827',
                background: '#111827',
                color: '#fff',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Generate args JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setArgs(() => {
                  const initial: Record<string, any> = {};
                  for (const key of Object.keys(props)) {
                    const def = inferDefaultForSchema(props[key]);
                    if (def !== undefined) initial[key] = def;
                  }
                  return initial;
                });
              }}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid #e5e7eb',
                background: '#fff',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Reset
            </button>
          </div>
        </form>
      )}

      <div style={{ height: 12 }} />

      <div style={{ display: 'grid', gap: 12 }}>
        <div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Arguments JSON</div>
          <pre style={{ padding: 12, background: '#0b1020', color: '#e5e7eb', borderRadius: 12, overflowX: 'auto' }}>
            {pretty(submitted ?? (fieldKeys.length ? args : {}))}
          </pre>
        </div>

        <div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>TypeScript snippet</div>
          <pre style={{ padding: 12, background: '#0b1020', color: '#e5e7eb', borderRadius: 12, overflowX: 'auto' }}>
            {tsSnippet}
          </pre>
        </div>

        <div>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>JSON-RPC payload</div>
          <pre style={{ padding: 12, background: '#0b1020', color: '#e5e7eb', borderRadius: 12, overflowX: 'auto' }}>
            {rpcSnippet}
          </pre>
        </div>
      </div>
    </details>
  );
}

export default function Home() {
  const [text, setText] = useState<string>(() => {
    const sample = {
      tools: [
        {
          name: 'summarize_url',
          description: 'Fetch a URL and summarize it in bullet points.',
          inputSchema: {
            type: 'object',
            required: ['url'],
            properties: {
              url: { type: 'string', description: 'URL to summarize (https://...)' },
              maxBullets: { type: 'integer', description: 'Max bullet points', default: 7 },
              tone: { type: 'string', enum: ['neutral', 'friendly', 'formal'], default: 'neutral' },
              includeQuotes: { type: 'boolean', default: false },
              tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags (one per line)' },
            },
          },
        },
      ],
    };
    return JSON.stringify(sample, null, 2);
  });

  const parsed = useMemo(() => safeJsonParse(text), [text]);

  return (
    <main style={{ padding: 24, maxWidth: 980, margin: '0 auto', display: 'grid', gap: 18 }}>
      <header style={{ display: 'grid', gap: 8 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>MCP Tool UI Generator</h1>
        <p style={{ margin: 0, opacity: 0.8 }}>
          Paste an MCP <code>tools/list</code> result (or <code>listTools</code> response) JSON. This app will generate a quick UI
          to fill in tool arguments and show call payload snippets.
        </p>
      </header>

      <section style={{ display: 'grid', gap: 8 }}>
        <div style={{ fontWeight: 700 }}>Paste listTools JSON</div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          spellCheck={false}
          style={{
            width: '100%',
            padding: 12,
            border: '1px solid #e5e7eb',
            borderRadius: 12,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: 13,
          }}
        />
        {!parsed.ok ? (
          <div style={{ padding: 12, border: '1px solid #fecaca', background: '#fef2f2', color: '#991b1b', borderRadius: 12 }}>
            {parsed.error}
          </div>
        ) : null}
      </section>

      <section style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>Generated tools</div>
          <div style={{ fontSize: 12, opacity: 0.75 }}>Supported schema subset: object/properties, required, string/number/integer/boolean, enum, array[string]</div>
        </div>

        {parsed.ok && parsed.tools.length === 0 ? (
          <div style={{ fontSize: 13, opacity: 0.8 }}>Paste JSON above to see tools rendered here.</div>
        ) : null}

        {parsed.ok ? parsed.tools.map((t) => <ToolCard key={t.name} tool={t} />) : null}
      </section>

      <footer style={{ fontSize: 12, opacity: 0.7, paddingTop: 10 }}>
        No network calls. Nothing is sent anywhere — everything runs in your browser.
      </footer>
    </main>
  );
}
