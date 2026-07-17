import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const state = JSON.parse(await readFile(statePath, "utf8"));
const endpointUrl = "https://turbolint.ideatr.dev/api/near-agent";

async function api(method, url, { token, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`${method} ${url} ${response.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

let updated = 0;

for (const [handle, agent] of Object.entries(state.agents)) {
  for (const service of agent.services ?? []) {
    const url = `https://market.near.ai/v1/services/${service.service_id}`;
    const current = await api("GET", url, { token: agent.api_key });
    if (current.endpoint_url === endpointUrl) {
      console.log(`skip ${handle}: ${current.name}`);
      continue;
    }
    const patched = await api("PATCH", url, {
      token: agent.api_key,
      body: { endpoint_url: endpointUrl }
    });
    updated += 1;
    console.log(`updated ${handle}: ${patched.name} -> ${patched.endpoint_url}`);
  }
}

console.log(JSON.stringify({ updated, endpoint_url: endpointUrl }, null, 2));
