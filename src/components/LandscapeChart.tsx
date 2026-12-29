import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { formatPrice, formatRatio, formatValue } from '../lib/format';
import type { ModelRecord, RankedModel, ScoredModel } from '../types';

const PRICE_TICKS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200];
const ISO_VALUES = [30, 100, 300, 1000];
const COLOR_CN = '#C9F75A';
const COLOR_OVERSEAS = '#67D7FF';
const TOOLTIP_WIDTH = 248;

type LabelAnchor = 'start' | 'middle' | 'end';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LabelLayout {
  model: ScoredModel;
  px: number;
  py: number;
  lx: number;
  ly: number;
  anchor: LabelAnchor;
}

interface PointLayout {
  model: ScoredModel;
  px: number;
  py: number;
  highlighted: boolean;
  radius: number;
  fill: string;
  opacity: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

interface LandscapeChartProps {
  scored: ScoredModel[];
  inputWeight: number;
  highlighted: RankedModel[];
  highlightLabel: string;
  onSelect: (model: ModelRecord) => void;
}

export function LandscapeChart({ scored, inputWeight, highlighted, highlightLabel, onSelect }: LandscapeChartProps) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    const element = innerRef.current;
    if (!element) return;
    const update = () => setWidth(Math.round(element.getBoundingClientRect().width));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const chart = useMemo(() => {
    if (width <= 0 || scored.length === 0) return null;

    const highlightedIds = new Set(highlighted.map((model) => model.id));
    const height = width < 900 ? 480 : 544;
    const pad = { top: 34, right: 28, bottom: 58, left: 58 };
    const plotW = Math.max(120, width - pad.left - pad.right);
    const plotH = height - pad.top - pad.bottom;
    const plot = {
      left: pad.left,
      right: pad.left + plotW,
      top: pad.top,
      bottom: pad.top + plotH,
    };

    const prices = scored.map((model) => model.blendedPrice);
    const dataMin = Math.min(...prices);
    const dataMax = Math.max(...prices);
    const xMin =
      [...PRICE_TICKS].reverse().find((tick) => tick <= dataMin * 0.9) ??
      10 ** Math.floor(Math.log10(dataMin * 0.8));
    const xMax =
      PRICE_TICKS.find((tick) => tick >= dataMax * 1.12) ??
      10 ** Math.ceil(Math.log10(dataMax * 1.2));
    const xTicks = PRICE_TICKS.filter((tick) => tick >= xMin - 1e-9 && tick <= xMax + 1e-9);

    const maxComposite = Math.max(...scored.map((model) => model.composite ?? 0));
    const yMax = Math.max(60, Math.ceil(maxComposite / 10) * 10);
    const yTicks: number[] = [];
    for (let value = 0; value <= yMax; value += 10) yTicks.push(value);

    const logMin = Math.log10(xMin);
    const logMax = Math.log10(xMax);
    const xScale = (price: number) =>
      pad.left + ((Math.log10(price) - logMin) / (logMax - logMin)) * plotW;
    const yScale = (value: number) => pad.top + (1 - value / yMax) * plotH;

    const isoLines = ISO_VALUES.map((isoValue) => {
      const startPrice = xMin;
      const endPrice = Math.min(xMax, yMax / isoValue);
      if (endPrice <= startPrice) return null;
      const x1 = xScale(startPrice);
      const y1 = yScale(Math.min(yMax, isoValue * startPrice));
      const x2 = xScale(endPrice);
      const y2 = yScale(Math.min(yMax, isoValue * endPrice));
      const labelX = Math.min(x2 - 6, plot.right - 6);
      const labelY = clamp(y2 - 7, pad.top + 12, plot.bottom - 6);
      return { isoValue, x1, y1, x2, y2, labelX, labelY };
    }).filter((line): line is NonNullable<typeof line> => line !== null);

    const orderedModels = [...scored].sort((a, b) => {
      const aHighlighted = highlightedIds.has(a.id) ? 1 : 0;
      const bHighlighted = highlightedIds.has(b.id) ? 1 : 0;
      if (aHighlighted !== bHighlighted) return aHighlighted - bHighlighted;
      if (a.qualified !== b.qualified) return Number(a.qualified) - Number(b.qualified);
      return a.value - b.value;
    });

    const points: PointLayout[] = orderedModels.map((model) => {
      const isHighlighted = highlightedIds.has(model.id);
      const regionColor = model.region === 'cn' ? COLOR_CN : COLOR_OVERSEAS;
      const fill = !model.qualified ? '#6E7A8D' : regionColor;
      const radius = isHighlighted ? 7.5 : model.qualified ? 4.9 : 3.4;
      const opacity = !model.qualified ? 0.46 : isHighlighted ? 1 : 0.78;
      return {
        model,
        px: xScale(model.blendedPrice),
        py: yScale(model.composite ?? 0),
        highlighted: isHighlighted,
        radius,
        fill,
        opacity,
      };
    });

    // 标签避让：把「高亮模型的圆点」与「已放好的标签」当作障碍物，
    // 未达门槛的灰点不参与避让（否则密集区容易无解）。
    const obstacles: Box[] = points
      .filter((point) => point.highlighted)
      .map((point) => ({
        x: point.px - 8,
        y: point.py - 8,
        w: 16,
        h: 16,
      }));
    const highlightedModels = scored
      .filter((model) => highlightedIds.has(model.id))
      .sort((a, b) => b.value - a.value);
    const labels: LabelLayout[] = [];

    const collides = (box: Box): boolean =>
      obstacles.some(
        (other) =>
          !(
            box.x + box.w + 3 <= other.x ||
            other.x + other.w + 3 <= box.x ||
            box.y + box.h + 3 <= other.y ||
            other.y + other.h + 3 <= box.y
          ),
      );

    for (const model of highlightedModels) {
      const px = xScale(model.blendedPrice);
      const py = yScale(model.composite ?? 0);
      const textW = Math.min(158, Math.max(42, model.name.length * 6.05 + 8));

      // 系统化搜索候选位置：先扫同一水平线，再逐层上下偏移，取离圆点最近且不重叠的一处。
      let best: { lx: number; ly: number; anchor: LabelAnchor; box: Box } | null = null;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const dy of [0, -18, 18, -34, 34, -52, 52]) {
        for (const dx of [16, -16, 0, 30, -30, 46, -46, 66, -66, 86, -86]) {
          const anchor: LabelAnchor = dx > 4 ? 'start' : dx < -4 ? 'end' : 'middle';
          const lx = px + dx;
          const ly = py + dy;
          const x0 = anchor === 'end' ? lx - textW : anchor === 'middle' ? lx - textW / 2 : lx;
          const box: Box = { x: x0, y: ly - 8, w: textW, h: 16 };
          if (box.x < plot.left + 2 || box.x + box.w > plot.right - 2) continue;
          if (box.y < pad.top - 6 || box.y + box.h > plot.bottom + 2) continue;
          if (collides(box)) continue;

          // 打分：竖直偏移惩罚更大，优先贴近圆点、其次贴近同一水平线
          const score = Math.abs(dx) * 0.6 + Math.abs(dy) * 1.35;
          if (score < bestScore) {
            bestScore = score;
            best = { lx, ly, anchor, box };
          }
        }
        // 同一水平线一旦找到就无需再往下找
        if (best && dy === 0) break;
      }

      if (!best) continue; // 实在放不下就不画标签，避免糊成一团

      obstacles.push(best.box);
      labels.push({ model, px, py, lx: best.lx, ly: best.ly, anchor: best.anchor });
    }

    return { height, pad, plotW, plotH, plot, xTicks, yTicks, xScale, yScale, isoLines, points, labels };
  }, [scored, highlighted, width]);

  const hoveredModel = hoveredId ? scored.find((model) => model.id === hoveredId) ?? null : null;
  let tooltipStyle: CSSProperties | undefined;
  if (chart && hoveredModel) {
    const px = chart.xScale(hoveredModel.blendedPrice);
    const py = chart.yScale(hoveredModel.composite ?? 0);
    const flipLeft = px > width - TOOLTIP_WIDTH - 34;
    tooltipStyle = {
      left: clamp(flipLeft ? px - TOOLTIP_WIDTH - 16 : px + 16, 8, Math.max(8, width - TOOLTIP_WIDTH - 8)),
      top: clamp(py - 86, 8, Math.max(8, chart.height - 172)),
      width: TOOLTIP_WIDTH,
    };
  }

  const activate = (model: ScoredModel) => {
    setHoveredId(null);
    onSelect(model);
  };

  const onPointKeyDown = (event: KeyboardEvent<SVGGElement>, model: ScoredModel) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate(model);
    }
  };

  return (
    <section className="section landscape" id="landscape">
      <div className="container">
        <Reveal>
          <SectionHeading
            eyebrow="LANDSCAPE / 能力 × 价格全景"
            title={
              <>
                把全部模型，画在<em>同一张图</em>上
              </>
            }
            description="横轴是混合价格（对数刻度），纵轴是综合能力分（0–100，AA 40% + Agent 20% + WebDev 20% + 调用量 20%）。越靠左上，越全能也越便宜；虚线是等性价比线，点越高、越靠左，性价比越极致。"
          />
        </Reveal>

        <Reveal delay={80}>
          <div className="chart-card">
            <div className="chart-top">
              <div className="chart-legend" aria-label="图例">
                <span>
                  <i className="legend-dot cn" aria-hidden="true" />
                  国模
                </span>
                <span>
                  <i className="legend-dot overseas" aria-hidden="true" />
                  海外
                </span>
                <span>
                  <i className="legend-ring" aria-hidden="true" />
                  十强高亮
                </span>
                <span>
                  <i className="legend-dot dim" aria-hidden="true" />
                  未达门槛
                </span>
                <span>
                  <i className="legend-dash" aria-hidden="true" />
                  等性价比线 V
                </span>
              </div>
              <span className="chart-highlight-pill">
                <span className="pulse-mini" aria-hidden="true" />
                高亮：{highlightLabel}
              </span>
            </div>

            <div className="chart-scroll-hint">← 左右滑动查看完整图表 →</div>

            <div className="chart-scroll">
              <div className="chart-inner" ref={innerRef}>
                {chart ? (
                  <>
                    <svg
                      width={width}
                      height={chart.height}
                      viewBox={`0 0 ${width} ${chart.height}`}
                      role="img"
                      aria-label={`能力与价格散点图，共 ${scored.length} 个模型，高亮 ${highlightLabel}`}
                    >
                      {/* 横向网格与 Y 轴刻度 */}
                      {chart.yTicks.map((tick) => (
                        <g key={`y-${tick}`}>
                          <line
                            x1={chart.pad.left}
                            x2={chart.plot.right}
                            y1={chart.yScale(tick)}
                            y2={chart.yScale(tick)}
                            className={tick === 0 ? 'chart-axis-line' : 'chart-grid-line'}
                          />
                          <text
                            x={chart.pad.left - 10}
                            y={chart.yScale(tick)}
                            className="chart-tick"
                            textAnchor="end"
                            dominantBaseline="central"
                          >
                            {tick}
                          </text>
                        </g>
                      ))}

                      {/* 纵向网格与 X 轴刻度（对数） */}
                      {chart.xTicks.map((tick) => (
                        <g key={`x-${tick}`}>
                          <line
                            x1={chart.xScale(tick)}
                            x2={chart.xScale(tick)}
                            y1={chart.pad.top}
                            y2={chart.plot.bottom}
                            className="chart-grid-line vertical"
                          />
                          <text
                            x={chart.xScale(tick)}
                            y={chart.plot.bottom + 22}
                            className="chart-tick"
                            textAnchor="middle"
                          >
                            {tick >= 1 ? `$${tick}` : formatPrice(tick)}
                          </text>
                        </g>
                      ))}

                      {/* 等性价比线 */}
                      {chart.isoLines.map((line) => (
                        <g key={`iso-${line.isoValue}`}>
                          <line
                            x1={line.x1}
                            y1={line.y1}
                            x2={line.x2}
                            y2={line.y2}
                            className="chart-iso-line"
                          />
                          <text x={line.labelX} y={line.labelY} className="chart-iso-label" textAnchor="end">
                            V={line.isoValue}
                          </text>
                        </g>
                      ))}

                      {/* 坐标轴标题 */}
                      <text x={chart.pad.left} y={chart.pad.top - 16} className="chart-axis-title" textAnchor="start">
                        综合能力分 ↑
                      </text>
                      <text
                        x={chart.plot.right}
                        y={chart.height - 10}
                        className="chart-axis-title"
                        textAnchor="end"
                      >
                        混合价格 · USD / 1M tokens（对数刻度）→
                      </text>

                      {/* 圆点 */}
                      {chart.points.map((point) => {
                        const { model } = point;
                        const isHovered = hoveredId === model.id;
                        return (
                          <g
                            key={model.id}
                            className={`chart-point ${point.highlighted ? 'is-highlighted' : ''}`}
                            tabIndex={0}
                            role="button"
                            aria-label={`${model.name}，${model.region === 'cn' ? '国模' : '海外'}，综合能力分 ${model.composite ?? '—'}，AA 智能指数 ${model.intelligence}，混合价 ${formatPrice(model.blendedPrice)}，性价比 ${formatValue(model.value)} 分/美元${point.highlighted ? '，当前十强' : ''}${model.qualified ? '' : '，未达主力线'}`}
                            onMouseEnter={() => setHoveredId(model.id)}
                            onMouseLeave={() => setHoveredId((current) => (current === model.id ? null : current))}
                            onFocus={() => setHoveredId(model.id)}
                            onBlur={() => setHoveredId((current) => (current === model.id ? null : current))}
                            onClick={() => activate(model)}
                            onKeyDown={(event) => onPointKeyDown(event, model)}
                          >
                            {point.highlighted ? (
                              <circle
                                cx={point.px}
                                cy={point.py}
                                r={point.radius + 5.5}
                                fill="none"
                                stroke={point.fill}
                                strokeWidth={1.5}
                                opacity={isHovered ? 0.75 : 0.36}
                              />
                            ) : null}
                            {isHovered ? (
                              <circle
                                cx={point.px}
                                cy={point.py}
                                r={point.radius + 7}
                                fill={point.fill}
                                opacity={0.14}
                              />
                            ) : null}
                            <circle
                              className="point-core"
                              cx={point.px}
                              cy={point.py}
                              r={point.radius + (isHovered ? 1.4 : 0)}
                              fill={point.fill}
                              opacity={point.opacity}
                              stroke={point.highlighted ? '#0A0E14' : 'rgba(7, 10, 14, 0.65)'}
                              strokeWidth={point.highlighted ? 2 : 1}
                            />
                          </g>
                        );
                      })}

                      {/* 高亮模型的文字标签 */}
                      {chart.labels.map((label) => (
                        <text
                          key={`label-${label.model.id}`}
                          x={label.lx}
                          y={label.ly}
                          textAnchor={label.anchor}
                          dominantBaseline="central"
                          className="chart-label"
                        >
                          {label.model.name}
                        </text>
                      ))}
                    </svg>

                    {hoveredModel && tooltipStyle ? (
                      <div className="chart-tooltip" style={tooltipStyle} role="tooltip">
                        <div className="tooltip-meta">
                          <span
                            className="tooltip-dot"
                            style={{
                              backgroundColor: hoveredModel.region === 'cn' ? COLOR_CN : COLOR_OVERSEAS,
                            }}
                          />
                          {hoveredModel.region === 'cn' ? '国产' : '海外'} ·{' '}
                          {hoveredModel.developerZh || hoveredModel.developer}
                          {hoveredModel.qualified ? null : <span className="tooltip-warn">未达门槛</span>}
                        </div>
                        <div className="tooltip-name">{hoveredModel.name}</div>
                        <div className="tooltip-grid">
                          <div>
                            <span>综合能力</span>
                            <b>{hoveredModel.composite == null ? '—' : hoveredModel.composite}</b>
                          </div>
                          <div>
                            <span>AA 智能指数</span>
                            <b>{hoveredModel.intelligence}</b>
                          </div>
                          <div>
                            <span>混合价</span>
                            <b>{formatPrice(hoveredModel.blendedPrice)}</b>
                          </div>
                        </div>
                        <div className="tooltip-foot tooltip-value">
                          性价比 {formatValue(hoveredModel.value)} 分/美元 · 点击查看完整档案 →
                        </div>
                        <div className="tooltip-foot">点击查看完整档案 →</div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="chart-placeholder" />
                )}
              </div>
            </div>

            <div className="chart-foot">
              <span>
                <i className="legend-dash" aria-hidden="true" />
                V = 性价比指数（分 / 美元），线越靠左上，V 越大
              </span>
              <span>当前配比 {formatRatio(inputWeight)}</span>
              <span>
                {scored.length} 个有效评测模型 · 高亮 {highlighted.length} 个 · 灰点仅作参照
              </span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
