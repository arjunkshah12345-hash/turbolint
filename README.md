# TurboLint

[![npm version](https://img.shields.io/npm/v/turbolint-cli.svg)](https://www.npmjs.com/package/turbolint-cli)
[![funding](https://img.shields.io/badge/express%20audit-%241-green.svg)](https://buy.stripe.com/6oU6oJfFS2jqcGReovgMw01)

TurboLint is a fast Rust CLI for JavaScript and TypeScript linting.

## Install

```sh
npm install turbolint-cli
```

Then run the published binary:

```sh
turbolint ./src
```

## What it does

- Recursively scans `.js`, `.jsx`, `.ts`, and `.tsx` files
- Ignores `node_modules` and `.git`
- Flags `eval()`, `var`, and `console.log()`
- Exits `1` when violations are found, `0` when the tree is clean

## Build the native binary

```sh
cargo build --release
```

## Run locally

```sh
./target/release/turbolint ./src
```

The npm package ships the same command name and falls back to a local Cargo build
if a native binary is not already present.

## Need a fast second opinion?

Buy a **$1 TurboLint Express Audit** for one JavaScript or TypeScript file. You
receive the findings with line, column, rule, and one concrete fix
recommendation. [Start the audit in Stripe](https://buy.stripe.com/6oU6oJfFS2jqcGReovgMw01).

## Flags

- `--config PATH`: load rule toggles and extra ignore patterns from a JSON file
- `--ignore-file PATH`: load extra ignore globs from a text file
- `--json`: emit structured JSON output with scan stats and violations
- `--fix`: apply safe autofixes for `no-var` by rewriting `var` to `let`

## GitHub Action

Docs: `https://turbolint.ideatr.dev/github-action/`

```yaml
name: TurboLint
on: [push, pull_request]

jobs:
  turbolint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: arjunkshah/turbolint-cli@v0.1.14
        with:
          path: ./src
```

## Website

The repo also ships a lightweight public site in [`site/`](site/index.html).
The live hostname is `turbolint.ideatr.dev`; GitLab hosts the public source and
docs, while Vercel serves the live site.

## Paid Microservices

TurboLint is free and open source. Paid support starts at $1 through a focused
Express Audit, with additional repo review and agent services available when
you need them.

Live paid surface:

- $1 Express Audit for one JS/TS file
- repo-level configuration reviews
- live NEAR Agent Market services
- direct USDC or ETH support on Base, Polygon, or Ethereum

```text
https://buy.stripe.com/6oU6oJfFS2jqcGReovgMw01
https://turbolint.ideatr.dev/#support
```

After direct wallet payment, email the repo URL, request, sending wallet, and
transaction hash from the support page.

## Architecture

- Streaming directory traversal: paths are pushed through a bounded channel,
  avoiding full-tree materialization.
- Fixed worker pool: worker count is bounded by logical CPU availability.
- Memory-mapped file reads: source files are mapped read-only and parsed without
  copying the entire file into a new buffer.
- Parallel directory crawling: traversal uses the `ignore` crate's parallel walker
  instead of a single recursive loop.
- Per-file memory lifetime: source text, line index, Oxc allocator, AST, and
  rule state are dropped immediately after each file is processed.
- Bounded queues: the path and result queues provide backpressure under very
  large repositories to keep memory usage predictable.
- Single-pass file counting: the directory walker records scanned files while
  streaming paths to workers.

## Release

Install it from npm with:

```sh
npm install turbolint-cli
```

That gives you the same `turbolint` command used by the native build.

## Deployment

- Public source repo: `gitlab.com/arjunkshah/turbolint`
- Live site: `turbolint.ideatr.dev`
- Docs: `site/docs/`
