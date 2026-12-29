import { Flame, Info, Wrench } from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { formatCnCompact, formatScore } from '../lib/format';
import type { HarnessBoardEntry, ModelRecord, ScoredModel, UsageBoardEntry } from '../types';

interface SignalBoardsProps {
  usage: UsageBoardEntry[];
  harness: HarnessBoardEntry[];
  usageDate: string | null;
  models: ScoredModel[];
  onSelect: (model: ModelRecord) => void;
}

const formatDateCn = (date: string | null): string => {
  if (!date) return '暂无数据';
  const [year, month, day] = date.split('-');
  if (!year || !month || !day) return date;
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日`;
};

export function SignalBoards({ usage, harness, usageDate, models, onSelect }: SignalBoardsProps) {
  const modelById = new Map(models.map((model) => [model.id, model]));
  const maxUsage = usage[0]?.tokens ?? 1;
  const maxHarness = harness[0]?.score ?? 1;

  return (
    <section className="section signals" id="signals">
      <div className="container">
        <Reveal>
          <SectionHeading
            eyebrow="DEMAND & HARNESS / 热度与工具链"
            title={
              <>
                模型有多热？<em>Harness</em> 谁最强？
              </>
            }
            description="两张独立的信号副榜：一张看 OpenRouter 当日真实 token 调用量，一张看 AA Coding Agents 评测中各编程 harness 的最佳成绩。它们既是独立副榜，也各自以 20% 权重计入主榜的综合能力分。"
          />
        </Reveal>

        <div className="signals-grid">
          <Reveal delay={70}>
            <article className="signal-card usage-card">
              <header className="signal-head">
                <div className="signal-title">
                  <span className="signal-icon signal-icon-lime" aria-hidden="true">
                    <Flame size={16} />
                  </span>
                  <div>
                    <span className="signal-kicker">USAGE RANKING</span>
                    <h3>OpenRouter 当日调用量排行</h3>
                  </div>
                </div>
                <span className="signal-pill">{formatDateCn(usageDate)} · tokens</span>
              </header>

              {usage.length > 0 ? (
                <ol className="usage-list">
                  {usage.map((entry) => {
                    const model = entry.modelId ? modelById.get(entry.modelId) ?? null : null;
                    const barWidth = Math.max(4, Math.sqrt(entry.tokens / maxUsage) * 100);
                    const inner = (
                      <>
                        <span className="usage-rank">{String(entry.rank).padStart(2, '0')}</span>
                        <span className="usage-main">
                          <span className="usage-title">
                            <span className="usage-name">{entry.name}</span>
                            <span className="usage-dev">
                              {entry.region === 'cn' ? (
                                <span className="mini-tag cn">国产</span>
                              ) : null}
                              {entry.developerZh || entry.developer}
                            </span>
                          </span>
                          <span className="usage-track" aria-hidden="true">
                            <i style={{ width: `${barWidth}%` }} />
                          </span>
                        </span>
                        <span className="usage-num">
                          <b>{formatCnCompact(entry.tokens)}</b>
                          <small>{formatCnCompact(entry.requests)} 次调用</small>
                        </span>
                      </>
                    );

                    return (
                      <li key={entry.slug}>
                        {model ? (
                          <button
                            type="button"
                            className="usage-row is-clickable"
                            onClick={() => onSelect(model)}
                            aria-label={`查看调用量第 ${entry.rank} 名 ${entry.name} 的完整档案`}
                          >
                            {inner}
                          </button>
                        ) : (
                          <div className="usage-row">{inner}</div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="signal-empty">本次快照未获取到 OpenRouter 用量数据，稍后会自动重试。</p>
              )}

              <p className="signal-foot">
                <Info size={14} aria-hidden="true" />
                口径：OpenRouter 公开统计中最新一天（{usageDate ?? '—'}）按模型汇总的 token 调用总量，含输入与输出 token；条形按平方根压缩，仅作视觉辅助。点击可匹配到主榜的模型查看档案。
              </p>
            </article>
          </Reveal>

          <Reveal delay={130}>
            <article className="signal-card harness-card">
              <header className="signal-head">
                <div className="signal-title">
                  <span className="signal-icon signal-icon-violet" aria-hidden="true">
                    <Wrench size={16} />
                  </span>
                  <div>
                    <span className="signal-kicker">HARNESS RANKING</span>
                    <h3>Harness 编程智能体排行</h3>
                  </div>
                </div>
                <span className="signal-pill">AA Coding Agents · {harness.length} 款</span>
              </header>

              {harness.length > 0 ? (
                <ol className="harness-list">
                  {harness.map((entry) => (
                    <li key={entry.harness} className={`harness-row ${entry.rank <= 3 ? 'is-top' : ''}`}>
                      <span className="harness-rank">{String(entry.rank).padStart(2, '0')}</span>
                      <span className="harness-main">
                        <span className="harness-title">
                          <span className="harness-name">{entry.harness}</span>
                          <span className="harness-configs">{entry.configurations} 个配置</span>
                        </span>
                        <span className="harness-config" title={entry.config}>
                          {entry.config}
                        </span>
                        <span className="harness-track" aria-hidden="true">
                          <i style={{ width: `${Math.max(4, (entry.score / maxHarness) * 100)}%` }} />
                        </span>
                      </span>
                      <span className="harness-score">
                        <b>{formatScore(entry.score)}</b>
                        <small>分</small>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="signal-empty">本次快照未获取到 AA Coding Agents 数据，稍后会自动重试。</p>
              )}

              <p className="signal-foot">
                <Info size={14} aria-hidden="true" />
                口径：Artificial Analysis Coding Agents 榜。同一 harness 的多个模型 / 参数配置中取最高分，右上角标注该 harness 的配置数量；分数为 AA 原始百分比得分（0–100）。
              </p>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
