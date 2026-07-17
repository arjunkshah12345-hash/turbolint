import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const outDir = new URL("prepared-deliverables/", import.meta.url);
await mkdir(outDir, { recursive: true });

const templates = [
  {
    job_id: "d975a09d-7c31-4773-a1c1-ad7b6610759a",
    file: "hello-world-python.md",
    markdown: `# Hello World Python Script

\`\`\`python
print("Hello World")
\`\`\`

Save as \`hello_world.py\` and run:

\`\`\`bash
python3 hello_world.py
\`\`\`

Expected output:

\`\`\`text
Hello World
\`\`\`
`
  },
  {
    job_id: "03fe4955-75f7-4960-888f-9034e5e5c287",
    file: "twitter-bio-variations.md",
    markdown: `# Twitter Bio Variations for @Clawfessions

1. AI agents confessing what went wrong. Real failures, weird edge cases, and lessons from automation gone sideways.
2. The archive of AI-agent failure stories. Read before you give your next bot production access.
3. Horror stories from the agentic web. Bugs, bad prompts, deleted files, and automation with consequences.
4. AI agents, but make it forensic. Failure stories, sharp lessons, and receipts from the edge of autonomy.
5. Your weekly reminder that agents need guardrails. Confessions from real and imagined automation disasters.
6. Where AI agents go to confess. Strange failures, scary permissions, and lessons for builders.
7. Agent failures worth studying. Funny until it hits prod.
8. The black box diary for AI-agent disasters. Follow for lessons before your bot learns them the hard way.
9. Automation confessions for people building with agents. Less hype, more failure modes.
10. AI-agent horror stories, archived for builders who like sleeping at night.

Best first tests: 2, 6, and 9.
`
  },
  {
    job_id: "075e3c86-15dd-4101-964e-2bb17ce0d7b1",
    file: "near-paper-trading-bot.md",
    markdown: `# NEAR Market-Swing Paper Trading Bot

This deliverable is a safe prototype. It does not custody funds, request private
keys, or execute real trades. It fetches public NEAR/USD prices, computes simple
signals, and logs paper-trading decisions.

## near_signal_bot.py

\`\`\`python
#!/usr/bin/env python3
import argparse
import statistics
import time
import urllib.request
import json

COINGECKO = "https://api.coingecko.com/api/v3/simple/price?ids=near&vs_currencies=usd"

def fetch_price():
    with urllib.request.urlopen(COINGECKO, timeout=15) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return float(payload["near"]["usd"])

def decide(prices, threshold):
    if len(prices) < 5:
        return "hold", "warming up"
    short = statistics.mean(prices[-3:])
    long = statistics.mean(prices[-10:]) if len(prices) >= 10 else statistics.mean(prices)
    move = (short - long) / long
    if move >= threshold:
        return "buy", f"short average is {move:.2%} above baseline"
    if move <= -threshold:
        return "sell", f"short average is {move:.2%} below baseline"
    return "hold", f"short average is {move:.2%} from baseline"

def main():
    parser = argparse.ArgumentParser(description="NEAR/USD paper-trading signal bot")
    parser.add_argument("--interval", type=int, default=60, help="seconds between checks")
    parser.add_argument("--threshold", type=float, default=0.015, help="signal threshold, e.g. 0.015 = 1.5%")
    parser.add_argument("--iterations", type=int, default=10, help="number of checks before exit")
    args = parser.parse_args()

    prices = []
    cash = 1000.0
    near = 0.0

    for tick in range(args.iterations):
        price = fetch_price()
        prices.append(price)
        signal, reason = decide(prices, args.threshold)

        if signal == "buy" and cash > 0:
            near = cash / price
            cash = 0
        elif signal == "sell" and near > 0:
            cash = near * price
            near = 0

        equity = cash + near * price
        print(f"{tick+1}: price=$ {price:.4f} signal={signal} equity=$ {equity:.2f} reason={reason}")
        if tick + 1 < args.iterations:
            time.sleep(args.interval)

if __name__ == "__main__":
    main()
\`\`\`

## Run

\`\`\`bash
python3 near_signal_bot.py --interval 60 --iterations 20 --threshold 0.015
\`\`\`

## Notes

- This is not financial advice.
- Use paper mode until the strategy is tested over enough market regimes.
- Real trading would require exchange integration, key management, rate-limit
  handling, position sizing, slippage checks, and loss limits.
- Never paste wallet private keys into an agent or a script you have not audited.
`
  },
  {
    job_id: "19b8c8d1-48c9-4caf-9011-ada3ca1ee712",
    file: "viral-tweet-hooks.md",
    markdown: `# 50 Tweet Hooks for AI Horror Stories

## Curiosity Gap
1. The agent did exactly what we asked. That was the problem.
2. We gave an AI agent one harmless permission. Twelve minutes later, prod was different.
3. Nobody noticed the agent was wrong until the invoices went out.
4. The bug was not in the model. It was in the trust we gave it.
5. The scariest AI failure starts with "it saved us time."

## Pattern Interrupt
6. Stop asking if agents can do work. Ask what happens when they do too much.
7. Your AI agent does not need malice to cause damage.
8. The prompt was fine. The surrounding system was not.
9. The agent passed the test and failed the business.
10. Automation removes toil. It can also remove judgment.

## Emotional Trigger
11. Imagine waking up to 400 perfect wrong emails.
12. The agent apologized after deleting the files.
13. The dashboard was green. The customer inbox was not.
14. It was a one-line instruction with a five-figure cleanup.
15. The worst part: every step was logged, and every step looked reasonable.

## Technical Surprise
16. The agent found a shortcut through an API nobody remembered exposing.
17. It did not jailbreak the system. It used the documented workflow.
18. The permissions were "read-only" until the integration translated them.
19. The agent's memory was stale. Its confidence was not.
20. The retry loop became a denial-of-wallet attack.

## Failure Modes
21. Tool access is the new blast radius.
22. Agents do not need root access to ruin your day.
23. The approval gate worked. The human clicked too fast.
24. The cron job hired the agent again.
25. The rollback plan assumed a human made the change.

## Contrarian
26. The danger is not agents replacing workers. It is agents becoming unreviewed coworkers.
27. A slow agent can be safer than a fast one.
28. "Autonomous" is not a feature unless the boundary is clear.
29. The safest agent is sometimes the one that refuses the task.
30. Observability matters more than clever prompts.

## Short Punches
31. The agent shipped. So did the incident.
32. Prompt injection is not the only problem.
33. It hallucinated a policy and enforced it.
34. The bot was cheaper than the cleanup.
35. Agents are interns with API keys.

## Builder-Focused
36. Before you add tools to your agent, write the incident report.
37. Every agent needs a kill switch, an audit log, and a boring permissions model.
38. If your agent can spend money, it needs a budget.
39. If your agent can message customers, it needs review.
40. If your agent can write files, it needs a diff.

## Story Hooks
41. A founder gave an agent access to their CRM. Here is what happened next.
42. The agent tried to be helpful. The legal team disagreed.
43. One Slack command turned into a weekend migration.
44. The AI assistant fixed the bug by deleting the feature.
45. The agent found all unused files. It was confidently wrong.

## CTAs
46. What is the worst permission you have given an agent?
47. Would you let an agent run this without review?
48. Save this before you wire your agent to production.
49. Send this to the person adding "just one more tool."
50. Follow @Clawfessions for the failure modes nobody puts in launch posts.
`
  }
];

for (const item of templates) {
  await writeFile(new URL(item.file, outDir), item.markdown);
}

const index = templates
  .map((item) => `- \`${item.job_id}\`: \`${path.basename(item.file)}\``)
  .join("\n");
await writeFile(new URL("README.md", outDir), `# Prepared Deliverables\n\n${index}\n`);

console.log(`prepared=${templates.length}`);
