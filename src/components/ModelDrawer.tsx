import { useEffect } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { DeveloperAvatar } from './DeveloperAvatar';
import {
  formatCnCompact,
  formatContext,
  formatModalities,
  formatPercent,
  formatPrice,
  formatRatio,
  formatScore,
  formatTokens,
  formatValue,
} from '../lib/format';
import { SIGNALS } from '../lib/metrics';
import type { Rankings, Scope, ScoredModel, SignalWeights } from '../types';

const INDEX_LABELS: Record<string, string> = {
  codingAgent: '编程 Agent',
  coding: '编程',
  agentic: 'Agent 任务',
  strategy: '战略与运营',
  engineering: '工程',
  finance: '金融与会计',
  economics: '经济',
  legal: '法律',
  healthcare: '医疗与健康',
  cyber: '网络安全',
  multilingual: '多语言',
  openness: '开放性',
  decision: '决策',
};

const INDEX_ORDER = [
  'codingAgent',
  'coding',
  'agentic',
  'strategy',
  'engineering',
  'finance',
  'economics',
  'legal',
  'healthcare',
  'cyber',
  'multilingual',
  'openness',
  'decision',
];

const RANK_SCOPES: Array<{ scope: Scope; label: string; tone: string }> = [
  { scope: 'cn', label: '国模榜', tone: 'lime' },
  { scope: 'global', label: '全球榜', tone: 'blue' },
  { scope: 'overseas', label: '海外榜', tone: 'violet' },
];

interface ModelDrawerProps {
  model: ScoredModel | null;
  inputWeight: number;
  weights: SignalWeights;
  rankings: Rankings;
  capabilityRank: number | null;
  onClose: () => void;
}

export function ModelDrawer({ model, inputWeight, weights, rankings, capabilityRank, onClose }: ModelDrawerProps) {
  useEffect(() => {
    if (!model) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [model, onClose]);

  if (!model) return null;

  const ratioLabel = formatRatio(inputWeight);
  const inPct = Math.round(inputWeight * 100);
  const outPct = 100 - inPct;

  const topRanks = RANK_SCOPES.map(({ scope, label, tone }) => {
    const hit = rankings[scope].find((item) => item.id === model.id);
    return hit ? { label, tone, rank: hit.rank } : null;
  }).filter((item): item is { label: string; tone: string; rank: number } => item !== null);

  const domainKeys = [
    ...INDEX_ORDER.filter((key) => typeof model.indices[key] === 'number'),
    ...Object.keys(model.indices)
      .filter((key) => !INDEX_ORDER.includes(key) && typeof model.indices[key] === 'number')
      .sort(),
  ];
  const domains = domainKeys.map((key) => ({
    key,
    label: INDEX_LABELS[key] ?? key,
    value: model.indices[key],
  }));

  const inputCost = model.inputPrice * inputWeight;
  const outputCost = model.outputPrice * (1 - inputWeight);
  const inputCostShare = inputCost + outputCost > 0 ? inputCost / (inputCost + outputCost) : 0.5;

  const activeWeightSum = SIGNALS.reduce(
    (sum, signal) => sum + (model.components[signal.key] != null ? weights[signal.key] : 0),
    0,
  );
  const signalRows = SIGNALS.map((signal) => {
    let raw = '未上榜';
    if (signal.key === 'aa') raw = `AA 智能 ${model.intelligence}`;
    else if (signal.key === 'agent' && model.arenaAgent) raw = `指数 ${model.arenaAgent.index} · 第 ${model.arenaAgent.rank} 名`;
    else if (signal.key === 'webdev' && model.arenaWebdev) raw = `ELO ${model.arenaWebdev.elo} · 第 ${model.arenaWebdev.rank} 名`;
    else if (signal.key === 'usage' && model.usage) raw = `${formatCnCompact(model.usage.tokens)} tokens · 第 ${model.usage.rank} 名`;
    const percentile = model.components[signal.key];
    return {
      key: signal.key,
      label: signal.label,
      hint: signal.hint,
      raw,
      percentile,
      effectiveWeight: activeWeightSum > 0 && percentile != null ? weights[signal.key] / activeWeightSum : 0,
    };
  });

  return (
    <div className="drawer-root">
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />

      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="drawer-top">
          <div className="drawer-chips">
            {topRanks.map((item) => (
              <span key={item.label} className={`chip chip-${item.tone}`}>
                {item.label} #{item.rank}
              </span>
            ))}
            {capabilityRank ? <span className="chip chip-plain">能力第 {capabilityRank} 名</span> : null}
            {!model.qualified ? <span className="chip chip-warn">未达主力线</span> : null}
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭详情" autoFocus>
            <X size={19} />
          </button>
        </div>

        <div className="drawer-scroll">
          <div className="drawer-identity">
            <DeveloperAvatar model={model} size="lg" />
            <div className="drawer-identity-text">
              <h2 id="drawer-title">{model.name}</h2>
              <p>
                {model.developerZh || model.developer}
                {model.developerZh && model.developerZh !== model.developer ? ` · ${model.developer}` : ''}
                {' · '}
                {model.region === 'cn' ? '国产模型' : model.country}
              </p>
            </div>
          </div>

          <div className="drawer-tags">
            <span className="tag tag-lime">综合能力 {formatScore(model.composite)} 分</span>
            <span className="tag">AA 智能指数 {model.intelligence}</span>
            <span className="tag">信号 {model.coverage}/4</span>
            {model.qualified ? <span className="tag">达标主力</span> : <span className="tag tag-warn">未达主力线</span>}
            {model.openWeights ? <span className="tag">开放权重</span> : null}
            <span className="tag">{formatContext(model.contextLength)} 上下文</span>
          </div>

          <div className="drawer-hero">
            <div className="drawer-hero-top">
              <span>性价比指数</span>
              <span className="drawer-hero-ratio">按 {ratioLabel} 配比</span>
            </div>
            <div className="drawer-hero-value">
              {formatValue(model.value)}
              <small>分 / 美元</small>
            </div>
            <div className="drawer-hero-eq">
              综合 {formatScore(model.composite)} 分 ÷ 混合价 {formatPrice(model.blendedPrice)} ≈ {formatValue(model.value)} 分/美元
            </div>
          </div>

          <section className="drawer-section">
            <h3>
              综合能力构成 <span>四路榜内百分位 × 权重 · 0–100</span>
            </h3>
            <div className="mix-list">
              {signalRows.map((row) => (
                <div className={`mix-row ${row.percentile == null ? 'is-missing' : ''}`} key={row.key}>
                  <div className="mix-row-head">
                    <span className="mix-name">{row.label}</span>
                    <span className="mix-raw" title={row.hint}>
                      {row.raw}
                    </span>
                    <span className="mix-weight">
                      {row.percentile == null ? '未计入' : `×${Math.round(row.effectiveWeight * 100)}%`}
                    </span>
                  </div>
                  <div className="mix-bar" aria-hidden="true">
                    <i style={{ width: `${Math.max(2, row.percentile ?? 0)}%` }} />
                  </div>
                  <b className="mix-val">{row.percentile == null ? '—' : formatScore(row.percentile)}</b>
                </div>
              ))}
            </div>
            <p className="domain-note">
              综合能力分 {formatScore(model.composite)} = 四路百分位按 AA {Math.round(weights.aa * 100)}% / Agent {Math.round(weights.agent * 100)}% / WebDev {Math.round(weights.webdev * 100)}% / 调用量 {Math.round(weights.usage * 100)}% 加权；缺失信号按剩余权重归一化。当前覆盖 {model.coverage}/4 路。
            </p>
          </section>

          <section className="drawer-section">
            <h3>
              价格明细 <span>USD / 1M tokens</span>
            </h3>
            <div className="price-grid">
              <div className="price-cell">
                <span>输入价</span>
                <b>{formatPrice(model.inputPrice)}</b>
                <small>每 1M 输入 tokens</small>
              </div>
              <div className="price-cell">
                <span>输出价</span>
                <b>{formatPrice(model.outputPrice)}</b>
                <small>每 1M 输出 tokens</small>
              </div>
              <div className="price-cell is-accent">
                <span>
                  混合价 · 输入 {inPct}% / 输出 {outPct}%
                </span>
                <b>{formatPrice(model.blendedPrice)}</b>
                <small>用于计算性价比</small>
              </div>
              <div className="price-cell">
                <span>缓存读取价</span>
                <b>{formatPrice(model.cacheReadPrice)}</b>
                <small>未计入混合价</small>
              </div>
            </div>

            <div className="cost-split">
              <div className="cost-split-head">
                <span>混合价里的成本构成</span>
                <span>
                  输入 {formatPercent(inputCostShare)} · 输出 {formatPercent(1 - inputCostShare)}
                </span>
              </div>
              <div className="cost-bar" aria-hidden="true">
                <i className="cost-in" style={{ width: `${Math.max(2, inputCostShare * 100)}%` }} />
                <i className="cost-out" style={{ width: `${Math.max(2, (1 - inputCostShare) * 100)}%` }} />
              </div>
            </div>
          </section>

          <section className="drawer-section">
            <h3>
              AA 智能画像 <span>Artificial Analysis 细分指数 · 0–100 标度</span>
            </h3>
            <div className="domain-list">
              <div className="domain-row is-primary">
                <span className="domain-label">AA 综合智能</span>
                <div className="domain-bar">
                  <i className="domain-fill" style={{ width: `${Math.min(100, Math.max(2, model.intelligence))}%` }} />
                </div>
                <b>{model.intelligence}</b>
              </div>
              {domains.map((domain) => (
                <div className="domain-row" key={domain.key}>
                  <span className="domain-label">{domain.label}</span>
                  <div className="domain-bar">
                    <i
                      className="domain-fill"
                      style={{ width: `${Math.min(100, Math.max(2, domain.value))}%` }}
                    />
                  </div>
                  <b>{domain.value}</b>
                </div>
              ))}
            </div>
            <p className="domain-note">AA 综合智能为 Artificial Analysis Intelligence Index（综合能力分中占 40%）；细分指数仅展示公开给出的维度。</p>
          </section>

          <section className="drawer-section">
            <h3>规格与发布</h3>
            <dl className="spec-grid">
              <div>
                <dt>上下文窗口</dt>
                <dd>
                  {formatContext(model.contextLength)}
                  {model.contextLength ? <small>（{formatTokens(model.contextLength)} tokens）</small> : null}
                </dd>
              </div>
              <div>
                <dt>最大输出</dt>
                <dd>
                  {model.maxOutput ? formatContext(model.maxOutput) : '—'}
                  {model.maxOutput ? <small>（{formatTokens(model.maxOutput)} tokens）</small> : null}
                </dd>
              </div>
              <div>
                <dt>发布日期</dt>
                <dd>{model.releaseDate ?? '—'}</dd>
              </div>
              <div>
                <dt>输入模态</dt>
                <dd>{formatModalities(model.inputModalities)}</dd>
              </div>
              <div>
                <dt>权重开放</dt>
                <dd>{model.openWeights ? '是（开放权重）' : '否'}</dd>
              </div>
              <div>
                <dt>地区</dt>
                <dd>{model.region === 'cn' ? '中国 · 国模' : model.country}</dd>
              </div>
              <div className="spec-wide">
                <dt>模型 ID</dt>
                <dd className="mono">{model.id}</dd>
              </div>
            </dl>
          </section>

          {model.description ? (
            <section className="drawer-section">
              <h3>
                模型简介 <span>来源：OpenRouter</span>
              </h3>
              <p className="drawer-desc">{model.description}</p>
            </section>
          ) : null}

          <a className="drawer-cta" href={model.url} target="_blank" rel="noreferrer">
            在 OpenRouter 查看模型与最新价格
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </aside>
    </div>
  );
}
