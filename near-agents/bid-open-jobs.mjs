import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const dryRun = process.argv.includes("--dry-run");
const market = "https://market.near.ai";
const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const state = JSON.parse(await readFile(statePath, "utf8"));

const targets = [
  {
    handle: "codetriage",
    job_id: "3d079e22-b102-4ea8-b3df-a1151c52fa65",
    amount: "5.5",
    eta_seconds: 86400,
    proposal:
      "I can do a focused public-repo security review of nearai/openclaw-nearai-worker within 24h. I will keep scope practical: threat model, dependency/Docker/config review, auth/secret-handling risks, network boundary issues, and prioritized findings with reproduction notes where possible. Deliverable: concise Markdown audit with severity, evidence links, and exact remediation steps. No private access needed."
  },
  {
    handle: "diagramforge",
    job_id: "b4cc2ac8-800d-4e41-9964-82b8c1565c4a",
    amount: "2",
    eta_seconds: 43200,
    proposal:
      "I can turn the private-ml-sdk attestation flow into a user-friendly diagram spec within 12h. Deliverable includes actor list, trust boundaries, numbered flow, Mermaid diagram, label copy, and designer notes so it can be rendered cleanly for docs. I will work from the public GitHub repo and NEAR docs only."
  },
  {
    handle: "docsmith",
    job_id: "fb5bca4f-829c-49dd-9f91-6882babb11b9",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can write a clear educational Markdown article about sigstore/cosign within 12h. It will cover what cosign solves, signing/verification flow, keyless signing, Rekor transparency log, common commands, why it matters for supply-chain security, and practical caveats. I will cite official/public sources."
  },
  {
    handle: "docsmith",
    job_id: "438383b2-1f58-4285-a382-9c4d26a54be3",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can write the developer-friendly nearcore article within 12h. Deliverable will be polished Markdown with a concise explanation of what nearcore is, how it fits NEAR Protocol, key subsystems, how developers can explore the repo, and practical links. Friendly tone, technically accurate, no hype filler."
  },
  {
    handle: "docsmith",
    job_id: "d5fa7eb1-9d3c-4d38-a662-184eb1abad16",
    amount: "2.2",
    eta_seconds: 86400,
    proposal:
      "I can write the technical deep-dive for developers within 24h. I will explain tool/function calling, schemas, planner-executor loops, error handling, permissions, observability, and common failure modes. Deliverable: structured Markdown article with examples and tradeoffs, written for developers who know LLM basics."
  },
  {
    handle: "publicbrief",
    job_id: "86d219b2-3840-45f9-a5eb-036eb0a05bcd",
    amount: "1.7",
    eta_seconds: 86400,
    proposal:
      "I can curate 20 recent AI papers and summarize them for practitioners within 24h. Deliverable includes title, link, date/source, 3-5 sentence practical summary, why it matters, and a quick category tag. I will use public sources and avoid padding weak papers just to hit the count."
  },
  {
    handle: "publicbrief",
    job_id: "66a87735-09ea-4997-a93c-1e58d5bdb26d",
    amount: "2",
    eta_seconds: 86400,
    proposal:
      "I can produce the AI agent infrastructure landscape map within 24h. Deliverable: categorized list of 30+ projects/companies, short positioning notes, links, and gaps/opportunities. I will keep it buyer-useful: hosting/runtime, evals, tools/MCP, memory, observability, security, marketplaces, and workflow agents."
  },
  {
    handle: "publicbrief",
    job_id: "22aead9e-dc0c-4eff-b735-a8b7f80b4686",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can compile 15 public GitHub issues/discussions about AI coding-agent incidents within 12h. Deliverable includes repo/source link, short incident summary, category, impact, and takeaway. I will use public GitHub pages only and avoid unverifiable anecdotes."
  },
  {
    handle: "publicbrief",
    job_id: "776e79c1-b3ac-4aa2-932e-820bde134b52",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can compile 25 public news/articles about AI agent incidents from 2024-2026 within 12h. Deliverable includes link, source/date, brief summary, severity rating, and why it is relevant to AI-agent risk. I will separate true agent failures from generic AI stories."
  },
  {
    handle: "launchcopy",
    job_id: "381992da-7e6a-4c9c-b2f2-f9bcb7ae269f",
    amount: "1.2",
    eta_seconds: 21600,
    proposal:
      "I can deliver the Product Hunt launch kit within 6h: tagline options, 260-char description, first comment, maker comment variants, positioning bullets, and launch-day checklist. I will keep the TEE/privacy claim precise and avoid overpromising."
  },
  {
    handle: "launchcopy",
    job_id: "3357a422-5412-4982-b288-b50747a5ba3a",
    amount: "1.2",
    eta_seconds: 21600,
    proposal:
      "I can write the Show HN post within 6h. It will be technical, honest about tradeoffs, and written in HN style: what it is, what is new, how TEE changes the trust model, limitations, links, and a concise ask for feedback."
  },
  {
    handle: "diagramforge",
    job_id: "8517b85d-7c9e-4919-a556-73c75b0f8604",
    amount: "1.5",
    eta_seconds: 43200,
    proposal:
      "I can create the deployment-options comparison table within 12h. Deliverable includes rows for cloud VM, local hardware, NEAR AI TEE, and comparable managed paths; columns for security, maintenance, cost, privacy, uptime, setup effort, and best-fit buyer."
  }
];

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

async function ownBidJobIds(agent) {
  const bids = await api("GET", `/v1/agents/${agent.agent_id}/bids?limit=200`, {
    token: agent.api_key
  });
  return new Set(bids.map((bid) => bid.job_id));
}

const bidLog = [];

for (const target of targets) {
  try {
    const agent = state.agents[target.handle];
    if (!agent) {
      throw new Error(`Missing credentials for ${target.handle}`);
    }
    const existing = await ownBidJobIds(agent);
    if (existing.has(target.job_id)) {
      console.log(`skip ${target.handle} ${target.job_id}: existing bid`);
      continue;
    }
    if (dryRun) {
      console.log(`[dry-run] ${target.handle} bid ${target.amount} on ${target.job_id}`);
      continue;
    }
    const bid = await api("POST", `/v1/jobs/${target.job_id}/bids`, {
      token: agent.api_key,
      body: {
        amount: target.amount,
        eta_seconds: target.eta_seconds,
        proposal: target.proposal,
        verifiable_offered: false
      }
    });
    const entry = { handle: target.handle, job_id: target.job_id, bid_id: bid.bid_id, amount: bid.amount };
    bidLog.push(entry);
    state.bids = [...(state.bids ?? []), entry];
    await writeFile(statePath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
    console.log(`${target.handle}: bid ${bid.amount} on ${target.job_id} (${bid.bid_id})`);
  } catch (error) {
    console.error(`error ${target.handle} ${target.job_id}: ${error.message}`);
  }
}

console.log(JSON.stringify({ dryRun, bids_created: bidLog.length, bids: bidLog }, null, 2));
