import { ArrowUpRight } from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { formatCnCompact } from '../lib/format';
import type { HarnessBoardEntry, ModelRecord, ScoredModel, UsageBoardEntry } from '../types';

interface SignalTablesProps {
  usage: UsageBoardEntry[];
  harness: HarnessBoardEntry[];
  usageDate: string | null;
  generatedAt: string;
  models: ScoredModel[];
  onSelect: (model: ModelRecord) => void;
}

const formatDateCn = (date: string | null): string => {
  if (!date) return '暂无数据';
  const [year, month, day] = date.split('-');
  if (!year || !month || !day) return date;
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日`;
};

const CATEGORY_LABELS: Record<string, string> = {
  'cli-agent': 'CLI',
  'ide-extension': 'IDE',
  'cloud-agent': 'Cloud',
  'programming-app': 'App',
  'native-app-builder': 'Builder',
  'agent-framework': 'Framework',
  security: 'Security',
  'personal-agent': 'Personal',
  'general-chat': 'Chat',
  research: 'Research',
  game: 'Game',
  'creative-writing': 'Writing',
};

const categoryLabel = (category: string): string => CATEGORY_LABELS[category] ?? category;

/** 能力信号对照表的三行：AA 智能指数 / Arena Agent 指数 / Arena WebDev ELO */
const MIX_ROWS: Array<{
  key: 'aa' | 'agent' | 'webdev';
  label: string;
  sub: string;
  cell: (model: ScoredModel) => { value: string; rank?: number } | null;
}> = [
  {
    key: 'aa',
    label: 'AA 智能指数',
    sub: '0–100',
    cell: (model) => ({ value: String(model.intelligence) }),
  },
  {
    key: 'agent',
    label: 'Arena Agent',
    sub: '指数',
    cell: (model) =>
      model.arenaAgent ? { value: String(model.arenaAgent.index), rank: model.arenaAgent.rank } : null,
  },
  {
    key: 'webdev',
    label: 'Arena WebDev',
    sub: 'ELO',
    cell: (model) =>
      model.arenaWebdev ? { value: String(model.arenaWebdev.elo), rank: model.arenaWebdev.rank } : null,
  },
];

export function SignalTables({ usage, harness, usageDate, generatedAt, models, onSelect }: SignalTablesProps) {
  const mixModels = models
    .filter((model) => model.intelligence > 30)
    .sort(
      (a, b) =>
        b.intelligence - a.intelligence ||
        (b.composite ?? 0) - (a.composite ?? 0) ||
        a.name.localeCompare(b.name),
    );
  const harnessDate = generatedAt.slice(0, 10);

  return (
    <section className="section signals" id="signals">
      <div className="container">
        <Reveal>
          <SectionHeading
            eyebrow="SIGNALS / 能力信号与调用量"
            title={
              <>
                三路能力分，<em>摆在一张表里</em>
              </>
            }
            description={`下表收录 AA 智能指数超过 30 分的 ${mixModels.length} 个模型，三行分别是 AA 智能指数、Arena Agent 指数与 Arena WebDev ELO（原始分，括号内为榜内名次）；再往下是 OpenRouter 当日 token 调用量的模型排行与 Harness 排行。`}
          />
        </Reveal>

        <Reveal>
          <div className="table-card">
            <header className="signal-head">
              <div className="signal-title">
                <h3>能力信号对照</h3>
                <span className="signal-kicker">AA · ARENA AGENT · ARENA WEBDEV</span>
              </div>
              <span className="signal-pill">AA &gt; 30 分 · {mixModels.length} 个模型 · 可左右滑动，点表头看档案</span>
            </header>

            {mixModels.length > 0 ? (
              <div className="table-scroll" role="region" aria-label="能力信号对照表，可左右滑动" tabIndex={0}>
                <table className="signal-table mix-table">
                  <thead>
                    <tr>
                      <th className="corner" scope="col">
                        指标
                      </th>
                      {mixModels.map((model) => (
                        <th key={model.id} scope="col">
                          <button
                            type="button"
                            className="mix-model"
                            onClick={() => onSelect(model)}
                            title={`${model.name}（${model.developerZh}）· 查看完整档案`}
                          >
                            <span className="mix-model-name">{model.name}</span>
                            <span className="mix-model-dev">{model.developerZh}</span>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MIX_ROWS.map((row) => (
                      <tr key={row.key}>
                        <th className="corner mix-row-label" scope="row">
                          {row.label}
                          <small>{row.sub}</small>
                        </th>
                        {mixModels.map((model) => {
                          const cell = row.cell(model);
                          return (
                            <td key={model.id}>
                              {cell ? (
                                <span className="mix-cell-value">
                                  <b>{cell.value}</b>
                                  {cell.rank != null ? <small>#{cell.rank}</small> : null}
                                </span>
                              ) : (
                                <span className="mix-cell-missing" title="该模型暂未进入此榜">
                                  —
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="signal-empty">本次快照没有 AA 智能指数超过 30 分的模型。</p>
            )}

            <p className="signal-foot">
              口径：AA 智能指数来自 Artificial Analysis（经 OpenRouter benchmarks 字段读取，0–100）；Arena Agent 为 Agent 会话能力指数；Arena WebDev 为网站 / 前端生成 ELO。Arena 两榜取自公开镜像，同一模型只保留最高档位配置；「—」表示未上榜。三路原始分量纲不同，主榜中会先各自换算为榜内百分位再加权。
            </p>
          </div>
        </Reveal>

        <div className="signals-grid">
          <Reveal delay={70}>
            <article className="signal-card">
              <header className="signal-head">
                <div className="signal-title">
                  <h3>模型调用量排行</h3>
                  <span className="signal-kicker">MODELS · BY TOKENS</span>
                </div>
                <span className="signal-pill">{formatDateCn(usageDate)} · tokens</span>
              </header>

              {usage.length > 0 ? (
                <div className="table-scroll table-scroll-flat">
                  <table className="signal-table rank-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">模型</th>
                        <th scope="col" className="num">
                          tokens
                        </th>
                        <th scope="col" className="num">
                          调用次数
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {usage.map((entry) => {
                        const model = entry.modelId ? models.find((item) => item.id === entry.modelId) ?? null : null;
                        return (
                          <tr key={entry.slug} className={model ? 'is-clickable' : undefined}>
                            <td className="rank-num">{String(entry.rank).padStart(2, '0')}</td>
                            <td>
                              <span className="rank-name-line">
                                {model ? (
                                  <button
                                    type="button"
                                    className="row-link"
                                    onClick={() => onSelect(model)}
                                    aria-label={`查看调用量第 ${entry.rank} 名 ${entry.name} 的完整档案`}
                                  >
                                    {entry.name}
                                  </button>
                                ) : (
                                  <span className="row-name">{entry.name}</span>
                                )}
                                {entry.region === 'cn' ? <span className="mini-tag cn">国产</span> : null}
                              </span>
                              <span className="rank-sub">{entry.developerZh || entry.developer}</span>
                            </td>
                            <td className="num rank-strong">{formatCnCompact(entry.tokens)}</td>
                            <td className="num rank-muted">{formatCnCompact(entry.requests)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="signal-empty">本次快照未获取到 OpenRouter 用量数据，稍后会自动重试。</p>
              )}

              <p className="signal-foot">
                口径：OpenRouter 公开统计中最新一天（{usageDate ?? '—'}）按模型汇总的 token 调用总量，含输入与输出 token。点击模型名可查看主榜档案；其中模型调用量以 20% 权重计入综合能力分。
              </p>
            </article>
          </Reveal>

          <Reveal delay={130}>
            <article className="signal-card">
              <header className="signal-head">
                <div className="signal-title">
                  <h3>Harness 调用量排行</h3>
                  <span className="signal-kicker">CODING AGENTS · BY TOKENS</span>
                </div>
                <span className="signal-pill">OpenRouter · 最新一日</span>
              </header>

              {harness.length > 0 ? (
                <div className="table-scroll table-scroll-flat">
                  <table className="signal-table rank-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Harness</th>
                        <th scope="col" className="num">
                          tokens
                        </th>
                        <th scope="col" className="num">
                          调用次数
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {harness.map((entry) => (
                        <tr key={`${entry.rank}-${entry.name}`}>
                          <td className="rank-num">{String(entry.rank).padStart(2, '0')}</td>
                          <td>
                            <span className="rank-name-line">
                              {entry.url ? (
                                <a
                                  className="row-link"
                                  href={entry.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`在 OpenRouter 查看 ${entry.name}`}
                                >
                                  {entry.name}
                                  <ArrowUpRight size={12} aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="row-name">{entry.name}</span>
                              )}
                            </span>
                            <span className="rank-sub">
                              {entry.categories
                                .slice(0, 3)
                                .map(categoryLabel)
                                .join(' · ')}
                            </span>
                          </td>
                          <td className="num rank-strong">{formatCnCompact(entry.tokens)}</td>
                          <td className="num rank-muted">{formatCnCompact(entry.requests)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="signal-empty">本次快照未获取到 OpenRouter 应用榜数据，稍后会自动重试。</p>
              )}

              <p className="signal-foot">
                口径：OpenRouter 应用与智能体排行「Coding Agents」分类（{harnessDate} 当日），按 token 调用量降序取前 {harness.length} 名，仅统计自愿开启用量追踪的公开应用。点击名称可跳转 OpenRouter 查看。
              </p>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
