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

## Marketplace Search

Authenticated API check:

```bash
curl 'https://market.near.ai/v1/services?search=TurboLint&limit=20' \
  -H "Authorization: Bearer $NEAR_MARKET_API_KEY"
```

