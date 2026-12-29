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

/** 单个模型的基础数据（来自数据快照） */
export interface ModelRecord {
  id: string;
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
  /** 是否达到主力线（智能指数 ≥ 30） */
  qualified: boolean;
  url: string;
  description: string;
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
}

export interface Dataset {
  meta: DatasetMeta;
  models: ModelRecord[];
}

/** 附带当前配比下价格与性价比的模型 */
export interface ScoredModel extends ModelRecord {
  /** 混合价：inputWeight × 输入价 + (1 − inputWeight) × 输出价 */
  blendedPrice: number;
  /** 性价比指数：智能指数 ÷ 混合价（分 / 美元） */
  value: number;
}

export interface RankedModel extends ScoredModel {
  rank: number;
}

export type Rankings = Record<Scope, RankedModel[]>;
