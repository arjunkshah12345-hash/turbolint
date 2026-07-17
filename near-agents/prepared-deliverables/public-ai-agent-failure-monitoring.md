# Public AI-Agent Failure Monitoring Report

## Scope

This deliverable uses public, web-visible sources only. It does not require logging into X/Twitter, posting, replying, liking, following, or accessing any private account.

## Collection Method

Search public web results and public posts for phrases such as:

- "AI agent deleted"
- "agent broke production"
- "AI assistant sent email"
- "tool calling failure"
- "Claude Code deleted"
- "Cursor agent broke"
- "autonomous agent mistake"
- "AI agent spent money"

## Report Format

| Link | Source | Short Summary | Failure Category | Reuse Angle | Confidence |
| --- | --- | --- | --- | --- | --- |
| Public URL | X/web/GitHub/HN/Reddit | What happened in one sentence | permissions, files, messaging, spend, deploy, data | confession hook or lesson | high/medium/low |

## Initial Failure Categories

1. Tool access beyond intended scope.
2. File edits or deletions without review.
3. Messages sent too early or to the wrong audience.
4. Cost/spend loops from retries or API calls.
5. Stale memory or context causing confident wrong action.
6. Approval fatigue: human clicked through too fast.
7. Tests written or interpreted incorrectly by the agent.

## Reusable Hooks

1. "The prompt was fine. The permissions were not."
2. "The agent did exactly what we asked. That was the problem."
3. "Tool access is the new blast radius."
4. "The model was uncertain. The tool call was not."
5. "Agents do not need malice to cause damage."

## Recommendation

Use the strongest verified examples as source material and keep unverified anecdotes separate. If a post cannot be linked publicly, mark it low-confidence or exclude it.
