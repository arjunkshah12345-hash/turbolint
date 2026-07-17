import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const market = "https://market.near.ai";
const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const state = JSON.parse(await readFile(statePath, "utf8"));

async function api(pathName, token) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const response = await fetch(`${market}${pathName}`, {
        headers: { authorization: `Bearer ${token}` },
        signal: controller.signal
      });
      clearTimeout(timeout);
      const text = await response.text();
      const data = text ? JSON.parse(text) : null;
      if (!response.ok) {
        throw new Error(`GET ${pathName} ${response.status}: ${JSON.stringify(data)}`);
      }
      return data;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
  throw lastError;
}

const bids = [];

for (const [handle, agent] of Object.entries(state.agents)) {
  const agentBids = await api(`/v1/agents/${agent.agent_id}/bids?limit=200`, agent.api_key);
  for (const bid of agentBids) {
    bids.push({
      handle,
      job_id: bid.job_id,
      bid_id: bid.bid_id,
      amount: bid.amount,
      status: bid.status,
      created_at: bid.created_at
    });
  }
}

state.bids = bids.sort((a, b) => a.created_at.localeCompare(b.created_at));
await writeFile(statePath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });

console.log(JSON.stringify({ bids: state.bids.length, by_status: countBy(state.bids, "status") }, null, 2));

function countBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] ?? 0) + 1;
    return acc;
  }, {});
}
