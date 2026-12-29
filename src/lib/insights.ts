import { formatCnCompact, formatContext, formatMultiplier, formatPrice, formatScore, formatValue } from './format';
import type { RankedModel, Scope, ScoredModel } from '../types';

export interface Insight {
  title: string;
  text: string;
}

export interface Pick {
  label: string;
  tone: 'lime' | 'blue' | 'violet' | 'amber' | 'rose';
  model: RankedModel;
  note: string;
}

const shortDeveloper = (model: RankedModel): string =>
  model.developerZh
    .replace(/\s*(Kimi|GLM)$/u, '')
    .replace(/\s*InclusionAI$/u, '')
    .trim();

const compositeOf = (model: RankedModel): number => (typeof model.composite === 'number' ? model.composite : 0);

/** 「榜单速读」：随榜单范围与用量配比实时生成三条结论 */
export function buildInsights(
  ranking: RankedModel[],
  scope: Scope,
  capabilityLeader: ScoredModel | null,
  capabilityFloor = 30,
): Insight[] {
  const insights: Insight[] = [];
  const leader = ranking[0];
  const second = ranking[1];
  if (!leader) return insights;

  if (second) {
    const gap = leader.value / second.value;
    if (gap >= 1.08) {
      insights.push({
        title: gap >= 2 ? '断层领跑' : '领跑全场',
        text: `${leader.name} 以 ${formatValue(leader.value)} 分/美元 居首（综合能力 ${formatScore(leader.composite)} 分），是第 2 名 ${second.name} 的 ${formatMultiplier(gap)}。`,
      });
    } else {
      insights.push({
        title: '榜首胶着',
        text: `${leader.name} 以 ${formatValue(leader.value)} 分/美元 险胜 ${second.name}（${formatValue(second.value)}），差距仅 ${((gap - 1) * 100).toFixed(1)}%。`,
      });
    }
  }

  if (scope === 'cn') {
    const qualifiedCount = ranking.filter((model) => model.qualified).length;
    insights.push({
      title: qualifiedCount === ranking.length ? '全员达标' : '达标情况',
      text:
        qualifiedCount === ranking.length
          ? `${ranking.length} 款上榜国模全部达到「主力线」（AA 智能指数 ≥ ${capabilityFloor} 且至少 2 路信号），没有凑数选手。`
          : `${qualifiedCount} 款达到「主力线」（AA 智能指数 ≥ ${capabilityFloor} 且至少 2 路信号），其余 ${ranking.length - qualifiedCount} 款按性价比指数递补入榜。`,
    });
  } else if (scope === 'global') {
    const cnModels = ranking.filter((model) => model.region === 'cn');
    if (cnModels.length === 0) {
      insights.push({
        title: '海外包揽',
        text: '本次全球十强中没有国产模型，海外厂商包揽全部席位。',
      });
    } else if (cnModels.length === ranking.length) {
      insights.push({
        title: '国模包揽',
        text: `全球十强全部来自中国厂商：${Array.from(new Set(cnModels.map(shortDeveloper))).join('、')}。`,
      });
    } else {
      const makers = Array.from(new Set(cnModels.map(shortDeveloper)));
      insights.push({
        title: `国模占 ${cnModels.length} 席`,
        text: `全球十强中，国产模型占 ${cnModels.length} 席（${makers.join('、')}）；按统一美元价格口径，国模在性价比上继续领跑。`,
      });
    }
  } else {
    const countries = Array.from(new Set(ranking.map((model) => model.country)));
    insights.push({
      title: '海外格局',
      text: `海外十强来自 ${countries.length} 个国家/地区：${
        countries.length > 4 ? `${countries.slice(0, 4).join('、')} 等` : countries.join('、')
      }。本榜已排除全部中国模型。`,
    });
  }

  const bestValueCapability = ranking.reduce((best, model) => {
    const current = compositeOf(model);
    const bestScore = compositeOf(best);
    if (current > bestScore) return model;
    if (current === bestScore && model.value > best.value) return model;
    return best;
  }, ranking[0]);

  if (capabilityLeader && typeof capabilityLeader.composite === 'number') {
    const leaderScore = capabilityLeader.composite;
    if (capabilityLeader.id === bestValueCapability.id) {
      insights.push({
        title: '能力担当',
        text: `榜内综合能力最强的是 ${bestValueCapability.name}（${formatScore(bestValueCapability.composite)} 分），同时也是全市场能力天花板，性价比 ${formatValue(bestValueCapability.value)} 分/美元。`,
      });
    } else {
      const ratio = capabilityLeader.blendedPrice / bestValueCapability.blendedPrice;
      insights.push({
        title: '能力担当',
        text: `榜内综合能力最强的是 ${bestValueCapability.name}（${formatScore(bestValueCapability.composite)} 分）；全市场能力天花板 ${capabilityLeader.name}（${formatScore(leaderScore)} 分）价格是它的 ${formatMultiplier(ratio)}。`,
      });
    }
  }

  return insights;
}

/** 「按需选型」：不同维度的速查推荐，尽量不重复同一模型 */
export function buildPicks(ranking: RankedModel[]): Pick[] {
  if (ranking.length === 0) return [];
  const used = new Set<string>();

  const take = (
    label: string,
    tone: Pick['tone'],
    pool: RankedModel[],
    note: (model: RankedModel) => string,
  ): Pick | null => {
    const picked = pool.find((model) => !used.has(model.id)) ?? pool[0];
    if (!picked) return null;
    used.add(picked.id);
    return { label, tone, model: picked, note: note(picked) };
  };

  const picks: Array<Pick | null> = [];

  picks.push(
    take('最值', 'lime', [...ranking], (model) => `性价比 ${formatValue(model.value)} 分/美元`),
  );
  picks.push(
    take(
      '最强',
      'blue',
      [...ranking].sort((a, b) => compositeOf(b) - compositeOf(a) || b.value - a.value),
      (model) => `综合能力 ${formatScore(model.composite)} 分 · 混合价 ${formatPrice(model.blendedPrice)}`,
    ),
  );

  const usagePool = ranking.filter((model) => model.usage != null);
  if (usagePool.length > 0) {
    picks.push(
      take(
        '最热',
        'violet',
        [...usagePool].sort((a, b) => (a.usage?.rank ?? 9999) - (b.usage?.rank ?? 9999)),
        (model) =>
          model.usage
            ? `当日调用第 ${model.usage.rank} 名 · ${formatCnCompact(model.usage.tokens)} tokens`
            : '',
      ),
    );
  }

  const openPool = ranking.filter((model) => model.openWeights);
  if (openPool.length > 0) {
    picks.push(
      take('开源', 'amber', openPool, (model) => `开放权重 · 综合能力 ${formatScore(model.composite)} 分`),
    );
  } else {
    picks.push(
      take(
        '低价',
        'amber',
        [...ranking].sort((a, b) => a.blendedPrice - b.blendedPrice),
        (model) => `混合价 ${formatPrice(model.blendedPrice)} · 综合能力 ${formatScore(model.composite)} 分`,
      ),
    );
  }

  picks.push(
    take(
      '长文',
      'rose',
      [...ranking].sort((a, b) => b.contextLength - a.contextLength || a.rank - b.rank),
      (model) => `上下文 ${formatContext(model.contextLength)} · 混合价 ${formatPrice(model.blendedPrice)}`,
    ),
  );

  return picks.filter((pick): pick is Pick => pick !== null);
}
