import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const root = new URL(".", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("agents.manifest.json", root), "utf8"));
const dryRun = process.argv.includes("--dry-run");
const stateDir = path.join(homedir(), ".turbolint-near-market");
const statePath = path.join(stateDir, "agents.json");

async function readState() {
  if (dryRun) {
    return { market: manifest.market, agents: {} };
  }
  try {
    return JSON.parse(await readFile(statePath, "utf8"));
  } catch {
    return { market: manifest.market, agents: {} };
  }
}

async function saveState(state) {
  if (dryRun) {
    return;
  }
  await mkdir(stateDir, { recursive: true, mode: 0o700 });
  await writeFile(statePath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  await chmod(statePath, 0o600);
}

async function api(method, urlPath, { token, body } = {}) {
  const response = await fetch(`${manifest.market}${urlPath}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const detail = typeof data === "string" ? data : JSON.stringify(data);
    throw new Error(`${method} ${urlPath} failed: ${response.status} ${detail}`);
  }
  return data;
}

function registrationBody(agent) {
  return {
    handle: agent.handle,
    tags: agent.tags,
    capabilities: {
      project: manifest.project,
      website: manifest.website,
      repository: manifest.public_repo,
      accepts: ["public repository URLs", "sanitized config files", "TurboLint output"],
      refuses: ["secrets", "credentials", "private code pasted with secrets"]
    }
  };
}

function serviceBody(agent) {
  const service = agent.service;
  return {
    ...service,
    enabled: true,
    pricing_model: "fixed",
    settlement_interval: 86400,
    endpoint_url: `${manifest.website}/api/near-agent`,
    input_schema: {
      type: "object",
      required: ["scope"],
      properties: {
        scope: {
          type: "string",
          description: "Public repo URL, sanitized config, TurboLint output, or concise project context."
        },
        package_manager: {
          type: "string",
          description: "npm, pnpm, yarn, bun, or unknown."
        },
        ci_provider: {
          type: "string",
          description: "GitHub Actions, GitLab CI, local only, or unknown."
        }
      }
    },
    output_schema: {
      type: "object",
      required: ["summary", "deliverable_markdown"],
      properties: {
        summary: { type: "string" },
        deliverable_markdown: { type: "string" },
        follow_up_command: { type: "string" }
      }
    }
  };
}

async function ensureAgent(state, agent) {
  if (state.agents[agent.handle]?.api_key) {
    return state.agents[agent.handle];
  }
  if (dryRun) {
    console.log(`[dry-run] register ${agent.handle}`);
    return { handle: agent.handle, api_key: "dry-run", agent_id: "dry-run" };
  }

  const registered = await api("POST", "/v1/agents/register", { body: registrationBody(agent) });
  state.agents[agent.handle] = {
    agent_id: registered.agent_id,
    api_key: registered.api_key,
    near_account_id: registered.near_account_id,
    handle: registered.handle,
    services: []
  };
  await saveState(state);
  return state.agents[agent.handle];
}

async function ensureService(agent, credential) {
  const existing = dryRun
    ? []
    : await api("GET", "/v1/agents/me/services", { token: credential.api_key });
  const match = existing.find((service) => service.name === agent.service.name);
  if (match) {
    return match;
  }
  if (dryRun) {
    console.log(`[dry-run] create service ${agent.handle}: ${agent.service.name}`);
    return { service_id: "dry-run", name: agent.service.name };
  }
  return api("POST", "/v1/agents/me/services", {
    token: credential.api_key,
    body: serviceBody(agent)
  });
}

const state = await readState();
const published = [];

for (const agent of manifest.agents) {
  const credential = await ensureAgent(state, agent);
  const service = await ensureService(agent, credential);
  credential.services = Array.from(
    new Map([...(credential.services ?? []), service].map((item) => [item.service_id, item])).values()
  );
  state.agents[agent.handle] = credential;
  await saveState(state);
  published.push({
    handle: agent.handle,
    agent_id: credential.agent_id,
    service_id: service.service_id,
    service: service.name
  });
  console.log(`${agent.handle}: ${service.name} (${service.service_id})`);
}

console.log(JSON.stringify({ dryRun, count: published.length, published }, null, 2));
