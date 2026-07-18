const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const number = new Intl.NumberFormat("en-US");

function text(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function list(id, items, render) {
  const element = document.getElementById(id);
  if (!element) return;
  element.innerHTML = "";
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "task";
    row.innerHTML = render(item);
    element.appendChild(row);
  }
}

function usageLabel(value, fallback) {
  if (!value) return fallback;
  if (typeof value === "string") return value;
  if (typeof value === "number") return `${Math.round(value * 100)}%`;
  if (value.percentUsed != null) return `${Math.round(value.percentUsed)}%`;
  if (value.used != null && value.limit != null) return `${number.format(value.used)} / ${number.format(value.limit)}`;
  return "available";
}

async function main() {
  const response = await fetch("./status.json", { cache: "no-store" });
  const data = await response.json();

  text("updated", `Updated ${new Date(data.updatedAt).toLocaleString()}`);
  text("focus", data.currentFocus);
  text("revenue", money.format(data.finances.verifiedRevenueUsd ?? 0));
  text("near-services", number.format(data.progress.nearMarket.liveServices ?? 0));
  text("near-sub", `${number.format(data.progress.nearMarket.oneDollarServices ?? 0)} one-dollar services live`);
  text("task-count", number.format(data.finances.taskmarket.totalTasks ?? 0));
  text("task-rewards", `${money.format(data.finances.taskmarket.totalRewardsUsd ?? 0)} escrowed lifetime rewards`);

  const watcher = data.uptime.nearWatcher ?? {};
  text("watcher", watcher.state === "not running" && watcher.lastExitCode === 0 ? "OK" : watcher.state ?? "?");
  text("watcher-sub", `${number.format(watcher.runs ?? 0)} runs, every ${watcher.intervalSeconds ?? 300}s, exit ${watcher.lastExitCode ?? "?"}`);

  const usage = data.usage ?? {};
  text("usage-5h", usageLabel(usage.fiveHour, usage.usageCollector));
  text("usage-week", usageLabel(usage.weekly, usage.usageCollector));
  text("session-tokens", usage.sessionTokens == null ? "unknown" : number.format(usage.sessionTokens));
  text("cost-30d", usage.last30DaysCostUsd == null ? "unknown" : money.format(usage.last30DaysCostUsd));
  text("usage-note", usage.usageCollectorError ? `Limit collector note: ${usage.usageCollectorError}` : "Usage collector is reporting normally.");
  const barWidth = usage.weekly?.percentUsed ?? usage.fiveHour?.percentUsed ?? 0;
  document.getElementById("usage-bar").style.setProperty("--w", `${Math.min(100, Number(barWidth) || 0)}%`);

  const stripe = data.finances.stripe ?? {};
  text("stripe-available", money.format(stripe.availableUsd ?? 0));
  text("stripe-pending", money.format(stripe.pendingUsd ?? 0));
  text("near-bids", number.format(data.progress.nearMarket.pendingBids ?? 0));
  text("near-assignments", number.format(data.progress.nearMarket.assignments ?? 0));

  list("tasks", data.finances.taskmarket.openCandidates ?? [], (task) => `
    <div class="task-meta">
      <span>${money.format(task.netUsd)} net</span>
      <span>${task.mode}</span>
      <span>${number.format(task.submissions)} submissions</span>
    </div>
    <div class="task-title">${task.title}</div>
  `);

  list("needs", data.needs ?? [], (item) => `<div class="task-title">${item}</div>`);
  list("next-actions", data.progress.nextActions ?? [], (item) => `<div class="task-title">${item}</div>`);
  list("completed", data.progress.lastCompleted ?? [], (item) => `<div class="task-title">${item}</div>`);
}

main().catch((error) => {
  text("focus", `Dashboard failed to load: ${error.message}`);
});
