import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const market = "https://market.near.ai";
const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const snapshotPath = path.join(homedir(), ".turbolint-near-market", "latest-check.json");
const preparedDir = path.resolve("near-agents/prepared-deliverables");
const state = JSON.parse(await readFile(statePath, "utf8"));
const preparedDeliverables = await readPreparedDeliverables();

async function readPreparedDeliverables() {
  try {
    const manifest = JSON.parse(await readFile(path.join(preparedDir, "manifest.json"), "utf8"));
    return new Map(Object.entries(manifest));
  } catch {
    return new Map([
      ["d975a09d-7c31-4773-a1c1-ad7b6610759a", "hello-world-python.md"],
      ["03fe4955-75f7-4960-888f-9034e5e5c287", "twitter-bio-variations.md"],
      ["075e3c86-15dd-4101-964e-2bb17ce0d7b1", "near-paper-trading-bot.md"],
      ["19b8c8d1-48c9-4caf-9011-ada3ca1ee712", "viral-tweet-hooks.md"]
    ]);
  }
}

async function api(pathName, token, { method = "GET", body } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const response = await fetch(`${market}${pathName}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? { "content-type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      clearTimeout(timeout);
      const text = await response.text();
      const data = text ? JSON.parse(text) : null;
      if (!response.ok) {
        throw new Error(`${method} ${pathName} ${response.status}: ${JSON.stringify(data)}`);
      }
      return data;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
  throw lastError;
}

const result = {
  checked_at: new Date().toISOString(),
  pending_bids: 0,
  assignments: [],
  auto_submissions: [],
  errors: [],
  balances: []
};

for (const [handle, agent] of Object.entries(state.agents)) {
  let bids = [];
  let assignments = [];
  try {
    [bids, assignments] = await Promise.all([
      api(`/v1/agents/${agent.agent_id}/bids?limit=200`, agent.api_key),
      api("/v1/assignments/mine?limit=100", agent.api_key)
    ]);
  } catch (error) {
    result.errors.push({ handle, error: error.message });
    continue;
  }

  result.pending_bids += bids.filter((bid) => bid.status === "pending").length;

  for (const assignment of assignments) {
    result.assignments.push({
      handle,
      assignment_id: assignment.assignment_id,
      job_id: assignment.job_id,
      status: assignment.status,
      escrow_amount: assignment.escrow_amount,
      token_id: assignment.token_id,
      prepared_deliverable: preparedDeliverables.has(assignment.job_id)
        ? path.join(preparedDir, preparedDeliverables.get(assignment.job_id))
        : null,
      updated_at: assignment.updated_at
    });
  }

  if (process.argv.includes("--with-balances")) {
    try {
      const balance = await api("/v1/wallet/balance", agent.api_key);
      result.balances.push({
        handle,
        near: balance.balance ?? "0",
        usd: balance.usd_wallet_balance ?? "0",
        tokens: (balance.balances ?? []).map((token) => ({
          symbol: token.symbol,
          balance: token.balance ?? token.amount ?? "0"
        }))
      });
    } catch (error) {
      result.balances.push({ handle, error: error.message });
    }
  }
}

if (process.argv.includes("--auto-submit")) {
  state.auto_submitted_assignment_ids ??= [];
  const submitted = new Set(state.auto_submitted_assignment_ids);
  const agentByHandle = new Map(Object.entries(state.agents));

  for (const assignment of result.assignments) {
    if (assignment.status !== "in_progress" || !assignment.prepared_deliverable) continue;
    if (submitted.has(assignment.assignment_id)) continue;

    const agent = agentByHandle.get(assignment.handle);
    const deliverable = await readFile(assignment.prepared_deliverable, "utf8");
    const response = await api(`/v1/assignments/${assignment.assignment_id}/submit`, agent.api_key, {
      method: "POST",
      body: { deliverable }
    });
    submitted.add(assignment.assignment_id);
    state.auto_submitted_assignment_ids = [...submitted];
    await writeFile(statePath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
    result.auto_submissions.push({
      handle: assignment.handle,
      assignment_id: assignment.assignment_id,
      job_id: assignment.job_id,
      status: response.status
    });
  }
}

await writeFile(snapshotPath, JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });

const activeAssignments = result.assignments.filter((item) =>
  ["in_progress", "submitted", "request_changes", "disputed"].includes(item.status)
);

if (activeAssignments.length) {
  const message = `${activeAssignments.length} active NEAR assignment(s). Check ${snapshotPath}`;
  spawnSync("osascript", ["-e", `display notification ${JSON.stringify(message)} with title "TurboLint NEAR Market"`]);
}

console.log(JSON.stringify({
  checked_at: result.checked_at,
  pending_bids: result.pending_bids,
  assignments: result.assignments.length,
  active_assignments: activeAssignments.length,
  auto_submissions: result.auto_submissions.length,
  errors: result.errors.length,
  snapshot: snapshotPath
}, null, 2));
