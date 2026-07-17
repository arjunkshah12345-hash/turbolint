import { spawnSync } from "node:child_process";

const steps = [
  ["sync bids", ["near-agents/sync-near-bids.mjs"]],
  ["auto-bid safe jobs", ["near-agents/auto-bid-open-jobs.mjs"]],
  ["check assignments", ["near-agents/check-near-work.mjs", "--auto-submit"]]
];

for (const [label, args] of steps) {
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: {
      ...process.env,
      TURBOLINT_MAX_AUTO_BIDS: process.env.TURBOLINT_MAX_AUTO_BIDS ?? "3"
    }
  });
  if (result.status !== 0) {
    console.error(`${label} failed with exit ${result.status}`);
    process.exit(result.status ?? 1);
  }
}
