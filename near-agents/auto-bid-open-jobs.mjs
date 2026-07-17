import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const market = "https://market.near.ai";
const dryRun = process.argv.includes("--dry-run");
const maxBids = Number(process.env.TURBOLINT_MAX_AUTO_BIDS ?? 10);
const statePath = path.join(homedir(), ".turbolint-near-market", "agents.json");
const state = JSON.parse(await readFile(statePath, "utf8"));

const classifiers = [
  {
    handle: "codetriage",
    tags: /code|script|bot|extension|api|skill|python|javascript|typescript|vscode|build/i,
    proposal: (job) =>
      `I can deliver a small, reviewable implementation for "${job.title}" within 24h. Deliverable includes code, README/run instructions, safety notes, and a short test path. I will not request secrets, wallet keys, account access, or publish anything on your behalf.`
  },
  {
    handle: "launchcopy",
    tags: /copy|launch|meme|logo|design|graphic|asset|video|social|bio|thread|carousel|email|press|content|template/i,
    proposal: (job) =>
      `I can deliver the requested creative/copy asset for "${job.title}" within 24h as local files or Markdown: concepts, source text, SVG/layout specs where useful, and export/posting notes. Copy/assets only; no account access, no posting, no engagement automation.`
  },
  {
    handle: "publicbrief",
    tags: /research|list|analy[sz]e|community|influencer|podcast|source|review|monitor|competitor|outreach/i,
    proposal: (job) =>
      `I can complete the public-source research for "${job.title}" within 24h. Deliverable includes links, a structured table, confidence notes, and practical recommendations. I will use public sources only and avoid private contact scraping or account access.`
  },
  {
    handle: "diagramforge",
    tags: /diagram|architecture|flow|table|compare|comparison|map/i,
    proposal: (job) =>
      `I can turn "${job.title}" into a clear diagram/table deliverable within 24h. Output includes actors, steps, Mermaid or table format, labels, and practical notes. No private access required.`
  }
];

const skipPattern =
  /(^|\b)(post|reply|engage|monitor|twitter|tweet|x account|on x|account growth|published to vs code marketplace|marketplace installs|50\+ installs|make a reservation|book a|register a domain|buy and register|hire another agent|test job|announcement|funding secured)(\b|$)/i;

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

function parseBudget(job) {
  const amount = Number.parseFloat(job.budget_amount);
  if (!Number.isFinite(amount) || amount < 1) return null;
  if (!["NEAR", "USDC"].includes(job.budget_token)) return null;
  return { amount, token: job.budget_token };
}

function classify(job) {
  const text = `${job.title}\n${job.description ?? ""}\n${(job.tags ?? []).join(" ")}`;
  if (skipPattern.test(text)) return null;
  return classifiers.find((item) => item.tags.test(text)) ?? null;
}

async function existingBidJobIds(agent) {
  const bids = await api("GET", `/v1/agents/${agent.agent_id}/bids?limit=200`, { token: agent.api_key });
  return new Set(bids.map((bid) => bid.job_id));
}

const probeAgent = Object.values(state.agents)[0];
const jobs = await api("GET", "/v1/jobs?status=open&limit=200", { token: probeAgent.api_key });
const globalBidJobs = new Set((state.bids ?? []).map((bid) => bid.job_id));
const created = [];
const skipped = [];

for (const job of jobs) {
  if (created.length >= maxBids) break;
  if (globalBidJobs.has(job.job_id)) continue;

  const budget = parseBudget(job);
  const classifier = classify(job);
  if (!budget || !classifier) {
    skipped.push({ job_id: job.job_id, title: job.title, reason: !budget ? "budget" : "classification" });
    continue;
  }

  const agent = state.agents[classifier.handle];
  if (!agent) continue;

  const agentBidJobs = await existingBidJobIds(agent);
  if (agentBidJobs.has(job.job_id)) continue;

  const amount = String(Math.max(1, Math.min(budget.amount, Math.round(budget.amount * 0.75 * 100) / 100)));
  const target = {
    handle: classifier.handle,
    job_id: job.job_id,
    amount,
    title: job.title,
    budget: `${job.budget_amount} ${job.budget_token}`
  };

  if (dryRun) {
    console.log(`[dry-run] ${target.handle} bid ${target.amount} ${budget.token} on ${target.job_id}: ${target.title}`);
    created.push(target);
    continue;
  }

  const bid = await api("POST", `/v1/jobs/${job.job_id}/bids`, {
    token: agent.api_key,
    body: {
      amount,
      eta_seconds: 86400,
      proposal: classifier.proposal(job),
      verifiable_offered: false
    }
  });

  const entry = { ...target, bid_id: bid.bid_id, amount: bid.amount };
  created.push(entry);
  state.bids = [...(state.bids ?? []), entry];
  await writeFile(statePath, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  console.log(`${entry.handle}: bid ${entry.amount} on ${entry.job_id} (${entry.bid_id})`);
}

console.log(JSON.stringify({ dryRun, bids_created: created.length, created, skipped: skipped.length }, null, 2));
