import { useMemo, type CSSProperties } from 'react';
import {
  ChevronRight,
  Info,
  Layers,
  MousePointerClick,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { DeveloperAvatar } from './DeveloperAvatar';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import {
  clampInputWeight,
  INPUT_WEIGHT_MAX,
  INPUT_WEIGHT_MIN,
  INPUT_WEIGHT_STEP,
  RATIO_PRESETS,
  SIGNALS,
} from '../lib/metrics';
import {
  formatMultiplier,
  formatPrice,
  formatRatio,
  formatScore,
  formatValue,
} from '../lib/format';
import { buildInsights, buildPicks } from '../lib/insights';
import type { ModelRecord, RankedModel, Scope, ScoredModel } from '../types';

type ActiveTab = 'cn' | 'global';

interface LeaderboardProps {
  ranking: RankedModel[];
  activeTab: ActiveTab;
  overseasOnly: boolean;
  scope: Scope;
  inputWeight: number;
  capabilityLeader: ScoredModel | null;
  capabilityFloor: number;
  onTabChange: (tab: ActiveTab) => void;
  onOverseasOnlyChange: (checked: boolean) => void;
  onInputWeightChange: (weight: number) => void;
  onSelect: (model: ModelRecord) => void;
}

const SCOPE_LABEL: Record<Scope, string> = {
  cn: '国模榜',
  global: '全球榜',
  overseas: '海外榜',
};

function podiumGapText(item: RankedModel, next: RankedModel | undefined): string {
  if (!next) return '守住前十席位';
  const gap = item.value / next.value;
  if (gap < 1.03) return `与第 ${next.rank} 名几乎打平`;
  return `是第 ${next.rank} 名的 ${formatMultiplier(gap)}`;
}

interface PodiumCardProps {
  item: RankedModel;
  next: RankedModel | undefined;
  maxValue: number;
  scopeLabel: string;
  onSelect: (model: ModelRecord) => void;
}

function PodiumCard({ item, next, maxValue, scopeLabel, onSelect }: PodiumCardProps) {
  const isFirst = item.rank === 1;
  const medal = isFirst ? '性价比之王' : item.rank === 2 ? '亚军' : '季军';
  const barWidth = `${Math.max(8, Math.sqrt(item.value / maxValue) * 100)}%`;

  return (
    <button
      type="button"
      className={`podium-card ${isFirst ? 'is-first' : ''}`}
      onClick={() => onSelect(item)}
      aria-label={`查看${scopeLabel}第 ${item.rank} 名 ${item.name} 的完整档案`}
    >
      <span className="podium-ghost" aria-hidden="true">
        {String(item.rank).padStart(2, '0')}
      </span>
      <span className="podium-top">
        <span className="podium-rank">
          <span aria-hidden="true">#</span>
          {String(item.rank).padStart(2, '0')}
        </span>
        <span className="podium-medal">{medal}</span>
      </span>

      <span className="podium-model">
        <DeveloperAvatar model={item} size="md" />
        <span className="podium-names">
          <span className="podium-name">{item.name}</span>
          <span className="podium-dev">
            {item.developerZh} · {item.region === 'cn' ? '国产' : item.country}
            {item.openWeights ? ' · 开源' : ''}
          </span>
        </span>
      </span>

      <span className="podium-value">
        <span className="podium-value-label">
          性价比指数 <em>分 / 美元</em>
        </span>
        <span className="podium-value-num">{formatValue(item.value)}</span>
      </span>

      <span className="podium-metrics">
        <span>
          <small>综合能力</small>
          <b>{formatScore(item.composite)}</b>
        </span>
        <span>
          <small>AA 智能指数</small>
          <b>{item.intelligence}</b>
        </span>
        <span>
          <small>混合价 /1M</small>
          <b>{formatPrice(item.blendedPrice)}</b>
        </span>
      </span>

      <span className="podium-mix" aria-label="四路信号百分位">
        {SIGNALS.map((signal) => {
          const score = item.components[signal.key];
          return (
            <span key={signal.key} className={`mix-cell mix-${signal.key}`} title={`${signal.label}：榜内百分位`}>
              <small>{signal.short}</small>
              <b>{score == null ? '—' : formatScore(score)}</b>
            </span>
          );
        })}
      </span>

      <span className="podium-foot">
        <span className="podium-bar" aria-hidden="true">
          <i style={{ width: barWidth }} />
        </span>
        <span className="podium-next">{podiumGapText(item, next)}</span>
      </span>
    </button>
  );
}

export function Leaderboard({
  ranking,
  activeTab,
  overseasOnly,
  scope,
  inputWeight,
  capabilityLeader,
  capabilityFloor,
  onTabChange,
  onOverseasOnlyChange,
  onInputWeightChange,
  onSelect,
}: LeaderboardProps) {
  const insights = useMemo(
    () => buildInsights(ranking, scope, capabilityLeader, capabilityFloor),
    [ranking, scope, capabilityLeader, capabilityFloor],
  );
  const picks = useMemo(() => buildPicks(ranking), [ranking]);

  const top3 = ranking.slice(0, 3);
  const rest = ranking.slice(3);
  const maxValue = top3[0]?.value ?? 1;

  const inPercent = Math.round(inputWeight * 100);
  const outPercent = 100 - inPercent;
  const sliderProgress =
    ((inPercent - INPUT_WEIGHT_MIN) / (INPUT_WEIGHT_MAX - INPUT_WEIGHT_MIN)) * 100;

  return (
    <section className="section board" id="board">
      <div className="container">
        <Reveal>
          <SectionHeading
            eyebrow="LEADERBOARD / 性价比十强"
            title={
              <>
                谁最值？<em>十强</em>见分晓
              </>
            }
            description="同一把尺子，量两类选手：一边只看中国厂商，一边面向全球全部模型。综合能力分 = AA 智能指数 40% + Arena Agent 20% + Arena WebDev 20% + 当日调用量 20%，再除以你的混合价。拖动用量配比，价格、排名与结论会跟着一起变。"
          />
        </Reveal>

        <Reveal delay={60}>
          <div className="board-toolbar">
            <div className="board-tabs" role="tablist" aria-label="榜单范围">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cn'}
                aria-controls="ranking-panel"
                className={`board-tab ${activeTab === 'cn' ? 'is-active' : ''}`}
                onClick={() => onTabChange('cn')}
              >
                <span className="tab-main">国模十强</span>
                <span className="tab-sub">CHINA TOP 10</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'global'}
                aria-controls="ranking-panel"
                className={`board-tab ${activeTab === 'global' ? 'is-active' : ''}`}
                onClick={() => onTabChange('global')}
              >
                <span className="tab-main">全球十强</span>
                <span className="tab-sub">GLOBAL TOP 10</span>
              </button>
            </div>

            {activeTab === 'global' ? (
              <label className="filter-toggle">
                <input
                  type="checkbox"
                  checked={overseasOnly}
                  onChange={(event) => onOverseasOnlyChange(event.target.checked)}
                />
                <span className="toggle-track" aria-hidden="true">
                  <i />
                </span>
                <span className="toggle-label">排除国模，仅看海外</span>
              </label>
            ) : (
              <span className="toolbar-hint">
                <span className="toolbar-hint-dot" aria-hidden="true" />
                只统计中国厂商的模型
              </span>
            )}
          </div>

          <div className="ratio-bar">
            <div className="ratio-info">
              <span className="ratio-icon" aria-hidden="true">
                <SlidersHorizontal size={17} />
              </span>
              <div>
                <div className="ratio-title">
                  按你的用量算
                  <span className="ratio-readout">
                    输入 {inPercent}% · 输出 {outPercent}%
                  </span>
                </div>
                <div className="ratio-sub">
                  混合价 = 输入价 × {inPercent}% + 输出价 × {outPercent}%（当前 {formatRatio(inputWeight)}）
                </div>
              </div>
            </div>

            <div className="ratio-slider">
              <input
                type="range"
                min={INPUT_WEIGHT_MIN}
                max={INPUT_WEIGHT_MAX}
                step={INPUT_WEIGHT_STEP}
                value={inPercent}
                onChange={(event) => onInputWeightChange(clampInputWeight(Number(event.target.value) / 100))}
                aria-label="输入 Token 占比"
                style={{ '--range-progress': `${sliderProgress}%` } as CSSProperties}
              />
              <div className="ratio-ticks" aria-hidden="true">
                <span>← 输出占比更高</span>
                <span>输入占比更高 →</span>
              </div>
            </div>

            <div className="ratio-presets" role="group" aria-label="常用配比预设">
              {RATIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={Math.abs(inputWeight - preset.weight) < 0.001 ? 'is-active' : ''}
                  onClick={() => onInputWeightChange(preset.weight)}
                  title={`输入:输出 = ${preset.label}（${preset.hint}）`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </Reveal>

        <div className="board-layout" id="ranking-panel" role="tabpanel">
          <div className="ranking-main">
            <Reveal delay={100}>
              <div className="podium">
                {top3.map((item) => (
                  <PodiumCard
                    key={`${scope}-${item.id}`}
                    item={item}
                    next={ranking[item.rank]}
                    maxValue={maxValue}
                    scopeLabel={SCOPE_LABEL[scope]}
                    onSelect={onSelect}
                  />
                ))}
              </div>
            </Reveal>

            <Reveal delay={140}>
              <div className="rank-list">
                <div className="rank-head" aria-hidden="true">
                  <span>排名</span>
                  <span>模型</span>
                  <span className="align-right">综合能力</span>
                  <span className="align-right">混合价 /1M</span>
                  <span className="align-right">性价比指数</span>
                  <span />
                </div>

                {rest.map((item) => (
                  <button
                    key={`${scope}-${item.id}`}
                    type="button"
                    className="rank-row"
                    onClick={() => onSelect(item)}
                    aria-label={`查看 ${scope === 'cn' ? '国模榜' : scope === 'overseas' ? '海外榜' : '全球榜'}第 ${item.rank} 名 ${item.name} 的完整档案`}
                  >
                    <span className="row-rank">{String(item.rank).padStart(2, '0')}</span>

                    <span className="row-model">
                      <DeveloperAvatar model={item} size="md" />
                      <span className="row-names">
                        <span className="row-name">
                          {item.name}
                          {item.region === 'cn' ? <span className="mini-tag cn">国产</span> : null}
                          {item.openWeights ? <span className="mini-tag">开源</span> : null}
                        </span>
                        <span className="row-dev">
                          {item.developerZh} · {item.region === 'cn' ? '中国' : item.country}
                        </span>
                      </span>
                    </span>

                    <span className="row-metric">
                      <span className="m-label">综合能力</span>
                      <span className="m-val">
                        {formatScore(item.composite)}
                        <small className="m-cov"> {item.coverage}/4</small>
                      </span>
                    </span>

                    <span className="row-metric">
                      <span className="m-label">混合价 /1M</span>
                      <span className="m-val">{formatPrice(item.blendedPrice)}</span>
                    </span>

                    <span className="row-value">
                      <span className="row-value-line">
                        <span className="m-label">性价比</span>
                        <span className="m-val lime">
                          {formatValue(item.value)}
                          <small> 分/$</small>
                        </span>
                      </span>
                      <span className="row-value-track" aria-hidden="true">
                        <i
                          style={{
                            width: `${Math.max(6, Math.sqrt(item.value / maxValue) * 100)}%`,
                          }}
                        />
                      </span>
                    </span>

                    <ChevronRight className="row-arrow" size={18} aria-hidden="true" />
                  </button>
                ))}
              </div>

              <p className="board-footnote">
                <Info size={14} aria-hidden="true" />
                入榜门槛：AA 智能指数 ≥ {capabilityFloor} 且至少拿到 2 路信号的付费文本基础模型；综合能力分为四路榜内百分位按 AA 40% / Agent 20% / WebDev 20% / 调用量 20% 加权（缺失信号按剩余权重归一化），名称旁小字为覆盖路数。同分时综合能力更高、发布更新者优先。
              </p>
            </Reveal>
          </div>

          <aside className="rail" aria-label="榜单解读与选型">
            <Reveal delay={160}>
              <div className="rail-card insight-card">
                <div className="rail-head">
                  <span className="rail-icon" aria-hidden="true">
                    <Sparkles size={15} />
                  </span>
                  <h3>榜单速读</h3>
                  <span className="rail-pill">{SCOPE_LABEL[scope]}</span>
                </div>
                <ol className="insights">
                  {insights.map((insight, index) => (
                    <li key={`${insight.title}-${index}`}>
                      <span className="insight-index" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div>
                        <strong>{insight.title}</strong>
                        <p>{insight.text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>

            <Reveal delay={200}>
              <div className="rail-card picks-card">
                <div className="rail-head">
                  <span className="rail-icon" aria-hidden="true">
                    <Layers size={15} />
                  </span>
                  <h3>按需选型</h3>
                  <span className="rail-pill">榜单之内</span>
                </div>
                <div className="picks">
                  {picks.map((pick) => (
                    <button
                      key={pick.label}
                      type="button"
                      className="pick-row"
                      onClick={() => onSelect(pick.model)}
                      aria-label={`查看 ${pick.label} 推荐 ${pick.model.name} 的完整档案`}
                    >
                      <span className={`pick-badge tone-${pick.tone}`}>{pick.label}</span>
                      <span className="pick-text">
                        <span className="pick-name">{pick.model.name}</span>
                        <span className="pick-note">{pick.note}</span>
                      </span>
                      <ChevronRight className="pick-arrow" size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>

            <Reveal delay={240}>
              <p className="rail-note">
                <MousePointerClick size={15} aria-hidden="true" />
                点击任意模型，查看完整能力画像与价格明细。
              </p>
            </Reveal>
          </aside>
        </div>
      </div>
    </section>
  );
}
