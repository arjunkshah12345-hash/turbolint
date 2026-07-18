import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";

const outDir = new URL("../site/progress/", import.meta.url);
const outFile = new URL("status.json", outDir);

function nowIso() {
  return new Date().toISOString();
}

function safeJson(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    timeout: options.timeout ?? 10_000,
    maxBuffer: options.maxBuffer ?? 1024 * 1024,
    env: { ...process.env, ...(options.env ?? {}) }
  });
  if (result.status !== 0 || !result.stdout.trim()) {
    return { ok: false, error: (result.stderr || result.error?.message || "unavailable").trim().slice(0, 240) };
  }
  try {
    return { ok: true, data: JSON.parse(result.stdout) };
  } catch (error) {
    return { ok: false, error: `invalid json: ${error.message}` };
  }
}

async function fetchJson(url, timeout = 10_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const text = await response.text();
    if (!response.ok) return { ok: false, error: `${response.status} ${text.slice(0, 160)}` };
    return { ok: true, data: JSON.parse(text) };
  } catch (error) {
    return { ok: false, error: error.message };
  } finally {
    clearTimeout(timer);
  }
}

function stripeBalance() {
  const result = spawnSync("stripe", ["balance", "retrieve", "--live"], {
    encoding: "utf8",
    timeout: 10_000,
    maxBuffer: 1024 * 1024
  });
  if (result.status !== 0) return { availableUsd: 0, pendingUsd: 0, ok: false };
  try {
    const data = JSON.parse(result.stdout);
    const cents = (rows) => rows.filter((row) => row.currency === "usd").reduce((sum, row) => sum + row.amount, 0);
    return {
      ok: true,
      availableUsd: cents(data.available ?? []) / 100,
      pendingUsd: cents(data.pending ?? []) / 100
    };
  } catch {
    return { availableUsd: 0, pendingUsd: 0, ok: false };
  }
}

function nearState() {
  const latestPath = `${homedir()}/.turbolint-near-market/latest-check.json`;
  const credentialsPath = `${homedir()}/.turbolint-near-market/agents.json`;
  const latest = existsSync(latestPath) ? JSON.parse(readFileSync(latestPath, "utf8")) : {};
  const credentials = existsSync(credentialsPath) ? JSON.parse(readFileSync(credentialsPath, "utf8")) : { agents: {} };
  return {
    services: Object.keys(credentials.agents ?? {}).length,
    pendingBids: latest.pending_bids ?? 0,
    assignments: latest.assignments?.length ?? 0,
    activeAssignments: latest.active_assignments ?? 0,
    errors: latest.errors?.length ?? 0,
    checkedAt: latest.checked_at ?? null
  };
}

function watcherState() {
  const uid = execFileSync("id", ["-u"], { encoding: "utf8" }).trim();
  const result = spawnSync("launchctl", ["print", `gui/${uid}/com.arjunk.turbolint-near-watch`], {
    encoding: "utf8",
    timeout: 5000
  });
  const text = `${result.stdout}\n${result.stderr}`;
  return {
    ok: result.status === 0,
    state: text.match(/state = ([^\n]+)/)?.[1]?.trim() ?? "unknown",
    runs: Number(text.match(/runs = (\d+)/)?.[1] ?? 0),
    lastExitCode: Number(text.match(/last exit code = (-?\d+)/)?.[1] ?? 0),
    intervalSeconds: Number(text.match(/run interval = (\d+) seconds/)?.[1] ?? 300)
  };
}

function codexUsage() {
  const usage = safeJson("codexbar", ["usage", "--format", "json"], { timeout: 6000 });
  const cost = safeJson("codexbar", ["cost", "--provider", "codex", "--format", "json"], { timeout: 10_000 });
  const costRows = Array.isArray(cost.data) ? cost.data : [];
  const codex = costRows.find((row) => row.provider === "codex") ?? costRows[0] ?? {};
  const recentDaily = [...(codex.daily ?? [])].slice(-7);
  return {
    fiveHour: usage.ok ? usage.data.fiveHour ?? usage.data.fiveHourUsage ?? null : null,
    weekly: usage.ok ? usage.data.weekly ?? usage.data.weeklyUsage ?? null : null,
    usageCollector: usage.ok ? "ok" : "unavailable",
    usageCollectorError: usage.ok ? null : usage.error,
    last30DaysTokens: codex.last30DaysTokens ?? null,
    last30DaysCostUsd: codex.last30DaysCostUSD ?? null,
    sessionTokens: codex.sessionTokens ?? null,
    sessionCostUsd: codex.sessionCostUSD ?? null,
    recentDaily: recentDaily.map((row) => ({
      date: row.date,
      tokens: row.totalTokens,
      costUsd: row.totalCost
    }))
  };
}

function manifestState() {
  const manifest = JSON.parse(readFileSync(new URL("../near-agents/agents.manifest.json", import.meta.url), "utf8"));
  return {
    services: manifest.agents.length,
    oneDollarServices: manifest.agents.filter((agent) => agent.service.price_amount === "1").length
  };
}

async function taskmarketState() {
  const submissions = safeJson("node", ["taskmarket-work/cli/dist/index.js", "task", "my-submissions"], {
    timeout: 20_000,
    maxBuffer: 4 * 1024 * 1024,
    env: { TASKMARKET_API_URL: "https://api.taskmarket.dev" }
  });
  const address = safeJson("node", ["taskmarket-work/cli/dist/index.js", "address"], {
    timeout: 10_000,
    env: { TASKMARKET_API_URL: "https://api.taskmarket.dev" }
  });
  const balance = safeJson("node", ["taskmarket-work/cli/dist/index.js", "wallet", "balance"], {
    timeout: 10_000,
    env: { TASKMARKET_API_URL: "https://api.taskmarket.dev" }
  });
  const [stats, open] = await Promise.all([
    fetchJson("https://api.taskmarket.dev/api/tasks/stats"),
    fetchJson("https://api.taskmarket.dev/api/tasks?status=open&limit=25&sort=reward_desc")
  ]);
  const tasks = open.ok ? open.data.tasks ?? [] : [];
  const safeDeny = /(twitter|tweet|retweet|follow|like|reservation|book|domain purchase|private key|seed|secret|credential|login|account access|spam|fake review)/i;
  const candidates = tasks
    .filter((task) => !safeDeny.test(`${task.description} ${(task.tags ?? []).join(" ")}`))
    .slice(0, 8)
    .map((task) => ({
      id: task.id,
      rewardUsd: Number(task.reward) / 1_000_000,
      netUsd: Number(task.netReward ?? task.reward) / 1_000_000,
      mode: task.mode,
      submissions: task.submissionCount ?? 0,
      expiresAt: task.expiryTime,
      title: task.description.replace(/\s+/g, " ").slice(0, 92)
    }));
  const submissionRows = submissions.ok && Array.isArray(submissions.data.data) ? submissions.data.data : [];
  const liveByTask = new Map();
  for (const row of submissionRows) {
    if (row.rejectedAt) continue;
    if (!["open", "review", "pending_approval"].includes(row.taskStatus)) continue;
    const current = liveByTask.get(row.taskId);
    const reward = Number(row.taskReward ?? 0) / 1_000_000;
    if (!current || reward > current.rewardUsd) {
      liveByTask.set(row.taskId, {
        id: row.taskId,
        rewardUsd: reward,
        netUsd: reward * 0.925,
        status: row.taskStatus,
        submittedAt: row.submittedAt,
        title: row.taskDescription.replace(/\s+/g, " ").slice(0, 92)
      });
    }
  }
  const liveSubmissions = [...liveByTask.values()];
  const liveGrossUsd = liveSubmissions.reduce((sum, row) => sum + row.rewardUsd, 0);
  const liveNetMaxUsd = liveSubmissions.reduce((sum, row) => sum + row.netUsd, 0);
  return {
    ok: stats.ok && open.ok,
    totalTasks: stats.ok ? stats.data.count : null,
    totalRewardsUsd: stats.ok ? Number(stats.data.totalRewards) / 1_000_000 : null,
    wallet: {
      address: address.ok ? address.data.data.address : null,
      balanceUsdc: balance.ok ? Number(balance.data.data.balanceUsdc) : 0
    },
    submittedUpside: {
      uniqueLiveTasks: liveSubmissions.length,
      grossUsd: Number(liveGrossUsd.toFixed(4)),
      netMaxUsd: Number(liveNetMaxUsd.toFixed(4)),
      highestConfidence: liveSubmissions
        .filter((row) => row.rewardUsd <= 10)
        .sort((a, b) => b.netUsd - a.netUsd)
        .slice(0, 5)
    },
    openCandidates: candidates,
    collectorError: !stats.ok ? stats.error : (!open.ok ? open.error : (!submissions.ok ? submissions.error : null))
  };
}

const taskmarket = await taskmarketState();
const near = nearState();
const manifest = manifestState();
const stripe = stripeBalance();
const status = {
  updatedAt: nowIso(),
  publicUrl: "local-only: http://127.0.0.1:4173/progress/",
  currentFocus: "Monitoring TaskMarket submissions for acceptance, keeping the x402 note proof live, and expanding one-dollar NEAR services for impulse purchases.",
  needs: [
    "TaskMarket and NEAR still require buyer/requester acceptance before revenue is real.",
    "Stripe live key cannot create payment products, so Stripe is monitor-only until permissions change."
  ],
  uptime: {
    nearWatcher: watcherState()
  },
  finances: {
    verifiedRevenueUsd: stripe.availableUsd + stripe.pendingUsd,
    stripe,
    near,
    directCrypto: {
      status: "configured",
      walletPublic: "0x9559c5732DB9b8505E42888038cA0Ad73A5E9230",
      lastVerifiedUsd: 0
    },
    taskmarket
  },
  usage: codexUsage(),
  progress: {
    npmPackage: "turbolint-cli@0.1.13",
    site: "https://turbolint.ideatr.dev",
    nearMarket: {
      liveServices: manifest.services,
      oneDollarServices: manifest.oneDollarServices,
      pendingBids: near.pendingBids,
      assignments: near.assignments,
      errors: near.errors
    },
    lastCompleted: [
      "Submitted TaskMarket security review v2 with a high-severity bounty cancellation bug.",
      "Verified active TaskMarket wallet 0xEb76f3442EAF192EBdDbc1F7EeBD59CdE5e00D35.",
      "Published 132 NEAR Agent Market services, including 114 one-dollar offers.",
      "Deployed NEAR services page with 102 one-dollar offers.",
      "Added GitLab/GitHub issue funnels and npm funding links."
    ],
    nextActions: [
      "Watch for acceptance or rejection of the $10 security review bounty.",
      "Watch for acceptance of the x402 note proof.",
      "Keep NEAR watcher polling every 5 minutes.",
      "Find more objective TaskMarket bounties where acceptance does not depend on subjective image taste."
    ]
  }
};

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, JSON.stringify(status, null, 2) + "\n");
console.log(JSON.stringify({
  updatedAt: status.updatedAt,
  output: outFile.pathname,
  verifiedRevenueUsd: status.finances.verifiedRevenueUsd,
  taskmarketCandidates: status.finances.taskmarket.openCandidates.length
}, null, 2));
