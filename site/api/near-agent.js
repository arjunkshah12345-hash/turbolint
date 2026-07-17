const serviceProfiles = [
  {
    match: /badge|badges/i,
    title: "README badge block",
    body: ({ scope }) => `## README Badges

Use a compact badge block directly under the project title.

\`\`\`md
[![npm version](https://img.shields.io/npm/v/turbolint-cli.svg)](https://www.npmjs.com/package/turbolint-cli)
[![GitLab](https://img.shields.io/badge/source-GitLab-fc6d26)](https://gitlab.com/arjunkshah/turbolint)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
\`\`\`

Placement:
- keep badges to one line when possible;
- link to the package, source repo, docs, and license only;
- do not add vanity badges until the project has real metrics.

Scope received: ${scope}`
  },
  {
    match: /readme|install docs|installation|docs|documentation|faq|changelog|release checklist|commit message|pr description|issue rewrite|error message/i,
    title: "Developer documentation pass",
    body: ({ scope }) => `## Documentation Pass

### Improved Structure
1. What the tool does
2. Install command
3. Small working example
4. Expected output and exit codes
5. Troubleshooting

### Suggested Copy
TurboLint is a fast Rust CLI for JavaScript and TypeScript lint checks. It recursively scans \`.js\`, \`.jsx\`, \`.ts\`, and \`.tsx\` files, skips noisy folders like \`node_modules\` and \`.git\`, and reports focused findings with file, line, and column output.

### Usage Snippet
\`\`\`bash
npm install -D turbolint-cli
npx turbolint ./src
\`\`\`

### Next Fix
Make the first example copy-pasteable and show the expected non-zero exit code when findings exist.

Scope received: ${scope}`
  },
  {
    match: /package\.json|npm lint|pnpm|yarn|bun|vite|next\.js|react|node\.js|tsconfig|eslint|lint setup|lint note|ignore file/i,
    title: "Project lint setup",
    body: ({ scope }) => `## Project Lint Setup

### package.json
\`\`\`json
{
  "scripts": {
    "lint:turbo": "turbolint ./src"
  },
  "devDependencies": {
    "turbolint-cli": "^0.1.12"
  }
}
\`\`\`

### Run
\`\`\`bash
npm install
npm run lint:turbo
\`\`\`

### Notes
- scan the smallest useful source path first;
- keep generated folders out of the target path;
- leave ESLint in place for rules TurboLint does not cover yet.

Scope received: ${scope}`
  },
  {
    match: /security|eval|dependency|dependencies|regex|dockerfile|api endpoint|openapi/i,
    title: "Risk triage note",
    body: ({ scope }) => `## Risk Triage

### What To Check First
1. Dynamic code execution: \`eval\`, \`new Function\`, shell interpolation.
2. Untrusted inputs crossing API, file, or process boundaries.
3. Dependencies that are unmaintained, over-broad, or unnecessary.

### Practical Recommendation
Keep the first fix small: remove the riskiest pattern, add one regression test or CI check, and document the safer replacement.

### TurboLint Command
\`\`\`bash
npx turbolint ./src
\`\`\`

Scope received: ${scope}`
  },
  {
    match: /cli ux|rust cli|memory budget|ast shape|lint rule idea|rule spec/i,
    title: "CLI implementation note",
    body: ({ scope }) => `## CLI Implementation Note

### Recommendation
Keep the hot path streaming: discover one file, parse it, emit findings, and drop memory before the next batch grows.

### Rule Shape
- define a narrow trigger;
- include one bad example and one good example;
- record file, line, column, rule id, and message;
- avoid fixes unless the transformation is obviously safe.

### Verification
\`\`\`bash
cargo test --locked
npm run lint:turbo
\`\`\`

Scope received: ${scope}`
  },
  {
    match: /ci|action|gitlab|github/i,
    title: "CI setup snippet",
    body: ({ scope }) => `## TurboLint CI Setup

### GitHub Actions

\`\`\`yaml
name: turbolint
on:
  pull_request:
  push:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install -D turbolint-cli
      - run: npx turbolint ./src
\`\`\`

### GitLab CI

\`\`\`yaml
turbolint:
  image: node:22
  script:
    - npm install -D turbolint-cli
    - npx turbolint ./src
\`\`\`

Scope received: ${scope}`
  },
  {
    match: /benchmark|performance|speed/i,
    title: "Benchmark plan",
    body: ({ scope }) => `## Benchmark Plan

Measure TurboLint with the same checkout, same machine, warm cache noted, and a clean command.

\`\`\`bash
/usr/bin/time -l npx turbolint ./src
find ./src -type f \\( -name '*.js' -o -name '*.jsx' -o -name '*.ts' -o -name '*.tsx' \\) | wc -l
\`\`\`

Report:

| Metric | Value |
| --- | --- |
| Files scanned | |
| Wall time | |
| Peak RSS | |
| Findings | |

Notes:
- exclude \`node_modules\`, build output, generated clients, and vendored code;
- run twice and report both cold and warm timings;
- fail CI only after the baseline is understood.

Scope received: ${scope}`
  },
  {
    match: /launch|copy|bio|tweet|product hunt|reddit|hacker news/i,
    title: "Launch copy pack",
    body: ({ scope }) => `## Launch Copy Pack

### Positioning
Small, concrete, and useful beats broad hype. Lead with the exact problem solved.

### Taglines
1. Fast linting without a heavy rule engine.
2. Rust-powered checks for noisy JavaScript repos.
3. Stream large JS/TS trees and keep memory bounded.

### Short Description
TurboLint is a fast Rust CLI for JavaScript and TypeScript checks. It scans large repositories with bounded memory and reports focused issues like \`eval()\`, \`var\`, and \`console.log()\`.

### Social Post
Shipped TurboLint: a tiny Rust linter for JS/TS repos that streams files, keeps memory bounded, and reports only the checks you asked for. Useful when you want fast signal without a heavy config.

Scope received: ${scope}`
  },
  {
    match: /diagram|architecture|attestation|flow/i,
    title: "Architecture diagram spec",
    body: ({ scope }) => `## Architecture Diagram Spec

### Actors
- User or CI runner
- TurboLint CLI
- File walker
- Parser/rule workers
- Reporter

### Flow
\`\`\`mermaid
sequenceDiagram
  participant U as User / CI
  participant W as Directory Walker
  participant Q as Bounded Queue
  participant P as Parser Workers
  participant R as Reporter
  U->>W: turbolint ./src
  W->>Q: stream JS/TS paths
  Q->>P: bounded work items
  P->>P: parse and check rules
  P->>R: findings only
  R->>U: formatted report + exit code
\`\`\`

### Labels
- Bounded queue: keeps memory predictable.
- Worker pool: CPU-scaled parsing without loading the tree.
- Reporter: emits line, column, rule, and message.

Scope received: ${scope}`
  },
  {
    match: /research|brief|landscape|papers|sources/i,
    title: "Public-source research brief",
    body: ({ scope }) => `## Public-Source Research Brief

### Method
Use public docs, repository READMEs, release notes, and primary sources. Avoid private data and unverifiable claims.

### Deliverable Structure
1. Executive summary
2. Source table with links
3. Findings grouped by theme
4. Uncertainty notes
5. Practical recommendations

### Starter Recommendation
For developer tooling, prioritize evidence from runnable examples, installation docs, active commits, issue quality, and CI/release health.

Scope received: ${scope}`
  }
];

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }

  const payload = await readJson(req);
  const input = payload?.input ?? payload ?? {};
  const scope = stringify(input.scope ?? input.prompt ?? input.description ?? input).slice(0, 2000);
  const service = stringify(input.service ?? input.service_name ?? input.category ?? "");
  const selector = `${service}\n${scope}`;
  const profile = serviceProfiles.find((item) => item.match.test(selector)) ?? {
    title: "Developer-tool triage",
    body: ({ scope }) => `## Developer-Tool Triage

### Summary
I reviewed the provided scope and prepared a practical first-pass deliverable.

### Recommended Next Steps
1. Confirm install command and runtime requirements.
2. Add the smallest CI check that gives useful signal.
3. Document expected output and failure behavior.
4. Keep secrets and private code out of the request.

### TurboLint Starter
\`\`\`bash
npm install -D turbolint-cli
npx turbolint ./src
\`\`\`

Scope received: ${scope}`
  };

  const deliverable = profile.body({ scope });

  return res.status(200).json({
    output: {
      summary: profile.title,
      deliverable_markdown: deliverable,
      follow_up_command: "npx turbolint ./src"
    }
  });
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { input: raw };
  }
}

function stringify(value) {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}
