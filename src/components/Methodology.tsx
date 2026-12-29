import {
  Calculator,
  CircleDollarSign,
  Database,
  Gauge,
  Info,
  ListOrdered,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { formatPrice, formatRatio, formatValue } from '../lib/format';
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

  const steps = [
    {
      index: '01',
      icon: Database,
      title: '取样',
      text: `读取 OpenRouter 模型列表，只保留带 AA 智能指数的付费文本基础模型：剔除 :free / :batch / :tee 等变体、~ 自动别名、零价与负价路由、非文本输出模型。本次从 ${meta.totalModels} 个原始条目中筛出 ${meta.benchmarkedModels} 个有效评测模型。`,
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
      text: `能力分直接采用 Artificial Analysis Intelligence Index。达到 ${floor} 分「主力线」才进入正式榜单；性价比指数 = 能力分 ÷ 混合价，含义是「每花 1 美元买到多少智能分」。`,
    },
    {
      index: '04',
      icon: Trophy,
      title: '排名',
      text: '国模榜只统计中国厂商，全球榜面向全部模型，并可一键排除国模看海外。同分时依次比较智能指数、发布日期；每次刷新数据或拖动配比，页面都会按同一公式实时重算。',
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
            description="性价比不是玄学：能力用第三方评测的智能指数，成本用你真实的输入/输出用量配比，一除即得。"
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

              <div className="formula-main" aria-label={`性价比指数等于智能指数除以混合价格`}>
                <span className="formula-lhs">性价比指数</span>
                <span className="formula-eq">=</span>
                <span className="formula-frac" aria-hidden="true">
                  <span className="frac-top">智能指数</span>
                  <span className="frac-line" />
                  <span className="frac-bottom">混合价格</span>
                </span>
                <span className="formula-unit">分 / 美元</span>
              </div>

              <div className="formula-expand">
                <span className="expand-tag">其中</span>
                <code>
                  混合价格 = 输入价 × {inPct}% + 输出价 × {outPct}%
                </code>
                <span className="expand-note">当前配比 {ratioLabel} · 单价为 USD / 1M tokens</span>
              </div>

              {example ? (
                <div className="formula-example">
                  <span className="example-tag">拿榜首算一遍</span>
                  <p>
                    <strong>{example.name}</strong> 的智能指数是 <b>{example.intelligence}</b>，按当前{' '}
                    {ratioLabel} 配比，混合价是 <b>{formatPrice(example.blendedPrice)}</b>。所以性价比 ={' '}
                    {example.intelligence} ÷ {formatPrice(example.blendedPrice)} ≈{' '}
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
                  <strong>智能指数 ≥ {floor}</strong> 的付费文本基础模型进入正式榜单；未达线的模型不会消失，它们仍以灰点出现在上方全景图里。
                </p>
              </div>

              <div className="floor-chips">
                <span>付费文本基础模型</span>
                <span>剔除 :free / :batch / :tee</span>
                <span>剔除 ~ 自动别名</span>
                <span>免费额度不计</span>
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
                OpenRouter 上同一系列的不同日期快照（例如 DeepSeek V4.1 Flash 1017 与 1214）定价和能力不同，按独立条目参与排名；名称末尾的数字即版本日期。
              </p>
            </article>
            <article className="note-card">
              <h3>
                <Info size={16} aria-hidden="true" />
                榜单不是账单
              </h3>
              <p>
                性价比按 API 挂牌单价计算，不含缓存折扣、Batch 折扣、免费额度、汇率与提示缓存；实际支出可能更低。价格与指数以官方最新数据为准，本榜不构成采购建议。
              </p>
            </article>
            <article className="note-card">
              <h3>
                <Database size={16} aria-hidden="true" />
                自动更新怎么跑
              </h3>
              <p>
                数据快照每 6 小时自动抓取一次，页面每 5 分钟检测新快照；抓取失败时会保留上一份可用数据，不会用空数据或半成品覆盖榜单。
              </p>
            </article>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
