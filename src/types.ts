export type Region = 'cn' | 'overseas';

/** 榜单范围：国模 / 全球（含国模）/ 海外（排除国模） */
export type Scope = 'cn' | 'global' | 'overseas';

/** 开发者档案（由 scripts/update-data.mjs 生成） */
export interface Developer {
  id: string;
  name: string;
  zh: string;
  glyph: string;
  color: string;
  region: Region;
  country: string;
}

/** Arena Agent 榜：真实 Agent 会话能力分（Index） */
export interface ArenaAgentScore {
  rank: number;
  index: number;
  sessions: number | null;
  costPerTask: number | null;
  confidence: string | null;
}

/** Arena WebDev 榜：网站 / 前端生成 ELO */
export interface ArenaWebdevScore {
  rank: number;
  elo: number;
  votes: number | null;
}

/** OpenRouter 当日调用量统计 */
export interface UsageScore {
  date: string | null;
  tokens: number;
  requests: number;
  rank: number;
}

/** 四路信号各自换算后的榜内百分位（0–100），缺信号为 null */
export interface ScoreComponents {
  aa: number | null;
  agent: number | null;
  webdev: number | null;
  usage: number | null;
}

export type SignalKey = keyof ScoreComponents;

export interface SignalWeights {
  aa: number;
  agent: number;
  webdev: number;
  usage: number;
}

/** 单个模型的基础数据（来自数据快照） */
export interface ModelRecord {
  id: string;
  canonicalSlug: string | null;
  name: string;
  provider: string;
  developer: string;
  developerZh: string;
  developerGlyph: string;
  developerColor: string;
  region: Region;
  country: string;
  /** Artificial Analysis Intelligence Index（0–100 标度） */
  intelligence: number;
  /** 输入价，USD / 1M tokens */
  inputPrice: number;
  /** 输出价，USD / 1M tokens */
  outputPrice: number;
  /** 缓存读取价，USD / 1M tokens（未计入混合价） */
  cacheReadPrice: number | null;
  contextLength: number;
  maxOutput: number | null;
  openWeights: boolean;
  releaseDate: string | null;
  inputModalities: string[];
  outputModalities: string[];
  /** AA 细分指数，键名如 codingAgent / finance / strategy ... */
  indices: Record<string, number>;
  /** 是否达到主力线（AA 智能指数 ≥ 30） */
  qualified: boolean;
  url: string;
  description: string;
  /** Arena Agent 榜成绩（未上榜为 null） */
  arenaAgent: ArenaAgentScore | null;
  /** Arena WebDev 榜成绩（未上榜为 null） */
  arenaWebdev: ArenaWebdevScore | null;
  /** OpenRouter 当日调用量（未上榜为 null） */
  usage: UsageScore | null;
  /** 四路信号各自的榜内百分位（0–100） */
  components: ScoreComponents;
  /** 综合能力分（0–100）：四路百分位按权重合成；信号不足时为 null */
  composite: number | null;
  /** 覆盖的信号路数（0–4） */
  coverage: number;
}

export interface SourceStatus {
  ok: boolean;
  error?: string;
}

export interface DatasetMeta {
  generatedAt: string;
  methodologyVersion: string;
  source: string;
  sourceUrl: string;
  benchmarkSource: string;
  benchmarkUrl: string;
  totalModels: number;
  benchmarkedModels: number;
  qualifiedModels: number;
  domesticQualified: number;
  overseasQualified: number;
  capabilityFloor: number;
  defaultInputWeight: number;
  topN: number;
  weights: SignalWeights;
  minCoverage: number;
  /** 达标且拿到综合分的模型数 */
  coverage: number;
  /** 拿到综合分的全部模型数（含未达 AA 主力线） */
  compositeModels: number;
  /** OpenRouter 用量统计对应的日期 YYYY-MM-DD */
  usageDate: string | null;
  harnessCount: number;
  harnessUpdated?: 'live' | 'cache' | 'unavailable';
  sources: Record<string, SourceStatus>;
}

export interface ArenaAgentBoardEntry {
  rank: number;
  name: string;
  developer: string;
  index: number;
  sessions: number | null;
  costPerTask: number | null;
  modelId: string | null;
}

export interface ArenaWebdevBoardEntry {
  rank: number;
  name: string;
  elo: number;
  votes: number | null;
  modelId: string | null;
}

export interface UsageBoardEntry {
  rank: number;
  slug: string;
  provider: string;
  name: string;
  developer: string;
  developerZh: string;
  developerGlyph: string;
  developerColor: string;
  region: Region;
  tokens: number;
  requests: number;
  modelId: string | null;
}

export interface HarnessBoardEntry {
  rank: number;
  name: string;
  tokens: number;
  requests: number;
  categories: string[];
  url: string | null;
}

export interface DatasetBoards {
  arenaAgent: ArenaAgentBoardEntry[];
  arenaWebdev: ArenaWebdevBoardEntry[];
  usage: UsageBoardEntry[];
  harness: HarnessBoardEntry[];
}

export interface Dataset {
  meta: DatasetMeta;
  models: ModelRecord[];
  boards: DatasetBoards;
}

/** 附带当前配比下价格与性价比的模型 */
export interface ScoredModel extends ModelRecord {
  /** 混合价：inputWeight × 输入价 + (1 − inputWeight) × 输出价 */
  blendedPrice: number;
  /** 性价比指数：综合能力分 ÷ 混合价（分 / 美元） */
  value: number;
}

export interface RankedModel extends ScoredModel {
  rank: number;
}

export type Rankings = Record<Scope, RankedModel[]>;
