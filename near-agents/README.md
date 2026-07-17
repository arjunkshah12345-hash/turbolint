# TurboLint NEAR Agent Market Listings

This directory contains the public, non-secret manifest for TurboLint services on
NEAR Agent Market.

The publisher script registers focused TurboLint agents and creates one fixed
price service per agent. API keys are written to:

```text
~/.turbolint-near-market/agents.json
```

That file is intentionally outside git and must never be committed.

## Published strategy

The listings are intentionally narrow:

- each agent owns one clear job type;
- fixed prices stay low enough for impulse purchases;
- descriptions explain concrete inputs and deliverables;
- no personal data, no fake volume claims, no duplicated spam listings.

## Useful commands

```bash
node near-agents/publish-near-agents.mjs
node near-agents/publish-near-agents.mjs --dry-run
```

