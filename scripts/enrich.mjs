/**
 * 综合能力分构建：
 *   - 把 AA 智能指数、Arena Agent、Arena WebDev、OpenRouter 当日调用量
 *     四路信号分别换算成「榜内百分位（0–100）」，再加权求和，避免量纲互相污染。
 *   - 权重：AA 40% + Arena Agent 20% + Arena WebDev 20% + 调用量 20%。
 *   - 某一路缺失时，按剩余可用权重归一化，并记录 coverage（覆盖几路）。
 */

export const WEIGHTS = { aa: 0.4, agent: 0.2, webdev: 0.2, usage: 0.2 };

/** 至少拿到几路信号才计算综合分（AA 之外至少还要有一路外部信号） */
export const MIN_COVERAGE = 2;

const EFFORT_WORDS = /\b(max|high|xhigh|medium|low|default fallback|thinking|reasoning|non-thinking|preview)\b/g;

/** 归一化模型名：去括号档位、去 effort 词、只留字母数字 */
export function normKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(EFFORT_WORDS, ' ')
    .replace(/[^a-z0-9]/g, '');
}

/** 把结尾的 8 位日期 YYYYMMDD 压成 MMDD，让 "…-20261214" 与 "…-1214" 对齐 */
function collapseDate(key) {
  const m = key.match(/^(.*?)(20\d{2})(\d{2})(\d{2})$/);
  return m ? `${m[1]}${m[3]}${m[4]}` : key;
}

function keyVariants(value) {
  const k = normKey(value);
  if (!k) return [];
  return [...new Set([k, collapseDate(k)])];
}

/** 从 OpenRouter 模型记录生成用于匹配的键集合 */
function baseLookupKeys(model) {
  const keys = new Set();
  const idPart = model.id.includes('/') ? model.id.split('/').slice(1).join('/') : model.id;
  const slugPart = model.canonicalSlug && model.canonicalSlug.includes('/')
    ? model.canonicalSlug.split('/').slice(1).join('/')
    : model.canonicalSlug;
  for (const raw of [model.id, idPart, model.name, model.canonicalSlug, slugPart]) {
    if (!raw) continue;
    for (const k of keyVariants(raw)) keys.add(k);
  }
  return keys;
}

/** 在基础模型集合上建索引，供外部榜单匹配 */
export function buildMatcher(baseModels) {
  const byKey = new Map();
  for (const model of baseModels) {
    for (const key of baseLookupKeys(model)) {
      if (!byKey.has(key)) byKey.set(key, model);
    }
  }
  return function match(entry) {
    const candidates = [];
    if (entry.name) candidates.push(...keyVariants(entry.name));
    if (entry.slug) candidates.push(...keyVariants(entry.slug));
    for (const key of candidates) {
      if (byKey.has(key)) return byKey.get(key);
    }
    return null;
  };
}

/** 合并同一个模型的多个档位配置，保留最高分那条 */
function bestPerModel(entries, scoreField, nameField = 'name') {
  const map = new Map();
  for (const entry of entries) {
    const key = normKey(entry[nameField]);
    if (!key) continue;
    const current = map.get(key);
    if (!current || (entry[scoreField] ?? 0) > (current[scoreField] ?? 0)) map.set(key, entry);
  }
  return [...map.values()];
}

/** 百分位：value 在 values 中的位置（0–100），中点法处理并列 */
export function percentile(value, sortedValues) {
  const n = sortedValues.length;
  if (!n) return null;
  let below = 0;
  let equal = 0;
  for (const item of sortedValues) {
    if (item < value) below += 1;
    else if (item === value) equal += 1;
  }
  return Math.round(((below + equal / 2) / n) * 1000) / 10;
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

/** 用量榜里没匹配到基础模型的条目：用 slug 拼一个可读名称 */
function slugToName(slug) {
  const raw = String(slug || '');
  const [vendor, ...rest] = raw.includes('/') ? raw.split('/') : ['', raw];
  const tail = rest
    .join('/')
    .replace(/-20\d{6}$/, '')
    .replace(/-v(?=\d)/i, ' V')
    .replace(/[-_]+/g, ' ')
    .trim();
  const fixed = {
    glm: 'GLM',
    deepseek: 'DeepSeek',
    minimax: 'MiniMax',
    pplx: 'PPLX',
    ai: 'AI',
    vl: 'VL',
    r1: 'R1',
  };
  const name = tail
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (fixed[lower]) return fixed[lower];
      if (lower.startsWith('gpt')) return 'GPT' + word.slice(3);
      if (lower.startsWith('qwen')) return 'Qwen' + word.slice(4);
      return word.replace(/^[a-z]/, (char) => char.toUpperCase());
    })
    .join(' ');
  // 与主榜命名保持一致：腾讯混元的模型补中文品牌名
  return vendor === 'tencent' && /^hy/i.test(name) ? `混元 ${name}` : name;
}

/**
 * 把外部榜单数据挂到基础模型上，并计算综合能力分。
 * @param {object[]} baseModels buildDataset 生成的模型数组
 * @param {{agent:object[], webdev:object[], usage:object[], usageDate:string}} extras
 */
export function enrichModels(baseModels, extras) {
  const match = buildMatcher(baseModels);

  // 每个模型只保留最高档位
  const agentBoard = bestPerModel(extras.agent ?? [], 'index');
  const webdevBoard = bestPerModel(extras.webdev ?? [], 'elo');

  // 用量：按 provider+模型 聚合
  const usageEntries = extras.usage ?? [];
  const usageByKey = new Map();
  for (const entry of usageEntries) {
    for (const key of keyVariants(entry.slug)) {
      if (!usageByKey.has(key)) usageByKey.set(key, entry);
    }
  }

  // 各榜的分数数组（用于百分位）
  const agentScores = agentBoard.map((e) => e.index).sort((a, b) => a - b);
  const webdevScores = webdevBoard.map((e) => e.elo).sort((a, b) => a - b);
  const usageScores = usageEntries.map((e) => e.tokens).sort((a, b) => a - b);
  const aaScores = baseModels.map((m) => m.intelligence).sort((a, b) => a - b);

  // 建立 id → 外部记录 的映射（一次遍历）
  const agentById = new Map();
  for (const entry of agentBoard) {
    const hit = match(entry);
    if (hit) agentById.set(hit.id, entry);
  }
  const webdevById = new Map();
  for (const entry of webdevBoard) {
    const hit = match(entry);
    if (hit) webdevById.set(hit.id, entry);
  }
  const usageById = new Map();
  for (const model of baseModels) {
    for (const key of baseLookupKeys(model)) {
      if (usageByKey.has(key)) {
        usageById.set(model.id, usageByKey.get(key));
        break;
      }
    }
  }
  let covered = 0;
  const enriched = baseModels.map((model) => {
    const agent = agentById.get(model.id) ?? null;
    const webdev = webdevById.get(model.id) ?? null;
    const usage = usageById.get(model.id) ?? null;

    const components = {
      aa: percentile(model.intelligence, aaScores),
      agent: agent ? percentile(agent.index, agentScores) : null,
      webdev: webdev ? percentile(webdev.elo, webdevScores) : null,
      usage: usage ? percentile(usage.tokens, usageScores) : null,
    };

    let weightSum = 0;
    let scoreSum = 0;
    for (const [key, weight] of Object.entries(WEIGHTS)) {
      const value = components[key];
      if (value == null) continue;
      weightSum += weight;
      scoreSum += weight * value;
    }
    const coverage = Object.values(components).filter((v) => v != null).length;
    const composite = coverage >= MIN_COVERAGE && weightSum > 0 ? round1(scoreSum / weightSum) : null;
    if (composite != null) covered += 1;

    return {
      ...model,
      arenaAgent: agent
        ? {
            rank: agent.rank,
            index: agent.index,
            sessions: agent.sessions,
            costPerTask: agent.costPerTask,
            confidence: agent.confidence,
          }
        : null,
      arenaWebdev: webdev
        ? { rank: webdev.rank, elo: webdev.elo, votes: webdev.votes }
        : null,
      usage: usage
        ? {
            date: extras.usageDate ?? null,
            tokens: usage.tokens,
            requests: usage.requests,
            rank: usage.rank,
          }
        : null,
      components,
      composite,
      coverage,
    };
  });

  return {
    models: enriched,
    boards: {
      arenaAgent: [...agentBoard].sort((a, b) => b.index - a.index).slice(0, 20).map((e) => ({
        name: e.name,
        developer: e.developer,
        index: e.index,
        rank: e.rank,
        sessions: e.sessions,
        costPerTask: e.costPerTask,
        modelId: match(e)?.id ?? null,
      })),
      arenaWebdev: [...webdevBoard].sort((a, b) => b.elo - a.elo).slice(0, 20).map((e) => ({
        name: e.name,
        elo: e.elo,
        rank: e.rank,
        votes: e.votes,
        modelId: match(e)?.id ?? null,
      })),
      usage: usageEntries.slice(0, 20).map((e) => {
        const slugKeys = new Set(keyVariants(e.slug));
        const hit = baseModels.find((m) =>
          [...baseLookupKeys(m)].some((k) => slugKeys.has(k)),
        );
        return {
          slug: e.slug,
          provider: e.provider,
          name: hit?.name ?? slugToName(e.slug),
          developer: hit?.developer ?? null,
          developerZh: hit?.developerZh ?? null,
          developerGlyph: hit?.developerGlyph ?? null,
          developerColor: hit?.developerColor ?? null,
          region: hit?.region ?? null,
          tokens: e.tokens,
          requests: e.requests,
          rank: e.rank,
          modelId: hit?.id ?? null,
        };
      }),
    },
    coverage: covered,
    total: enriched.length,
  };
}

/** harness 榜：每个 harness 取最高分配置 */
export function buildHarnessBoard(entries) {
  const byHarness = new Map();
  for (const entry of entries) {
    const key = entry.harness;
    const current = byHarness.get(key);
    if (!current) {
      byHarness.set(key, { harness: key, score: entry.score, config: entry.config, configurations: 1 });
    } else {
      current.configurations += 1;
      if (entry.score > current.score) {
        current.score = entry.score;
        current.config = entry.config;
      }
    }
  }
  return [...byHarness.values()]
    .sort((a, b) => b.score - a.score)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}
