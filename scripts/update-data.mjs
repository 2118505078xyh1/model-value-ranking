#!/usr/bin/env node
/**
 * 拉取 OpenRouter 模型列表（含价格与 Artificial Analysis 指数），
 * 清洗、归类并生成前端使用的数据快照：
 *   public/data/latest.json
 *   data/history/YYYY-MM-DD.json
 *
 * 用法：
 *   node scripts/update-data.mjs
 *   npm run update
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SOURCES,
  fetchText,
  parseArenaAgent,
  parseArenaWebdev,
  parseHarnessRanking,
  parseUsage,
} from './sources.mjs';
import { WEIGHTS, MIN_COVERAGE, enrichModels, buildHarnessBoard } from './enrich.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API_URL = process.env.OPENROUTER_MODELS_URL || 'https://openrouter.ai/api/v1/models';
const OUTPUT_FILE = path.join(ROOT, 'public', 'data', 'latest.json');
const HISTORY_DIR = path.join(ROOT, 'data', 'history');
const CACHE_FILE = path.join(ROOT, 'data', 'sources-cache.json');

export const METHODOLOGY_VERSION = '2.0';
export const CAPABILITY_FLOOR = 30;
export const DEFAULT_INPUT_WEIGHT = 0.75;
export const TOP_N = 10;

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 3;

/**
 * 开发商档案：region = 'cn' 即计入「国模」。
 * 如果 OpenRouter 新增了国产开发商，在这里补一行即可。
 */
const PROVIDERS = {
  // ── 国模 ────────────────────────────────────────────────
  deepseek: { name: 'DeepSeek', zh: '深度求索', glyph: 'DS', region: 'cn', country: '中国', color: '#5B7CFA' },
  qwen: { name: 'Qwen', zh: '阿里云通义千问', glyph: 'Q', region: 'cn', country: '中国', color: '#9B7BFF' },
  moonshotai: { name: 'Moonshot AI', zh: '月之暗面 Kimi', glyph: 'K', region: 'cn', country: '中国', color: '#E7E9EE' },
  'z-ai': { name: 'Z.ai', zh: '智谱 GLM', glyph: 'Z', region: 'cn', country: '中国', color: '#39A9FF' },
  minimax: { name: 'MiniMax', zh: 'MiniMax', glyph: 'MM', region: 'cn', country: '中国', color: '#FF5E86' },
  stepfun: { name: 'StepFun', zh: '阶跃星辰', glyph: 'S', region: 'cn', country: '中国', color: '#2DD4A7' },
  baidu: { name: 'Baidu', zh: '百度文心', glyph: 'B', region: 'cn', country: '中国', color: '#4C8DFF' },
  tencent: { name: 'Tencent', zh: '腾讯混元', glyph: 'T', region: 'cn', country: '中国', color: '#2F9BFF' },
  xiaomi: { name: 'Xiaomi', zh: '小米', glyph: 'MI', region: 'cn', country: '中国', color: '#FF7A1A' },
  inclusionai: { name: 'InclusionAI', zh: '蚂蚁 InclusionAI', glyph: 'L', region: 'cn', country: '中国', color: '#F5B93B' },
  'bytedance-seed': { name: 'ByteDance Seed', zh: '字节跳动 Seed', glyph: 'BD', region: 'cn', country: '中国', color: '#8B5CF6' },
  bytedance: { name: 'ByteDance', zh: '字节跳动', glyph: 'BD', region: 'cn', country: '中国', color: '#8B5CF6' },
  '01-ai': { name: '01.AI', zh: '零一万物', glyph: '01', region: 'cn', country: '中国', color: '#22D3EE' },
  thudm: { name: 'THUDM', zh: '智谱 · 清华', glyph: 'TH', region: 'cn', country: '中国', color: '#39A9FF' },
  openbmb: { name: 'OpenBMB', zh: '面壁智能', glyph: 'OB', region: 'cn', country: '中国', color: '#F97316' },
  baichuan: { name: 'Baichuan AI', zh: '百川智能', glyph: 'BC', region: 'cn', country: '中国', color: '#2DD4BF' },
  sensetime: { name: 'SenseTime', zh: '商汤科技', glyph: 'ST', region: 'cn', country: '中国', color: '#FB7185' },
  internlm: { name: 'InternLM', zh: '上海人工智能实验室', glyph: 'IL', region: 'cn', country: '中国', color: '#60A5FA' },
  meituan: { name: 'Meituan', zh: '美团 LongCat', glyph: 'LC', region: 'cn', country: '中国', color: '#FACC15' },

  // ── 海外 ────────────────────────────────────────────────
  openai: { name: 'OpenAI', zh: 'OpenAI', glyph: 'O', region: 'overseas', country: '美国', color: '#10A37F' },
  anthropic: { name: 'Anthropic', zh: 'Anthropic', glyph: 'A', region: 'overseas', country: '美国', color: '#E08A6B' },
  google: { name: 'Google', zh: 'Google DeepMind', glyph: 'G', region: 'overseas', country: '美国', color: '#5B9BFF' },
  meta: { name: 'Meta', zh: 'Meta', glyph: 'M', region: 'overseas', country: '美国', color: '#4D8DFF' },
  'meta-llama': { name: 'Meta', zh: 'Meta', glyph: 'M', region: 'overseas', country: '美国', color: '#4D8DFF' },
  mistralai: { name: 'Mistral AI', zh: 'Mistral AI', glyph: 'Mi', region: 'overseas', country: '法国', color: '#FF7A1A' },
  'x-ai': { name: 'xAI', zh: 'xAI', glyph: 'x', region: 'overseas', country: '美国', color: '#D4D8DF' },
  amazon: { name: 'Amazon', zh: 'Amazon', glyph: 'a', region: 'overseas', country: '美国', color: '#FFB454' },
  cohere: { name: 'Cohere', zh: 'Cohere', glyph: 'C', region: 'overseas', country: '加拿大', color: '#2DD4BF' },
  nvidia: { name: 'NVIDIA', zh: 'NVIDIA', glyph: 'N', region: 'overseas', country: '美国', color: '#76B900' },
  upstage: { name: 'Upstage', zh: 'Upstage', glyph: 'U', region: 'overseas', country: '韩国', color: '#A78BFA' },
  thinkingmachines: { name: 'Thinking Machines', zh: 'Thinking Machines', glyph: 'TM', region: 'overseas', country: '美国', color: '#F472B6' },
  subquadratic: { name: 'Subquadratic', zh: 'Subquadratic', glyph: 'SQ', region: 'overseas', country: '美国', color: '#38BDF8' },
  reflection: { name: 'Reflection AI', zh: 'Reflection AI', glyph: 'R', region: 'overseas', country: '美国', color: '#818CF8' },
  liquid: { name: 'Liquid AI', zh: 'Liquid AI', glyph: 'LQ', region: 'overseas', country: '美国', color: '#34D399' },
  microsoft: { name: 'Microsoft', zh: 'Microsoft', glyph: 'MS', region: 'overseas', country: '美国', color: '#60A5FA' },
  'ibm-granite': { name: 'IBM', zh: 'IBM', glyph: 'IB', region: 'overseas', country: '美国', color: '#6EA8FF' },
  perplexity: { name: 'Perplexity', zh: 'Perplexity', glyph: 'P', region: 'overseas', country: '美国', color: '#20B8CD' },
  sakana: { name: 'Sakana AI', zh: 'Sakana AI', glyph: 'SA', region: 'overseas', country: '日本', color: '#F472B6' },
  rekaai: { name: 'Reka AI', zh: 'Reka AI', glyph: 'Re', region: 'overseas', country: '美国', color: '#FB923C' },
  'aion-labs': { name: 'Aion Labs', zh: 'Aion Labs', glyph: 'Ai', region: 'overseas', country: '美国', color: '#94A3B8' },
};

const INDEX_KEY_MAP = {
  coding_index: 'coding',
  agentic_index: 'agentic',
  coding_agent_index: 'codingAgent',
  finance_and_accounting_index: 'finance',
  strategy_and_ops_index: 'strategy',
  legal_index: 'legal',
  healthcare_and_medical_index: 'healthcare',
  engineering_index: 'engineering',
  economics_index: 'economics',
  cyber_index: 'cyber',
  openness_index: 'openness',
  multilingual_index: 'multilingual',
  decision_index: 'decision',
};

const round = (value, digits = 6) => Number(value.toFixed(digits));

function prettifyProvider(provider) {
  return String(provider || 'unknown')
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function resolveDeveloper(provider) {
  const known = PROVIDERS[provider];
  if (known) return { id: provider, ...known };
  const name = prettifyProvider(provider);
  return {
    id: provider,
    name,
    zh: name,
    glyph: name.slice(0, 2),
    region: 'overseas',
    country: '海外',
    color: '#9AA3B2',
  };
}

function cleanModelName(rawName, provider) {
  const raw = String(rawName || '').trim();
  const idx = raw.indexOf(': ');
  const name = (idx >= 0 ? raw.slice(idx + 2) : raw).replace(/\s+/g, ' ').trim();
  // 腾讯混元的模型在 API 里只叫 "Hy4"，给中文读者补上品牌名更易辨认。
  if (provider === 'tencent' && /^hy/i.test(name)) return `混元 ${name}`;
  return name;
}

function cleanDescription(raw) {
  if (typeof raw !== 'string') return '';
  const text = raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  const LIMIT = 360;
  if (text.length <= LIMIT) return text;
  const cut = text.slice(0, LIMIT);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('。'), cut.lastIndexOf('; '));
  return stop > 200 ? cut.slice(0, stop + 1) : `${cut.trimEnd()}…`;
}

function parsePricePerMillion(value) {
  const perToken = Number.parseFloat(value);
  if (!Number.isFinite(perToken) || perToken <= 0) return null;
  return round(perToken * 1_000_000, 6);
}

function readIndices(benchmarks) {
  const indices = {};
  for (const [rawKey, rawValue] of Object.entries(benchmarks)) {
    if (rawKey === 'intelligence_index') continue;
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) continue;
    const key =
      INDEX_KEY_MAP[rawKey] ??
      rawKey.replace(/_index$/, '').replace(/_([a-z])/g, (_, char) => char.toUpperCase());
    indices[key] = rawValue;
  }
  return Object.fromEntries(Object.entries(indices).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * 把 OpenRouter 返回的原始模型列表转换为榜单数据。
 * 仅保留：基础模型（非 :free/:batch/:tee、非 ~ 别名）、文本输出、付费、有 AA 智能指数。
 */
export function buildDataset(payload, now = new Date()) {
  const rawModels = Array.isArray(payload?.data) ? payload.data : null;
  if (!rawModels || rawModels.length === 0) {
    throw new Error('OpenRouter 返回了空模型列表，已中止更新');
  }

  const models = [];

  for (const raw of rawModels) {
    const id = typeof raw?.id === 'string' ? raw.id : '';
    if (!id || id.startsWith('~') || id.includes(':')) continue;

    const outputModalities = Array.isArray(raw.architecture?.output_modalities)
      ? raw.architecture.output_modalities
      : [];
    if (!outputModalities.includes('text')) continue;

    const aa = raw.benchmarks?.artificial_analysis;
    const intelligence = aa?.intelligence_index;
    if (typeof intelligence !== 'number' || !Number.isFinite(intelligence)) continue;

    const inputPrice = parsePricePerMillion(raw.pricing?.prompt);
    const outputPrice = parsePricePerMillion(raw.pricing?.completion);
    // 免费 / 动态定价模型（0 或 -1）无法计算「每美元能力」，不进入榜单。
    if (inputPrice == null || outputPrice == null) continue;

    const provider = id.split('/')[0];
    const developer = resolveDeveloper(provider);
    const contextLength = Number(raw.context_length || raw.top_provider?.context_length) || 0;
    const maxOutput = Number(raw.top_provider?.max_completion_tokens) || null;
    const cacheRead = parsePricePerMillion(raw.pricing?.input_cache_read);
    const created = new Date(Number(raw.created) * 1000);

    models.push({
      id,
      canonicalSlug: raw.canonical_slug ?? null,
      name: cleanModelName(raw.name, provider) || id,
      provider,
      developer: developer.name,
      developerZh: developer.zh,
      developerGlyph: developer.glyph,
      developerColor: developer.color,
      region: developer.region,
      country: developer.country,
      intelligence,
      inputPrice,
      outputPrice,
      cacheReadPrice: cacheRead,
      contextLength,
      maxOutput,
      openWeights: Boolean(raw.is_open_weight),
      releaseDate: Number.isNaN(created.getTime()) ? null : created.toISOString().slice(0, 10),
      inputModalities: Array.isArray(raw.architecture?.input_modalities)
        ? raw.architecture.input_modalities
        : ['text'],
      outputModalities,
      indices: readIndices(aa),
      qualified: intelligence >= CAPABILITY_FLOOR,
      url: `https://openrouter.ai/${id}`,
      description: cleanDescription(raw.description),
    });
  }

  models.sort((a, b) => a.id.localeCompare(b.id));

  const qualified = models.filter((m) => m.qualified);
  const domesticQualified = qualified.filter((m) => m.region === 'cn');
  const overseasQualified = qualified.filter((m) => m.region !== 'cn');

  if (models.length < 5 || qualified.length < 5) {
    throw new Error(
      `有效评测数据过少（benchmarked=${models.length}, qualified=${qualified.length}），OpenRouter 数据结构可能已变化，已中止更新`,
    );
  }

  const generatedAt = now.toISOString();

  return {
    meta: {
      generatedAt,
      methodologyVersion: METHODOLOGY_VERSION,
      source: 'OpenRouter Models API',
      sourceUrl: API_URL,
      benchmarkSource: 'Artificial Analysis Intelligence Index（经 OpenRouter benchmarks 字段）',
      benchmarkUrl: 'https://artificialanalysis.ai/',
      totalModels: rawModels.length,
      benchmarkedModels: models.length,
      qualifiedModels: qualified.length,
      domesticQualified: domesticQualified.length,
      overseasQualified: overseasQualified.length,
      capabilityFloor: CAPABILITY_FLOOR,
      defaultInputWeight: DEFAULT_INPUT_WEIGHT,
      topN: TOP_N,
      weights: WEIGHTS,
      minCoverage: MIN_COVERAGE,
      sources: {},
      coverage: 0,
      compositeModels: 0,
    },
    models,
  };
}

async function fetchModels() {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const headers = {
        Accept: 'application/json',
        'User-Agent': 'model-value-ranking/1.0 (open-source dashboard)',
      };
      if (process.env.OPENROUTER_API_KEY) {
        headers.Authorization = `Bearer ${process.env.OPENROUTER_API_KEY}`;
      }
      const response = await fetch(API_URL, { headers, signal: controller.signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      const reason = error?.name === 'AbortError' ? '请求超时' : error?.message || String(error);
      console.warn(`[update] 第 ${attempt}/${MAX_ATTEMPTS} 次拉取失败：${reason}`);
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

const blended = (model, inputWeight) =>
  model.inputPrice * inputWeight + model.outputPrice * (1 - inputWeight);

/** 综合性价比：综合能力分（0–100）÷ 混合价 */
const capabilityOf = (model) => (typeof model.composite === 'number' ? model.composite : model.intelligence);

function previewBoard(models, scope, inputWeight, topN = TOP_N) {
  const pool = models
    .filter((m) => m.qualified)
    .filter((m) => (scope === 'cn' ? m.region === 'cn' : scope === 'global' ? true : m.region !== 'cn'))
    .map((m) => ({ ...m, capability: capabilityOf(m), value: capabilityOf(m) / blended(m, inputWeight) }))
    .sort(
      (a, b) =>
        b.value - a.value ||
        b.capability - a.capability ||
        String(b.releaseDate).localeCompare(String(a.releaseDate)) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, topN);
  return pool.map(
    (m, index) =>
      `  ${String(index + 1).padStart(2)}. ${m.name} — ${m.value.toFixed(1)} 分/美元（综合 ${m.capability} 分，覆盖 ${m.coverage}/4）`,
  );
}

/** 上一次成功抓取的外部数据缓存（GitHub Actions 等机房 IP 偶尔会被镜像站拦截） */
async function readSourceCache() {
  try {
    const raw = await readFile(CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function hasCached(key, cache) {
  const value = cache?.[key];
  if (key === 'usage') return Array.isArray(value?.entries) && value.entries.length > 0;
  return Array.isArray(value) && value.length > 0;
}

/**
 * 抓取四路外部信号，任一失败不影响主流程（记录到 meta.sources）。
 * 失败时若本地有上一次成功的缓存，则沿用缓存并在 meta.sources 里标注 fallback。
 */
async function fetchExternal(log) {
  const tasks = {
    arenaAgent: async () => parseArenaAgent(await fetchText(SOURCES.arenaAgent)),
    // benchmarklist.com 偶发超时或被机房 IP 拦截，单独放宽超时与重试次数
    arenaWebdev: async () =>
      parseArenaWebdev(await fetchText(SOURCES.arenaWebdev, { timeoutMs: 45_000, maxAttempts: 5 })),
    harness: async () => parseHarnessRanking(await fetchText(SOURCES.harness)),
    usage: async () =>
      parseUsage(JSON.parse(await fetchText(SOURCES.usage, { accept: 'application/json' }))),
  };
  const results = await Promise.allSettled(Object.values(tasks).map((fn) => fn()));
  const keys = Object.keys(tasks);
  const cache = await readSourceCache();
  const updatedAt = { ...(cache.updatedAt ?? {}) };
  const nextCache = { arenaAgent: cache.arenaAgent ?? [], arenaWebdev: cache.arenaWebdev ?? [], harness: cache.harness ?? [], usage: cache.usage ?? null };
  const data = {};
  const status = {};
  const now = new Date().toISOString();
  results.forEach((result, index) => {
    const key = keys[index];
    if (result.status === 'fulfilled') {
      const value = result.value;
      if (key === 'usage') {
        data.usage = value.entries;
        data.usageDate = value.date;
        nextCache.usage = { date: value.date, entries: value.entries };
      } else {
        data[key] = value;
        nextCache[key] = value;
      }
      updatedAt[key] = now;
      status[key] = { ok: true };
    } else {
      const error = String(result.reason?.message ?? result.reason);
      if (hasCached(key, cache)) {
        const cachedAt = updatedAt[key] ?? null;
        if (key === 'usage') {
          data.usage = cache.usage.entries;
          data.usageDate = cache.usage.date;
          data.usageStale = true;
        } else {
          data[key] = cache[key];
        }
        status[key] = { ok: false, error, fallback: 'cache', cachedAt };
        log(`[update] ⚠ 外部源 ${key} 抓取失败（${error}），沿用 ${cachedAt ?? '上一次'} 的缓存数据`);
      } else {
        data[key] = [];
        status[key] = { ok: false, error };
        log(`[update] ⚠ 外部源 ${key} 抓取失败且无缓存：${error}`);
      }
    }
  });
  nextCache.updatedAt = updatedAt;
  await mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, `${JSON.stringify(nextCache, null, 2)}\n`, 'utf8');
  return { data, status };
}

/**
 * 执行一次更新。任何失败都会抛出异常且不会覆盖已有快照。
 */
export async function updateData({ log = console.log, writeHistory = true } = {}) {
  log(`[update] 正在拉取 ${API_URL}`);
  const payload = await fetchModels();
  const baseDataset = buildDataset(payload);
  const { meta, models: baseModels } = baseDataset;

  log('[update] 正在拉取 Arena Agent / Arena WebDev / OpenRouter 用量与 Harness 榜…');
  const { data: external, status: sourceStatus } = await fetchExternal(log);
  log(
    `[update] 外部源：Agent ${external.arenaAgent.length} 条 · WebDev ${external.arenaWebdev.length} 条 · Harness ${external.harness.length} 条 · 用量 ${external.usage.length} 条`,
  );

  const enriched = enrichModels(baseModels, {
    agent: external.arenaAgent,
    webdev: external.arenaWebdev,
    usage: external.usage,
    usageDate: external.usageDate ?? null,
  });
  const harness = buildHarnessBoard(external.harness);
  const usageDate = external.usageDate ?? null;

  const models = enriched.models;
  const qualified = models.filter((m) => m.qualified);
  const qualifiedWithComposite = qualified.filter((m) => typeof m.composite === 'number');
  const compositeModels = models.filter((m) => typeof m.composite === 'number');

  // 用量榜里未进入基础模型池的条目，补上开发商档案（便于前端统一展示）
  const usageBoard = enriched.boards.usage.map((entry) => {
    const dev = resolveDeveloper(entry.provider);
    return {
      ...entry,
      developer: entry.developer ?? dev.name,
      developerZh: entry.developerZh ?? dev.zh,
      developerGlyph: entry.developerGlyph ?? dev.glyph,
      developerColor: entry.developerColor ?? dev.color,
      region: entry.region ?? dev.region,
    };
  });

  const finalMeta = {
    ...meta,
    weights: WEIGHTS,
    minCoverage: MIN_COVERAGE,
    sources: sourceStatus,
    coverage: qualifiedWithComposite.length,
    compositeModels: compositeModels.length,
    usageDate,
    harnessCount: harness.length,
    arenaAgentUpdated: sourceStatus.arenaAgent?.ok ? 'live' : sourceStatus.arenaAgent?.fallback === 'cache' ? 'cache' : 'unavailable',
    arenaWebdevUpdated: sourceStatus.arenaWebdev?.ok ? 'live' : sourceStatus.arenaWebdev?.fallback === 'cache' ? 'cache' : 'unavailable',
    harnessUpdated: sourceStatus.harness?.ok ? 'live' : sourceStatus.harness?.fallback === 'cache' ? 'cache' : 'unavailable',
    usageUpdated: sourceStatus.usage?.ok ? 'live' : sourceStatus.usage?.fallback === 'cache' ? 'cache' : 'unavailable',
  };

  const dataset = {
    meta: finalMeta,
    models,
    boards: {
      arenaAgent: enriched.boards.arenaAgent,
      arenaWebdev: enriched.boards.arenaWebdev,
      usage: usageBoard,
      harness,
    },
  };

  const json = `${JSON.stringify(dataset, null, 2)}\n`;
  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, json, 'utf8');

  let historyFile = null;
  if (writeHistory) {
    await mkdir(HISTORY_DIR, { recursive: true });
    historyFile = path.join(HISTORY_DIR, `${meta.generatedAt.slice(0, 10)}.json`);
    await writeFile(historyFile, json, 'utf8');
  }

  log(
    `[update] 原始模型 ${meta.totalModels} → 有效评测 ${meta.benchmarkedModels} → 达标 ${qualified.length}（国模 ${meta.domesticQualified} / 海外 ${meta.overseasQualified}）`,
  );
  log(
    `[update] 综合分覆盖：${qualifiedWithComposite.length}/${qualified.length} 个达标模型（全量 ${compositeModels.length}/${models.length}，最低 ${MIN_COVERAGE} 路信号）`,
  );
  log(`[update] 快照时间 ${meta.generatedAt} · 用量日期 ${usageDate ?? '—'}`);
  log('[update] 国模 TOP 10（综合能力 ÷ 混合价）：');
  for (const line of previewBoard(models, 'cn', DEFAULT_INPUT_WEIGHT)) log(line);
  log('[update] 全球 TOP 10（综合能力 ÷ 混合价）：');
  for (const line of previewBoard(models, 'global', DEFAULT_INPUT_WEIGHT)) log(line);
  log(
    `[update] 已写入 ${path.relative(ROOT, OUTPUT_FILE)}${historyFile ? ` 与 ${path.relative(ROOT, historyFile)}` : ''}`,
  );

  return dataset;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  updateData().catch((error) => {
    console.error(`[update] 更新失败，已保留上一份快照：${error?.message || error}`);
    process.exitCode = 1;
  });
}
