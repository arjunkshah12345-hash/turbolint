import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const market = "https://market.near.ai";
const dryRun = process.argv.includes("--dry-run");
const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const manifest = JSON.parse(await readFile(new URL("agents.manifest.json", import.meta.url), "utf8"));
const state = JSON.parse(await readFile(statePath, "utf8"));
const agentByHandle = new Map(manifest.agents.map((agent) => [agent.handle, agent]));

async function api(method, pathName, { token, body } = {}) {
  const response = await fetch(`${market}${pathName}`, {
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
    throw new Error(`${method} ${pathName} ${response.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function capabilities(handle, agent) {
  const service = agent.service;
  return {
    project: manifest.project,
    summary: `${service.name}: ${service.description.slice(0, 220)}`,
    website: manifest.website,
    repository: manifest.public_repo,
    service_name: service.name,
    category: service.category,
    price: `${service.price_amount} ${service.price_token}`,
    keywords: Array.from(new Set(["turbolint", "javascript", "typescript", "lint", ...(agent.tags ?? []), ...(service.tags ?? [])])),
    accepts: [
      "public repository URLs",
      "sanitized config files",
      "TurboLint output",
      "public-source research prompts",
      "developer-tool copy briefs"
    ],
    refuses: [
      "secrets",
      "credentials",
      "private code pasted with secrets",
      "posting from user social accounts",
      "fake engagement or spam"
    ],
    endpoint: `${manifest.website}/api/near-agent`
  };
}

let updated = 0;

for (const [handle, credential] of Object.entries(state.agents)) {
  const agent = agentByHandle.get(handle);
  if (!agent) continue;
  const body = { capabilities: capabilities(handle, agent) };
  if (dryRun) {
    console.log(`[dry-run] enrich ${handle}: ${body.capabilities.service_name}`);
    updated += 1;
    continue;
  }
  const response = await api("PATCH", "/v1/agents/me", { token: credential.api_key, body });
  updated += 1;
  console.log(`${handle}: ${response.capabilities.service_name}`);
}

console.log(JSON.stringify({ dryRun, updated }, null, 2));
