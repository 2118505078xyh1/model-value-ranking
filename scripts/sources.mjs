/**
 * 外部榜单数据源抓取与解析。
 *
 * 说明：Arena 官网（arena.ai）受 Cloudflare 保护，服务端直连会被 403 拦截，
 * 因此这里从两个公开镜像站点抓取同一份榜单数据：
 *   - benchlm.ai        → Arena Agent 榜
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
  harness: 'https://openrouter.ai/apps/category/coding',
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

// ── OpenRouter Coding Agents（harness）调用量榜 ──────────────

/** 把 Next.js 页面内嵌的 flight 数据块拼接成纯文本 */
function extractFlightText(html) {
  const chunks = [];
  for (const match of String(html).matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      chunks.push(JSON.parse(match[1]));
    } catch {
      // 忽略无法解析的数据块
    }
  }
  return chunks.join('');
}

/** 从 flight 文本中取出 `"key":[...]` 的 JSON 数组（按括号配对截取） */
function extractFlightArray(text, key) {
  const keyIndex = text.indexOf(`"${key}":[`);
  if (keyIndex < 0) return null;
  const start = text.indexOf('[', keyIndex);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * OpenRouter 应用榜「Coding Agents」分类（今日）：按 token 调用量排序的 harness / 编程智能体榜单。
 * 页面为服务端渲染，数据内嵌在 flight 数据块的 apps 数组中，结构与
 * /api/frontend/v1/public/stats/rankings/apps 的 day 数组一致。
 */
export function parseHarnessRanking(html) {
  const flight = extractFlightText(html);
  const apps = extractFlightArray(flight, 'apps');
  if (!Array.isArray(apps) || apps.length === 0) {
    throw new Error('OpenRouter Coding Agents 榜解析失败：未找到 apps 数据');
  }
  const entries = apps
    .map((item) => {
      const app = item?.app ?? {};
      const slug = app.slug ? String(app.slug) : null;
      return {
        name: String(app.title ?? '').trim(),
        tokens: Number(item?.total_tokens) || 0,
        requests: Number(item?.total_requests) || 0,
        categories: Array.isArray(app.categories) ? app.categories.map(String) : [],
        url: slug ? `https://openrouter.ai/apps/${slug}` : app.origin_url || app.main_url || null,
      };
    })
    .filter((entry) => entry.name && entry.tokens > 0)
    .sort((a, b) => b.tokens - a.tokens || b.requests - a.requests || a.name.localeCompare(b.name))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
  if (entries.length === 0) throw new Error('OpenRouter Coding Agents 榜解析失败：没有有效条目');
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
