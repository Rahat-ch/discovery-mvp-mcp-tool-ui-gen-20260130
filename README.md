# MCP Tool UI Generator

A tiny Next.js app that turns an MCP `tools/list` (aka `listTools`) JSON response into:

- A quick form UI for each tool’s `inputSchema`
- The resulting `arguments` JSON
- Copy/paste snippets for calling the tool (TypeScript pseudo-code + JSON-RPC payload)

## What it does

1. Paste JSON for either:
   - an array of tools, **or**
   - an object like `{ "tools": [...] }`
2. The app parses it and renders a collapsible card for each tool.
3. It generates a best-effort HTML form from a small JSON Schema subset.
4. Submitting the form shows:
   - `arguments` JSON
   - a TypeScript call snippet
   - a JSON-RPC payload example (`tools/call`)

## Supported schema subset

This MVP supports a practical subset of JSON Schema used in many MCP tool definitions:

- `type: "object"` + `properties`
- `required`
- property types: `string`, `number`, `integer`, `boolean`
- `enum` (renders a `<select>`)
- `array` of `string` (renders a textarea; one item per line)

Unsupported shapes will fall back gracefully (or show “no input schema”).

## How to run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

Build + start:

```bash
npm run build
npm run start
```

## Example input

Paste this into the app:

```json
{
  "tools": [
    {
      "name": "summarize_url",
      "description": "Fetch a URL and summarize it in bullet points.",
      "inputSchema": {
        "type": "object",
        "required": ["url"],
        "properties": {
          "url": { "type": "string", "description": "URL to summarize (https://...)" },
          "maxBullets": { "type": "integer", "description": "Max bullet points", "default": 7 },
          "tone": { "type": "string", "enum": ["neutral", "friendly", "formal"], "default": "neutral" },
          "includeQuotes": { "type": "boolean", "default": false },
          "tags": { "type": "array", "items": { "type": "string" }, "description": "Optional tags (one per line)" }
        }
      }
    }
  ]
}
```

## What’s next

- Add support for nested objects and arrays of objects
- Add “copy to clipboard” buttons
- Support `oneOf`/`anyOf` for richer schemas
- Allow exporting a generated React component
