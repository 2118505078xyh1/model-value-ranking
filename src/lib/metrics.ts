import type { ModelRecord, RankedModel, Rankings, Scope, ScoredModel, SignalKey, SignalWeights } from '../types';

export const INPUT_WEIGHT_MIN = 10;
export const INPUT_WEIGHT_MAX = 90;
export const INPUT_WEIGHT_STEP = 5;

/** 常用输入 Token 占比预设：3:1、1:1、1:3 */
export const RATIO_PRESETS = [
  { label: '3 : 1', hint: '偏重输入', weight: 0.75 },
  { label: '1 : 1', hint: '均衡', weight: 0.5 },
  { label: '1 : 3', hint: '偏重输出', weight: 0.25 },
] as const;

/** 四路能力信号的展示元数据（顺序与权重口径一致） */
export const SIGNALS: Array<{ key: SignalKey; label: string; short: string; hint: string }> = [
  { key: 'aa', label: 'AA 智能指数', short: 'AA', hint: 'Artificial Analysis Intelligence Index' },
  { key: 'agent', label: 'Arena Agent', short: 'Agent', hint: 'Arena Agent Capability Index' },
  { key: 'webdev', label: 'Arena WebDev', short: 'WebDev', hint: 'Arena WebDev Arena ELO（前端 / 网站生成）' },
  { key: 'usage', label: '当日调用量', short: '调用量', hint: 'OpenRouter 当日 token 调用总量' },
];

export const DEFAULT_WEIGHTS: SignalWeights = { aa: 0.4, agent: 0.2, webdev: 0.2, usage: 0.2 };

export function clampInputWeight(weight: number): number {
  const percent = Math.min(INPUT_WEIGHT_MAX, Math.max(INPUT_WEIGHT_MIN, weight * 100));
  const snapped = Math.round(percent / INPUT_WEIGHT_STEP) * INPUT_WEIGHT_STEP;
  return snapped / 100;
}

export function blendedPrice(model: Pick<ModelRecord, 'inputPrice' | 'outputPrice'>, inputWeight: number): number {
  return model.inputPrice * inputWeight + model.outputPrice * (1 - inputWeight);
}

/** 综合能力分：未达标 / 信号不足按 0 处理 */
export function capabilityOf(model: Pick<ModelRecord, 'composite'>): number {
  return typeof model.composite === 'number' ? model.composite : 0;
}

export function valueIndex(
  model: Pick<ModelRecord, 'composite' | 'inputPrice' | 'outputPrice'>,
  inputWeight: number,
): number {
  const price = blendedPrice(model, inputWeight);
  return price > 0 ? capabilityOf(model) / price : 0;
}

export function scoreModel(model: ModelRecord, inputWeight: number): ScoredModel {
  const price = blendedPrice(model, inputWeight);
  return {
    ...model,
    blendedPrice: price,
    value: price > 0 ? capabilityOf(model) / price : 0,
  };
}

export function scoreModels(models: ModelRecord[], inputWeight: number): ScoredModel[] {
  return models.map((model) => scoreModel(model, inputWeight));
}

function compareByValue(a: ScoredModel, b: ScoredModel): number {
  return (
    b.value - a.value ||
    capabilityOf(b) - capabilityOf(a) ||
    String(b.releaseDate ?? '').localeCompare(String(a.releaseDate ?? '')) ||
    a.name.localeCompare(b.name)
  );
}

function inScope(model: Pick<ModelRecord, 'region'>, scope: Scope): boolean {
  if (scope === 'global') return true;
  if (scope === 'cn') return model.region === 'cn';
  return model.region !== 'cn';
}

/**
 * 生成某个范围的十强：
 * 先排达标且拿到综合能力分的「主力模型」（AA ≥ 30 且至少 2 路信号），
 * 若不足 10 个，再按性价比递补未达 AA 主力线但能算出综合分的模型。
 */
export function rankScored(scored: ScoredModel[], scope: Scope, topN = 10): RankedModel[] {
  const scoped = scored.filter((model) => inScope(model, scope));
  const withComposite = scoped.filter((model) => typeof model.composite === 'number');
  const primary = withComposite.filter((model) => model.qualified).sort(compareByValue);
  const fallback = withComposite.filter((model) => !model.qualified).sort(compareByValue);
  return [...primary, ...fallback].slice(0, topN).map((model, index) => ({ ...model, rank: index + 1 }));
}

export function getRankings(scored: ScoredModel[], topN = 10): Rankings {
  return {
    cn: rankScored(scored, 'cn', topN),
    global: rankScored(scored, 'global', topN),
    overseas: rankScored(scored, 'overseas', topN),
  };
}

/** 全市场能力天花板：综合能力分最高者；同分时混合价更低者优先 */
export function getCapabilityLeader(scored: ScoredModel[]): ScoredModel | null {
  const pool = scored.filter((model) => typeof model.composite === 'number');
  if (pool.length === 0) return null;
  return pool.reduce((best, model) => {
    const diff = capabilityOf(model) - capabilityOf(best);
    if (diff > 0) return model;
    if (diff === 0 && model.blendedPrice < best.blendedPrice) return model;
    return best;
  });
}

/** 某模型在全市场评测模型中的综合能力排名（1 起） */
export function getCapabilityRank(scored: ScoredModel[], modelId: string): number | null {
  const target = scored.find((model) => model.id === modelId);
  if (!target || typeof target.composite !== 'number') return null;
  return (
    1 +
    scored.filter(
      (model) => typeof model.composite === 'number' && model.composite > (target.composite as number),
    ).length
  );
}

/** 所有模型按全范围（不截断）的排名表，用于详情抽屉展示位次 */
export function getUnboundedRanks(scored: ScoredModel[], modelId: string, scope: Scope): { rank: number; total: number } | null {
  const scoped = scored.filter((model) => inScope(model, scope) && typeof model.composite === 'number');
  const pool = [
    ...scoped.filter((model) => model.qualified).sort(compareByValue),
    ...scoped.filter((model) => !model.qualified).sort(compareByValue),
  ];
  const index = pool.findIndex((model) => model.id === modelId);
  return index >= 0 ? { rank: index + 1, total: pool.length } : null;
}

export const SCOPES: Scope[] = ['cn', 'global', 'overseas'];

export type { RankedModel, Rankings };
