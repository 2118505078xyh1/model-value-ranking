/**
 * 外部榜单数据源抓取与解析。
 *
 * 说明：Arena 官网（arena.ai）受 Cloudflare 保护，服务端直连会被 403 拦截，
 * 因此这里从两个公开镜像站点抓取同一份榜单数据：
 *   - benchlm.ai      → Arena Agent 榜、AA Coding Agents（harness）榜
 *   - benchmarklist.com → Arena WebDev 榜
 * 镜像仅做数据搬运，评分口径仍以原始榜单为准。
 */
import { setTimeout as delay } from 'node:timers/promises';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const REQUEST_TIMEOUT_MS = 25_000;
const MAX_ATTEMPTS = 3;

export const SOURCES = {
  arenaAgent: 'https://benchlm.ai/benchmarks/arena-agent',
  arenaWebdev: 'https://benchmarklist.com/benchmarks/arena_ai_code/',
  aaCoding: 'https://benchlm.ai/benchmarks/aacodingagents',
  usage: 'https://openrouter.ai/api/frontend/v1/public/stats/rankings/models',
};

/** 抓取文本内容，失败重试 */
export async function fetchText(url, { accept = 'text/html', timeoutMs = REQUEST_TIMEOUT_MS, maxAttempts = MAX_ATTEMPTS } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        headers: {
          Accept: accept,
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': BROWSER_UA,
        },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      const reason = error?.name === 'AbortError' ? '请求超时' : error?.message || String(error);
      console.warn(`[sources] 第 ${attempt}/${maxAttempts} 次抓取失败 ${url}：${reason}`);
      if (attempt < maxAttempts) await delay(attempt * 1500);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

// ── HTML 解析工具 ──────────────────────────────────────────

function decodeEntities(text) {
  return String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&ndash;/g, '-')
    .replace(/&mdash;/g, '-')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** 取出页面中第 index 个表格的行（原始 HTML 单元格 + 纯文本） */
export function extractTables(html) {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((match) => {
    const rows = [...match[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) => {
      const cells = [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => cell[1]);
      return { html: cells, text: cells.map(decodeEntities) };
    });
    const captionMatch = match[0].match(/<caption[^>]*>([\s\S]*?)<\/caption>/);
    return { caption: captionMatch ? decodeEntities(captionMatch[1]) : '', rows };
  });
}

const toNumber = (value) => {
  const parsed = Number.parseFloat(String(value).replace(/[,$\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
};

// ── Arena Agent 榜 ─────────────────────────────────────────

/**
 * Arena Agent Capability Index：真实 Agent 会话能力分。
 * 模型名带 (Max) / (High) 等档位后缀，归一化时剥掉。
 */
export function parseArenaAgent(html) {
  const tables = extractTables(html);
  const table = tables.find((t) => t.rows.length > 20 && t.rows[0]?.text[2] === 'Index') ?? tables[0];
  if (!table) throw new Error('Arena Agent 榜单解析失败：未找到结果表');

  const entries = [];
  for (const row of table.rows.slice(1)) {
    const rank = toNumber(row.text[0]);
    const index = toNumber(row.text[2]);
    if (rank == null || index == null) continue;

    const cell = row.html[1] ?? '';
    const slug = (cell.match(/href="\/models\/([^"]+)"/) || [])[1] ?? '';
    const anchor = (cell.match(/<a[^>]*>([\s\S]*?)<\/a>/) || [])[1] ?? '';
    const developer = (cell.match(/<span[^>]*>([\s\S]*?)<\/span>/) || [])[1] ?? '';

    entries.push({
      rank,
      name: decodeEntities(anchor) || decodeEntities(row.text[1]),
      slug,
      developer: decodeEntities(developer),
      index,
      confidence: row.text[3] ?? null,
      sessions: toNumber(row.text[4]),
      costPerTask: toNumber(row.text[5]),
    });
  }
  if (entries.length === 0) throw new Error('Arena Agent 榜单解析失败：没有有效行');
  return entries;
}

// ── Arena WebDev 榜 ────────────────────────────────────────

/**
 * Arena WebDev Arena 的 ELO 榜（网站/App 生成能力）。
 * 页面有两张表：全体排名 + 开源/公开权重子集，只取第一张。
 * 模型名从 <a class="subject-name"> 提取（旁边还有配置 chip 会被误并入纯文本）。
 */
export function parseArenaWebdev(html) {
  const tables = extractTables(html);
  const table =
    tables.find((t) => t.rows.length > 20 && t.rows[0]?.text[2]?.includes('ELO')) ?? tables[0];
  if (!table) throw new Error('Arena WebDev 榜单解析失败：未找到结果表');

  const entries = [];
  for (const row of table.rows.slice(1)) {
    const rank = toNumber(row.text[0]);
    const elo = toNumber(row.text[2]);
    if (rank == null || elo == null) continue;

    const cell = row.html[1] ?? '';
    const anchorTag = cell.match(/<a class="subject-name"[^>]*>([\s\S]*?)<\/a>/) || cell.match(/<a[^>]*>([\s\S]*?)<\/a>/);
    const name = decodeEntities((anchorTag || [])[1] || row.text[1]);

    entries.push({
      rank,
      name,
      elo: Math.round(elo * 10) / 10,
      confidence: toNumber(row.text[3]),
      votes: toNumber(row.text[4]),
    });
  }
  if (entries.length === 0) throw new Error('Arena WebDev 榜单解析失败：没有有效行');
  return entries;
}

// ── AA Coding Agents（harness）榜 ─────────────────────────

/**
 * Artificial Analysis Coding Agents 榜：不同「harness / 编程智能体」配置的成绩。
 * 条目形如 "Claude Code - Claude Opus 5.6 (Max, Default Fallback)"，harness 名在后面。
 */
export function parseAaCoding(html) {
  const tables = extractTables(html);
  const table = tables.find((t) => t.rows.length > 20 && t.rows[0]?.text[2] === 'Score') ?? tables[0];
  if (!table) throw new Error('AA Coding Agents 榜单解析失败：未找到结果表');

  const entries = [];
  for (const row of table.rows.slice(1)) {
    const rank = toNumber(row.text[0]);
    const score = toNumber((row.text[2] ?? '').replace('%', ''));
    if (rank == null || score == null) continue;

    const cell = row.html[1] ?? '';
    const anchor = (cell.match(/<a[^>]*>([\s\S]*?)<\/a>/) || [])[1] ?? '';
    const harnessSpan = (cell.match(/<span[^>]*>([\s\S]*?)<\/span>/) || [])[1] ?? '';
    const config = decodeEntities(anchor) || decodeEntities(row.text[1]);
    const harness = decodeEntities(harnessSpan) || (config.split(' - ').pop() ?? config).trim();

    entries.push({ rank, config, harness, score });
  }
  if (entries.length === 0) throw new Error('AA Coding Agents 榜单解析失败：没有有效行');
  return entries;
}

// ── OpenRouter 当日调用量 ─────────────────────────────────

/**
 * OpenRouter 公开统计：按天统计每个模型的总 token 量与请求数。
 * 取最新一天，返回按 token 量降序的排行。
 */
export function parseUsage(json) {
  const rows = Array.isArray(json?.data) ? json.data : null;
  if (!rows || rows.length === 0) throw new Error('OpenRouter 用量数据为空');

  const dates = [...new Set(rows.map((row) => row.date))].sort();
  const latest = dates[dates.length - 1];
  const dayRows = rows.filter((row) => row.date === latest);

  const byModel = new Map();
  for (const row of dayRows) {
    const slug = row.model_permaslug || row.variant_permaslug;
    if (!slug) continue;
    const entry = byModel.get(slug) ?? {
      slug,
      provider: slug.split('/')[0],
      tokens: 0,
      requests: 0,
      variants: new Set(),
    };
    entry.tokens += Number(row.rankingMetricValue) || 0;
    entry.requests += Number(row.count) || 0;
    if (row.variant) entry.variants.add(row.variant);
    byModel.set(slug, entry);
  }

  const entries = [...byModel.values()]
    .map((entry) => ({
      slug: entry.slug,
      provider: entry.provider,
      tokens: entry.tokens,
      requests: entry.requests,
      variants: [...entry.variants],
    }))
    .sort((a, b) => b.tokens - a.tokens)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  return { date: latest.slice(0, 10), dates, entries };
}
