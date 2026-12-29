import {
  Calculator,
  CircleDollarSign,
  Database,
  Gauge,
  Info,
  ListOrdered,
  Rss,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { SIGNALS } from '../lib/metrics';
import { formatPrice, formatRatio, formatScore, formatValue } from '../lib/format';
import type { DatasetMeta, RankedModel } from '../types';

interface MethodologyProps {
  meta: DatasetMeta;
  inputWeight: number;
  example: RankedModel | null;
}

export function Methodology({ meta, inputWeight, example }: MethodologyProps) {
  const floor = meta.capabilityFloor;
  const inPct = Math.round(inputWeight * 100);
  const outPct = 100 - inPct;
  const ratioLabel = formatRatio(inputWeight);
  const weights = meta.weights;
  const weightPct = (key: keyof typeof weights) => Math.round(weights[key] * 100);

  const exampleParts = example
    ? SIGNALS.filter((signal) => example.components[signal.key] != null).map(
        (signal) => `${signal.key === 'aa' ? 'AA' : signal.short} ${formatScore(example.components[signal.key])}`,
      )
    : [];

  const steps = [
    {
      index: '01',
      icon: Database,
      title: '取样',
      text: `读取 OpenRouter 模型列表，只保留带 AA 智能指数的付费文本基础模型：剔除 :free / :batch / :tee 等变体、~ 自动别名、零价与负价路由、非文本输出模型。本次从 ${meta.totalModels} 个原始条目中筛出 ${meta.benchmarkedModels} 个有效评测模型，并同步抓取 Arena Agent、Arena WebDev 与 OpenRouter 当日调用量三路信号；四路信号里的「AA 智能指数」直接取自模型列表。`,
    },
    {
      index: '02',
      icon: CircleDollarSign,
      title: '定价',
      text: '输入价与输出价分别取 API 挂牌价（USD / 1M tokens），按你的输入/输出 Token 占比加权成混合价；暂不计入缓存命中、Batch 等折扣。拖动上方配比，混合价与排名会实时重算。',
    },
    {
      index: '03',
      icon: Gauge,
      title: '评估',
      text: `四路原始分数量纲各不相同（AA 0–100、Agent 指数约 1400、WebDev ELO 约 1900、调用量为 token 数）。先各自换算成榜内百分位（0–100），再按 AA ${weightPct('aa')}% + Agent ${weightPct('agent')}% + WebDev ${weightPct('webdev')}% + 调用量 ${weightPct('usage')}% 加权得出综合能力分；缺失信号按剩余权重归一化。性价比指数 = 综合能力分 ÷ 混合价，含义是「每花 1 美元买到多少能力分」。`,
    },
    {
      index: '04',
      icon: Trophy,
      title: '排名',
      text: `AA 智能指数达到 ${floor} 分「主力线」且至少拿到 ${meta.minCoverage} 路信号的模型才进入正式榜单。国模榜只统计中国厂商，全球榜面向全部模型，并可一键排除国模看海外。同分时依次比较综合能力分、发布日期；每次刷新数据或拖动配比，页面都会按同一公式实时重算。`,
    },
  ];

  return (
    <section className="section method" id="method">
      <div className="container">
        <Reveal>
          <SectionHeading
            eyebrow="METHODOLOGY / 计算方法"
            title={
              <>
                不拍脑袋，<em>一把尺子</em>量到底
              </>
            }
            description="性价比不是玄学：能力用四路第三方信号合成，成本用你真实的输入/输出用量配比，一除即得。"
          />
        </Reveal>

        <div className="method-top">
          <Reveal>
            <div className="formula-card">
              <div className="card-topline">
                <span className="card-kicker">
                  <Calculator size={15} aria-hidden="true" />
                  核心公式
                </span>
                <span className="card-version">METHOD v{meta.methodologyVersion}</span>
              </div>

              <div className="formula-main" aria-label="性价比指数等于综合能力分除以混合价格">
                <span className="formula-lhs">性价比指数</span>
                <span className="formula-eq">=</span>
                <span className="formula-frac" aria-hidden="true">
                  <span className="frac-top">综合能力分</span>
                  <span className="frac-line" />
                  <span className="frac-bottom">混合价格</span>
                </span>
                <span className="formula-unit">分 / 美元</span>
              </div>

              <div className="weight-bar" role="img" aria-label={`综合能力分权重：AA ${weightPct('aa')}%，Arena Agent ${weightPct('agent')}%，Arena WebDev ${weightPct('webdev')}%，当日调用量 ${weightPct('usage')}%`}>
                {SIGNALS.map((signal) => (
                  <span
                    key={signal.key}
                    className={`weight-seg weight-${signal.key}`}
                    style={{ flexGrow: weights[signal.key] }}
                  >
                    <b>{signal.key === 'aa' ? 'AA' : signal.short}</b>
                    <small>{weightPct(signal.key)}%</small>
                  </span>
                ))}
              </div>

              <div className="formula-expand">
                <span className="expand-tag">其中</span>
                <code>
                  综合能力分 = AA × {weightPct('aa')}% + Agent × {weightPct('agent')}% + WebDev × {weightPct('webdev')}% + 调用量 × {weightPct('usage')}%
                </code>
                <code>
                  混合价格 = 输入价 × {inPct}% + 输出价 × {outPct}%
                </code>
                <span className="expand-note">
                  各路先换算为榜内百分位（0–100） · 当前配比 {ratioLabel} · 单价为 USD / 1M tokens
                </span>
              </div>

              {example ? (
                <div className="formula-example">
                  <span className="example-tag">拿榜首算一遍</span>
                  <p>
                    <strong>{example.name}</strong> 的综合能力分是 <b>{formatScore(example.composite)}</b>
                    {exampleParts.length > 0 ? `（${exampleParts.join('、')} 四路百分位加权）` : ''}。按当前{' '}
                    {ratioLabel} 配比，混合价是 <b>{formatPrice(example.blendedPrice)}</b>。所以性价比 ={' '}
                    {formatScore(example.composite)} ÷ {formatPrice(example.blendedPrice)} ≈{' '}
                    <em>{formatValue(example.value)} 分/美元</em>。
                  </p>
                </div>
              ) : null}
            </div>
          </Reveal>

          <Reveal delay={80}>
            <div className="floor-card">
              <div className="card-topline">
                <span className="card-kicker">
                  <ShieldCheck size={15} aria-hidden="true" />
                  入榜门槛
                </span>
                <span className="card-version">CAPABILITY FLOOR</span>
              </div>

              <div className="floor-body">
                <div className="floor-number">
                  <span>{floor}</span>
                  <small>AA 智能指数门槛</small>
                </div>
                <p>
                  极便宜但能力不足的模型，很容易靠「低价」刷出漂亮的性价比数字，却干不了复杂任务。我们只让{' '}
                  <strong>AA 智能指数 ≥ {floor}</strong> 且<strong>至少拿到 {meta.minCoverage} 路信号</strong>{' '}
                  的付费文本基础模型进入正式榜单；未达线的模型不会消失，它们仍以灰点出现在上方全景图里。
                </p>
              </div>

              <div className="floor-chips">
                <span>付费文本基础模型</span>
                <span>剔除 :free / :batch / :tee</span>
                <span>剔除 ~ 自动别名</span>
                <span>至少 {meta.minCoverage} 路信号 · 本次 {meta.coverage}/{meta.qualifiedModels} 达标</span>
              </div>
            </div>
          </Reveal>
        </div>

        <div className="steps-grid">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <Reveal key={step.index} delay={index * 70}>
                <article className="step-card">
                  <div className="step-head">
                    <span className="step-icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <span className="step-index">{step.index}</span>
                  </div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              </Reveal>
            );
          })}
        </div>

        <Reveal delay={120}>
          <div className="notes-grid">
            <article className="note-card">
              <h3>
                <ListOrdered size={16} aria-hidden="true" />
                同门不同代，分开算
              </h3>
              <p>
                OpenRouter 上同一系列的不同日期快照（例如 DeepSeek V4.1 Flash 1017 与 1214）定价和能力不同，按独立条目参与排名；名称末尾的数字即版本日期。外部榜单里同一模型只取最高档位配置（如 Max / High）参与百分位换算。
              </p>
            </article>
            <article className="note-card">
              <h3>
                <Info size={16} aria-hidden="true" />
                榜单不是账单
              </h3>
              <p>
                性价比按 API 挂牌单价计算，不含缓存折扣、Batch 折扣、免费额度、汇率与提示缓存；实际支出可能更低。调用量反映的是市场热度与采用度，不等于能力高低，只在综合能力分中占 {weightPct('usage')}% 权重。数据以各官方最新发布为准，本榜不构成采购建议。
              </p>
            </article>
            <article className="note-card">
              <h3>
                <Rss size={16} aria-hidden="true" />
                数据来源与镜像
              </h3>
              <p>
                价格与 AA 智能指数取自 OpenRouter；Arena Agent、Arena WebDev 取自公开镜像 benchlm.ai 与 benchmarklist.com（arena.ai 有 Cloudflare 访问保护，服务端无法直连）；当日模型调用量取自 OpenRouter 公开统计接口，Harness 调用量取自 OpenRouter 应用与智能体排行（Coding Agents 分类）。评分口径仍以原始榜单为准。
              </p>
            </article>
            <article className="note-card">
              <h3>
                <Database size={16} aria-hidden="true" />
                自动更新怎么跑
              </h3>
              <p>
                数据快照每 30 分钟自动抓取一次，页面每 5 分钟检测新快照；任一外部源抓取失败时会自动降级（记录在数据文件的 meta.sources 中），主流程失败则保留上一份可用数据，不会用空数据或半成品覆盖榜单。
              </p>
            </article>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
