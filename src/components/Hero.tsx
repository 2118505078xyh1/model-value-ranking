import {
  ArrowDown,
  ArrowUpRight,
  CircleDollarSign,
  Database,
  Gauge,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { DeveloperAvatar } from './DeveloperAvatar';
import { formatMultiplier, formatPrice, formatRatio, formatScore, formatValue } from '../lib/format';
import type { ModelRecord, RankedModel } from '../types';

const BARCODE = [2, 1, 1, 3, 1, 2, 1, 1, 4, 1, 2, 1, 3, 1, 1, 2, 4, 1, 1, 2, 1, 3, 1, 2, 1, 4, 1, 1, 2, 3, 1, 2, 1, 2];

interface HeroProps {
  champion: RankedModel;
  runnerUp: RankedModel | null;
  inputWeight: number;
  onSelect: (model: ModelRecord) => void;
}

export function Hero({ champion, runnerUp, inputWeight, onSelect }: HeroProps) {
  const gap = runnerUp ? champion.value / runnerUp.value : null;

  return (
    <section className="hero" id="top">
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="container hero-grid">
        <div className="hero-copy">
          <div className="eyebrow hero-eyebrow">
            <span className="eyebrow-dot" aria-hidden="true" />
            AI MODEL VALUE INDEX
            <span className="eyebrow-sep">/</span>
            2026
          </div>

          <h1 className="hero-title">
            每一美元，
            <br />
            能买到多少
            <span className="hl">
              智能
              <svg className="hl-stroke" viewBox="0 0 200 22" preserveAspectRatio="none" aria-hidden="true">
                <path d="M5 15 C 48 5, 128 3, 195 11" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </span>
            ？
          </h1>

          <p className="hero-lead">
            把 OpenRouter 的实时价格与四路能力信号放进同一个公式：AA 智能指数 40%、Arena Agent 20%、Arena WebDev 前端 20%、当日调用量 20%，算出每款大模型的真实性价比。谁在领跑，谁在溢价，一榜看清。
          </p>

          <div className="hero-actions">
            <a className="btn btn-primary" href="#board">
              查看十强榜单
              <ArrowDown size={17} aria-hidden="true" />
            </a>
            <a className="btn btn-ghost" href="#method">
              它怎么算的
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>

          <div className="hero-sources" aria-label="数据口径">
            <span>
              <Database size={14} aria-hidden="true" />
              OpenRouter 实时价格
            </span>
            <span>
              <Gauge size={14} aria-hidden="true" />
              AA 40% · Agent 20% · WebDev 20% · 调用量 20%
            </span>
            <span>
              <CircleDollarSign size={14} aria-hidden="true" />
              USD / 1M tokens
            </span>
          </div>
        </div>

        <div className="hero-visual">
          <div className="hero-glow" aria-hidden="true" />
          <div className="orbit orbit-one" aria-hidden="true" />
          <div className="orbit orbit-two" aria-hidden="true" />

          <span className="float-chip float-a">
            <span className="float-dot" aria-hidden="true" />
            LIVE SNAPSHOT
          </span>
          <span className="float-chip float-b">当前配比 {formatRatio(inputWeight)} · 实时重算</span>

          <button
            type="button"
            className="champ-card"
            onClick={() => onSelect(champion)}
            aria-label={`查看国模性价比第一名 ${champion.name} 的完整档案`}
          >
            <span className="champ-watermark" aria-hidden="true">
              01
            </span>
            <span className="champ-top">
              <span className="champ-kicker">
                <Trophy size={14} aria-hidden="true" />
                VALUE CHAMPION · 性价比之王
              </span>
              <span className="champ-no">NO.01</span>
            </span>

            <span className="champ-identity">
              <DeveloperAvatar model={champion} size="lg" />
              <span className="champ-names">
                <span className="champ-name">{champion.name}</span>
                <span className="champ-dev">
                  {champion.developerZh} · {champion.country}
                  {champion.openWeights ? ' · 开放权重' : ''}
                </span>
              </span>
            </span>

            <span className="champ-value-block">
              <span className="champ-value-label">
                性价比指数 <em>VALUE INDEX</em>
              </span>
              <span className="champ-value-row">
                <span className="champ-value">{formatValue(champion.value)}</span>
                <span className="champ-unit">分 / 美元</span>
              </span>
            </span>

            <span className="champ-formula">
              综合 {formatScore(champion.composite)} 分 ÷ 混合价 {formatPrice(champion.blendedPrice)} ≈{' '}
              <strong>{formatValue(champion.value)}</strong> 分/美元
            </span>

            <span className="champ-foot">
              <span className="champ-gap">
                <TrendingUp size={15} aria-hidden="true" />
                {gap != null ? `是国模第 2 名的 ${formatMultiplier(gap)}` : '当前国模性价比第一'}
              </span>
              <span className="champ-link">
                查看档案
                <ArrowUpRight size={15} aria-hidden="true" />
              </span>
            </span>

            <span className="champ-barcode" aria-hidden="true">
              {BARCODE.map((width, index) => (
                <i key={index} style={{ width }} />
              ))}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
