import type { ModelRecord, RankedModel, Rankings, Scope, ScoredModel } from '../types';

export const INPUT_WEIGHT_MIN = 10;
export const INPUT_WEIGHT_MAX = 90;
export const INPUT_WEIGHT_STEP = 5;

/** 常用输入 Token 占比预设：3:1、1:1、1:3 */
export const RATIO_PRESETS = [
  { label: '3 : 1', hint: '偏重输入', weight: 0.75 },
  { label: '1 : 1', hint: '均衡', weight: 0.5 },
  { label: '1 : 3', hint: '偏重输出', weight: 0.25 },
] as const;

export function clampInputWeight(weight: number): number {
  const percent = Math.min(INPUT_WEIGHT_MAX, Math.max(INPUT_WEIGHT_MIN, weight * 100));
  const snapped = Math.round(percent / INPUT_WEIGHT_STEP) * INPUT_WEIGHT_STEP;
  return snapped / 100;
}

export function blendedPrice(model: Pick<ModelRecord, 'inputPrice' | 'outputPrice'>, inputWeight: number): number {
  return model.inputPrice * inputWeight + model.outputPrice * (1 - inputWeight);
}

export function valueIndex(model: Pick<ModelRecord, 'intelligence' | 'inputPrice' | 'outputPrice'>, inputWeight: number): number {
  const price = blendedPrice(model, inputWeight);
  return price > 0 ? model.intelligence / price : 0;
}

export function scoreModel(model: ModelRecord, inputWeight: number): ScoredModel {
  const price = blendedPrice(model, inputWeight);
  return {
    ...model,
    blendedPrice: price,
    value: price > 0 ? model.intelligence / price : 0,
  };
}

export function scoreModels(models: ModelRecord[], inputWeight: number): ScoredModel[] {
  return models.map((model) => scoreModel(model, inputWeight));
}

function compareByValue(a: ScoredModel, b: ScoredModel): number {
  return (
    b.value - a.value ||
    b.intelligence - a.intelligence ||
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
 * 先排达标的「主力模型」（智能指数 ≥ 30），若不足 10 个，再按性价比递补未达标模型。
 */
export function rankScored(scored: ScoredModel[], scope: Scope, topN = 10): RankedModel[] {
  const scoped = scored.filter((model) => inScope(model, scope));
  const primary = scoped.filter((model) => model.qualified).sort(compareByValue);
  const fallback = scoped.filter((model) => !model.qualified).sort(compareByValue);
  return [...primary, ...fallback].slice(0, topN).map((model, index) => ({ ...model, rank: index + 1 }));
}

export function getRankings(scored: ScoredModel[], topN = 10): Rankings {
  return {
    cn: rankScored(scored, 'cn', topN),
    global: rankScored(scored, 'global', topN),
    overseas: rankScored(scored, 'overseas', topN),
  };
}

/** 全市场能力天花板：智能指数最高者；同分时混合价更低者优先 */
export function getCapabilityLeader(scored: ScoredModel[]): ScoredModel | null {
  if (scored.length === 0) return null;
  return scored.reduce((best, model) => {
    if (model.intelligence > best.intelligence) return model;
    if (model.intelligence === best.intelligence && model.blendedPrice < best.blendedPrice) return model;
    return best;
  });
}

/** 某模型在全市场 45 个评测模型中的能力排名（1 起） */
export function getCapabilityRank(scored: ScoredModel[], modelId: string): number | null {
  const target = scored.find((model) => model.id === modelId);
  if (!target) return null;
  return 1 + scored.filter((model) => model.intelligence > target.intelligence).length;
}

/** 所有模型按全范围（不截断）的排名表，用于详情抽屉展示位次 */
export function getUnboundedRanks(scored: ScoredModel[], modelId: string, scope: Scope): { rank: number; total: number } | null {
  const scoped = scored.filter((model) => inScope(model, scope));
  const pool = [...scoped.filter((m) => m.qualified).sort(compareByValue), ...scoped.filter((m) => !m.qualified).sort(compareByValue)];
  const index = pool.findIndex((model) => model.id === modelId);
  return index >= 0 ? { rank: index + 1, total: pool.length } : null;
}

export const SCOPES: Scope[] = ['cn', 'global', 'overseas'];

export type { RankedModel, Rankings };
