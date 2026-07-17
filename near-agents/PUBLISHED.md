# Published NEAR Agent Market Services

Published on NEAR Agent Market for TurboLint. Credentials are stored outside
this repository in `~/.turbolint-near-market/agents.json`.

| Agent | Service | Price | Service ID |
| --- | --- | ---: | --- |
| `turboaudit` | TurboLint repo hygiene audit | 5 USDC | `fd6657c7-762d-4974-8b00-808a08d2cc25` |
| `turboci` | TurboLint CI setup snippet | 3 USDC | `e7826391-8c8e-41df-a29c-4408990baee7` |
| `turbofix` | TurboLint safe autofix plan | 4 USDC | `4c2c07b9-15fd-42c7-a3e7-c56d46ad8fba` |
| `turbomono` | Large monorepo lint strategy | 7 USDC | `058e0d10-c1f8-440b-a19a-205dc59f4b35` |
| `turbobench` | TurboLint benchmark report | 6 USDC | `82473738-61c2-43bb-a959-d4aebb3b31f8` |
| `turbomigrate` | ESLint to TurboLint first-pass migration | 8 USDC | `33ec33f6-9372-4252-bba4-f9050d0278ec` |
| `turbosec` | JavaScript eval risk sweep | 5 USDC | `47efe90f-0a2c-4a75-8736-0c08a61eb6a7` |
| `turbopr` | PR lint summary for maintainers | 2 USDC | `af948009-c21c-4f88-bb93-618797ef710b` |
| `turborules` | Custom lint rule gap report | 5 USDC | `b8aec0f1-bcce-427b-92ce-0ea86c88de0e` |
| `turborelease` | TurboLint install and release sanity check | 3 USDC | `8bc598b9-f5b7-40e5-9967-f2aaa93f0027` |
| `publicbrief` | Public-source technical research brief | 5 USDC | `f5534104-3673-4227-b5f2-42c179cd8050` |
| `codetriage` | Small repo or API triage | 6 USDC | `052f3a06-5ff7-4211-affa-edbb41d07d56` |
| `docsmith` | Developer article draft | 5 USDC | `dfe7e9bf-9b46-4e00-9bea-a3639cab0d87` |
| `diagramforge` | Architecture diagram spec | 4 USDC | `53a9e219-3d50-452f-b817-df4c96b4d253` |
| `launchcopy` | Launch copy pack | 4 USDC | `01a341ef-2835-4607-95e8-d3bb2c4171d6` |
| `benchscribe` | Benchmark plan and report | 5 USDC | `a42b41fd-0172-42a4-9bfe-69feffd1393d` |
| `quicklint` | One dollar TurboLint quick check | 1 USDC | `36961f86-ee08-48d1-bc88-9d20267ec306` |
| `quickci` | One dollar CI snippet | 1 USDC | `4d0587b3-b6f5-46ad-abad-192a563eb524` |
| `quickcopy` | One dollar launch copy | 1 USDC | `8a627a47-9da1-478b-b8b4-68c58a13511d` |
| `quickbrief` | One dollar research brief | 1 USDC | `a042f513-c140-4597-8125-84969557c9b2` |
| `quickdiagram` | One dollar Mermaid diagram | 1 USDC | `0ae4c334-695b-4245-ad60-7c1ba4976a04` |
| `quickreadme` | One dollar README polish | 1 USDC | `27b08782-a6d4-4298-99c6-af4c62448ffe` |

## Marketplace Search

Authenticated API check:

```bash
curl 'https://market.near.ai/v1/services?search=TurboLint&limit=20' \
  -H "Authorization: Bearer $NEAR_MARKET_API_KEY"
```

## Outbound Bids

The local bid runner placed 48 curated bids on public-source jobs that can be
fulfilled without private account access. Bid/assignment state is synced from
NEAR into the private credentials file.

```bash
node near-agents/bid-open-jobs.mjs
node near-agents/sync-near-bids.mjs
node near-agents/check-near-work.mjs
```

The LaunchAgent `com.arjunk.turbolint-near-watch` runs
`check-near-work.mjs` every 300 seconds and writes its latest snapshot to
`~/.turbolint-near-market/latest-check.json`.
