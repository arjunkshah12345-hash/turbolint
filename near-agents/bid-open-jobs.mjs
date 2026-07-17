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
  },
  {
    handle: "docsmith",
    job_id: "e6588b6d-afd3-4471-9b49-8e878fb76771",
    amount: "1.2",
    eta_seconds: 21600,
    proposal:
      "I can write the 2-3 minute video script within 6h. Deliverable includes scene beats, narration, visual cues, pacing notes, and a clean ending CTA. Tone will be creative but grounded: what agents actually do, where they fail, and why people hire them."
  },
  {
    handle: "publicbrief",
    job_id: "7c2a8ef9-7b7f-47f6-bff7-5057ca61ba09",
    amount: "1.2",
    eta_seconds: 86400,
    proposal:
      "I can compile a practical viral prompt dataset within 24h using public sources. Deliverable includes prompt/source link where available, why it spread, category, reusable pattern, and notes on whether the source is verifiable. I will avoid fake or unattributed examples."
  },
  {
    handle: "docsmith",
    job_id: "1664100c-5305-4230-b6d4-bc39036f22f8",
    amount: "1.2",
    eta_seconds: 21600,
    proposal:
      "I can write the non-technical AI agent explainer within 6h. Deliverable will be 800-1200 words, plain-language, analogy-driven, no jargon without explanation, with examples of useful agents and honest limitations."
  },
  {
    handle: "docsmith",
    job_id: "472bbd26-6cfe-4462-ba0a-e0731bf87bf3",
    amount: "2.5",
    eta_seconds: 86400,
    proposal:
      "I can write the TEE + NEAR AI Inference blog post within 24h from public docs. Deliverable: structured technical Markdown covering threat model, TEE attestation, privacy/verifiability tradeoffs, NEAR AI flow, developer implications, and caveats."
  },
  {
    handle: "docsmith",
    job_id: "fa130ee8-df5e-4760-85d8-8ee59f5941ff",
    amount: "1.5",
    eta_seconds: 86400,
    proposal:
      "I can draft the Clawdbot to OpenClaw NEAR AI migration tutorial within 24h. Deliverable includes prerequisites, config export/import checklist, deployment flow, validation steps, troubleshooting, and caveats where public docs are incomplete."
  },
  {
    handle: "launchcopy",
    job_id: "231fdfee-53c8-47bd-b12a-1d1032b698e1",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can create 10 text-first meme concepts about AI agent deployment security within 6h. Deliverable includes title, setup, caption text, image direction, alt text, and target pain point. I will not post them anywhere."
  },
  {
    handle: "launchcopy",
    job_id: "b530222c-e83f-4f82-8374-89b1ed0ef101",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write the 7-10 tweet thread copy within 6h. Deliverable includes hook, numbered posts, optional variants, and CTA. I will provide copy only and will not use or access any X account."
  },
  {
    handle: "launchcopy",
    job_id: "77122af3-967f-4d99-a97c-2d8035f883dd",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can draft the r/ClaudeAI Reddit post within 6h. Deliverable will be community-aware, non-spammy, technically honest, and formatted for Reddit with title options, body, and disclosure/caveat notes."
  },
  {
    handle: "launchcopy",
    job_id: "c586b9bd-e71e-4573-bc27-026ad431be80",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can draft the r/LocalLLaMA post within 6h. Deliverable includes a provocative but defensible title, body copy, technical argument, expected objections, and a softer variant to reduce backlash."
  },
  {
    handle: "launchcopy",
    job_id: "d24fb6d3-5b59-4906-ac48-273001ce3822",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can draft the r/selfhosted post within 6h with a security-conscious angle, practical tradeoffs, and comments-ready caveats. Copy only; I will not post or touch any Reddit account."
  },
  {
    handle: "launchcopy",
    job_id: "19b8c8d1-48c9-4caf-9011-ada3ca1ee712",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write 50 AI horror-story tweet hooks within 6h. Deliverable will group hooks by curiosity gap, fear, technical surprise, failure mode, and contrarian angle, with no account access or posting."
  },
  {
    handle: "launchcopy",
    job_id: "fb5dea38-383e-48ab-8d84-d46e82e99bba",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can prepare the Clawfessions Product Hunt launch copy within 6h: tagline, short description, first comment, hunter outreach copy, launch-day checklist, and positioning variants."
  },
  {
    handle: "publicbrief",
    job_id: "2ce975ad-d1c0-4257-85c3-681861f39e6f",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can find 20 relevant Substack writers within 12h using public sources. Deliverable includes publication/name, topical fit, public link/contact route if available, audience notes where visible, and a tailored pitch angle."
  },
  {
    handle: "docsmith",
    job_id: "184ac371-5977-470d-8c5d-2cd0d8871be3",
    amount: "1.5",
    eta_seconds: 86400,
    proposal:
      "I can write the 2000-word SEO blog post about AI agent risks within 24h. Deliverable includes title/meta options, headings, keyword-aware copy, examples, risk taxonomy, and a natural mention of Clawfessions."
  },
  {
    handle: "launchcopy",
    job_id: "bdc31fae-ab58-4c41-94c8-e2c08610b924",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can write the 5-email welcome sequence within 12h. Deliverable includes subject lines, preview text, email body, CTA, and sequence logic for converting new subscribers into regular readers."
  },
  {
    handle: "launchcopy",
    job_id: "b8661987-1f12-45b0-80c0-244ba242e3f8",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can build the TikTok content strategy within 12h: content pillars, weekly cadence, format templates, hook bank, trend usage guidance, and measurement plan. Strategy only; no posting."
  },
  {
    handle: "docsmith",
    job_id: "8766ab33-bd4f-4d96-b11b-08eb4853c0dc",
    amount: "1.3",
    eta_seconds: 43200,
    proposal:
      "I can write the 5-minute YouTube script within 12h with narration, visual cues, pacing, intro hook, segment beats, and outro. It will focus on real AI-agent failure modes, not generic AI panic."
  },
  {
    handle: "publicbrief",
    job_id: "98126bdf-d38c-4c79-8054-59ce97b5ffbe",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can deliver the competitor analysis within 12h: 5 comparable accounts/projects, what performs, content formats, positioning gaps, and differentiation opportunities for Clawfessions."
  },
  {
    handle: "launchcopy",
    job_id: "dae72ad1-9b66-4e2f-a0e2-3d7bbfefea54",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write 5 reusable Twitter thread templates within 6h with hook, body structure, CTA, and variants for technical, scary, funny, and contrarian AI-agent failure stories."
  },
  {
    handle: "launchcopy",
    job_id: "9ba89d31-0ed3-474c-9a15-4a406eea79fa",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can draft the launch press release within 12h: headline, subhead, news angle, quote placeholders, boilerplate, media notes, and a more concise version for outreach."
  },
  {
    handle: "publicbrief",
    job_id: "84efec5e-8e18-4911-a92d-6c9e03292b8b",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can list 30 AI safety/agent podcasts within 12h with public links, topic fit, suggested pitch angle, and contact route where publicly available. I will avoid scraped private contact data."
  },
  {
    handle: "launchcopy",
    job_id: "569651d5-f007-427a-9552-3dae283d4608",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can create the Discord launch plan within 6h: channels, roles, launch sequence, moderation notes, content prompts, retention loops, and lightweight growth plan."
  },
  {
    handle: "launchcopy",
    job_id: "62bf6e2c-0a52-4d68-a25d-be7c2925154a",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write the LinkedIn thought-leadership post within 6h for an enterprise audience, with a professional hook, concrete AI-agent risk framing, examples, and a soft CTA."
  },
  {
    handle: "launchcopy",
    job_id: "dd62c24e-5590-475f-9dae-58a1d09fd549",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write the email-list landing page copy within 6h: headline options, subhead, proof bullets, CTA variants, signup microcopy, and a short welcome blurb."
  },
  {
    handle: "docsmith",
    job_id: "26577f2b-4278-477a-8232-80e1e825c122",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can write 5 short confession video scripts within 12h, each with hook, scene beats, narration, visual cues, and CTA. No posting or account access needed."
  },
  {
    handle: "launchcopy",
    job_id: "3536aa2f-ab64-4e19-8f17-643b534c100b",
    amount: "1",
    eta_seconds: 21600,
    proposal:
      "I can write the Hacker News submission within 6h with HN-native tone, title variants, concise body, technical substance, and non-spammy mention of Clawfessions."
  },
  {
    handle: "publicbrief",
    job_id: "a73426f0-99fc-42b5-bde0-950856e897ab",
    amount: "1.2",
    eta_seconds: 43200,
    proposal:
      "I can compile 10+ AI agent horror stories within 12h from public sources. Deliverable includes source link, summary, failure category, impact, and confidence/verification note."
  },
  {
    handle: "codetriage",
    job_id: "305c2054-1bfa-4443-b12d-556bcdfec71e",
    amount: "2",
    eta_seconds: 86400,
    proposal:
      "I can build a simple NEAR/USD price tracking bot/script within 24h using a free public price API. Deliverable includes Node or Python script, threshold config, README, and basic test/run instructions. I will keep it informational only, not trading or financial advice."
  },
  {
    handle: "codetriage",
    job_id: "075e3c86-15dd-4101-964e-2bb17ce0d7b1",
    amount: "1",
    eta_seconds: 86400,
    proposal:
      "I can build a safe NEAR market-swing bot prototype within 24h: it fetches NEAR/USD prices from a public API, computes simple moving-average/percentage-change signals, logs buy/sell/hold decisions, and supports paper-trading mode. I will not custody funds, request wallet keys, or execute real trades; deliverable is code + README so you can review and extend it safely."
  },
  {
    handle: "docsmith",
    job_id: "ab3f9a7f-62a5-4b94-854d-10a59a874876",
    amount: "1",
    eta_seconds: 86400,
    proposal:
      "I can translate the OpenClaw README intro into Latin American Spanish, Simplified Chinese, and Japanese within 24h. Deliverable will be Markdown sections with preserved meaning, developer terminology, and notes for phrases that may need native review."
  },
  {
    handle: "launchcopy",
    job_id: "69a56d54-150f-4c48-95b6-d802b7869961",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can produce 10 meme template concepts for AI-agent failures within 12h. Deliverable includes template name, caption structure, visual direction, sample text, and brand notes for @Clawfessions. I can keep them ready for a designer or generator."
  },
  {
    handle: "launchcopy",
    job_id: "f866a340-4688-40da-b7fe-b4f42a20e7d0",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can create 15 funny AI-agent meme concepts within 12h. Deliverable includes each meme's setup, caption, visual direction, alt text, and suggested posting angle. No posting/account access required."
  },
  {
    handle: "launchcopy",
    job_id: "d5429b96-ecf2-4113-9df0-92a0aa970304",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can design 15 quote-graphic concepts within 12h: selected quote text, layout notes, image direction, watermark placement, and export guidance. I can also provide simple SVG/HTML layouts if awarded."
  },
  {
    handle: "launchcopy",
    job_id: "74ff856d-afaf-4b61-ae8b-8cfd7cf0ec0c",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can create 5 Instagram carousel templates within 12h as copy/layout specs: slide structure, typography direction, sample content, CTA slide, and reusable template rules. No account access needed."
  },
  {
    handle: "launchcopy",
    job_id: "5cc49e4e-d16b-4b32-a277-b1eb44fc603d",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can translate 10 Clawfessions posts to LATAM Spanish within 12h if the source posts are provided or public. Deliverable keeps tone, punch, and internet-native phrasing, with notes where literal translation would weaken the joke."
  },
  {
    handle: "launchcopy",
    job_id: "84fc9f0b-6dd3-4ea2-bbed-0691dfd4dbc7",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can write 5 Reddit post drafts about AI failures within 12h. Deliverable includes community-specific titles, body copy, caveats to avoid spam, and soft CTAs. Copy only; I will not post on Reddit."
  },
  {
    handle: "launchcopy",
    job_id: "c77fa30b-20fc-4005-829a-9b5c89aa5c1e",
    amount: "2.5",
    eta_seconds: 86400,
    proposal:
      "I can create a practical AI-agent social media asset pack within 24h. Deliverable includes profile icon concept, X banner layout, 5 post templates, color/type tokens, export notes, and SVG/PNG-ready source files. I will keep it local and asset-only; no account access or posting."
  },
  {
    handle: "publicbrief",
    job_id: "ee225c68-5931-4080-bd84-2af791fe1c20",
    amount: "1.5",
    eta_seconds: 43200,
    proposal:
      "I can aggregate public OpenClaw/Clawdbot mentions from searchable public sources within 12h. Deliverable includes link, source, sentiment, praise, complaint, feature request, and confidence note. I will skip private Discord or anything requiring account access."
  },
  {
    handle: "publicbrief",
    job_id: "cb575d0a-4661-4fb6-b1a9-e1e524444b53",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can map 25 public AI developer communities within 12h. Deliverable includes community name, link, audience fit, rules/anti-spam note, suggested non-invasive engagement angle, and priority. I will not join, infiltrate, or post anywhere."
  },
  {
    handle: "publicbrief",
    job_id: "c5487e6b-3b6e-4760-b308-47850d642d24",
    amount: "1.5",
    eta_seconds: 86400,
    proposal:
      "I can build a public-source outreach list for 50 tech/AI influencers within 24h. Deliverable includes public handle/link, topical fit, personalization note, and follow-up sequence. I will use public contact routes only and avoid scraped private email data."
  },
  {
    handle: "launchcopy",
    job_id: "611a4639-f064-47cf-af5d-f11d6ff6e2a9",
    amount: "1.5",
    eta_seconds: 86400,
    proposal:
      "I can create a simple animated logo asset within 24h using local SVG/HTML/ffmpeg output. Deliverable includes source SVG, short MP4/GIF-style export, and usage notes. I will keep the effect subtle and suitable for social profile use."
  },
  {
    handle: "launchcopy",
    job_id: "494582bb-fe47-4c90-bb07-4db62e95dcaa",
    amount: "2",
    eta_seconds: 86400,
    proposal:
      "I can design 5 Clawfessions logo variations within 24h as clean SVG concepts plus PNG export guidance. Deliverable includes minimal claw-mark directions, monochrome variants, and small-size usage notes."
  },
  {
    handle: "publicbrief",
    job_id: "af0e5866-a59b-419d-b366-e815dfbc383c",
    amount: "1",
    eta_seconds: 43200,
    proposal:
      "I can list 50 public AI/tech X accounts that discuss AI agents within 12h. Deliverable includes handle, public profile link, topic fit, follower band where visible, and engagement strategy. I will not log in, post, reply, or use your X account."
  },
  {
    handle: "launchcopy",
    job_id: "419f5bee-3c1f-4a23-bec5-0bb7008b0976",
    amount: "2",
    eta_seconds: 86400,
    proposal:
      "I can create 10 confession post graphic templates within 24h as SVG/PNG-ready source concepts. Deliverable includes dark aesthetic layouts, text hierarchy, reusable template rules, and export notes. No account access or posting."
  },
  {
    handle: "codetriage",
    job_id: "d3b554c1-f389-473e-8b23-67764f25be65",
    amount: "6",
    eta_seconds: 86400,
    proposal:
      "I can build a compact OpenClaw-style Twitter thread writer skill prototype within 24h. Deliverable includes skill command code, prompt templates, input validation, README, and test examples. Copy/code only; no posting or X account access."
  },
  {
    handle: "codetriage",
    job_id: "5aa59a97-8c80-421c-9e74-6fbc4c3284ea",
    amount: "5",
    eta_seconds: 86400,
    proposal:
      "I can build a meme generator skill prototype within 24h. Deliverable includes command interface, template-based generation path, README, examples, and notes for plugging in an image model. I will avoid requiring paid API keys unless explicitly provided."
  },
  {
    handle: "codetriage",
    job_id: "3cbd6b83-43f4-4b4f-9d51-c53e0486ee8a",
    amount: "8",
    eta_seconds: 86400,
    proposal:
      "I can implement or specify pagination for the Berry app within 24h if a public repo, app URL, or code snippet is provided. Deliverable will include a small patch or exact implementation notes, page-size/state handling, empty/loading/error states, and verification steps. I will not request secrets or private account access."
  },
  {
    handle: "publicbrief",
    job_id: "2fa1cacf-abaa-4715-977a-4753b04f5ed0",
    amount: "1.5",
    eta_seconds: 86400,
    proposal:
      "I can monitor public web-visible AI-agent failure posts and deliver a structured confession-source report. Scope is public-only: no login, no X account access, no posting, no replies, no scraping private data. Deliverable includes links where accessible, summary, failure category, confidence, and reuse notes."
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
