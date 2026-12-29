const trimZeros = (text: string): string => (text.includes('.') ? text.replace(/\.?0+$/, '') : text);

/** 性价比指数：大数取整、中数保留一位小数，统一千分位 */
export function formatValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1000) return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  if (value >= 100) return new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(1);
}

/** 美元单价（USD / 1M tokens），按量级自动选择小数位 */
export function formatPrice(price: number | null | undefined): string {
  if (price == null || !Number.isFinite(price)) return '—';
  if (price >= 100) return `$${price.toFixed(0)}`;
  if (price >= 1) return `$${price.toFixed(2)}`;
  if (price >= 0.1) return `$${trimZeros(price.toFixed(3))}`;
  if (price >= 0.01) return `$${trimZeros(price.toFixed(4))}`;
  if (price >= 0.001) return `$${trimZeros(price.toFixed(5))}`;
  return `$${trimZeros(price.toPrecision(2))}`;
}

/** 上下文窗口：1,048,576 → 1M；262,144 → 262K */
export function formatContext(tokens: number | null | undefined): string {
  if (!tokens || !Number.isFinite(tokens)) return '—';
  if (tokens >= 1_000_000) return `${trimZeros((tokens / 1_000_000).toFixed(1))}M`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K`;
  return String(tokens);
}

export function formatTokens(tokens: number): string {
  return new Intl.NumberFormat('en-US').format(tokens);
}

/** 0–100 分制分数：76.8 → "76.8"，80 → "80" */
export function formatScore(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return trimZeros(value.toFixed(digits));
}

/** 中文大数：125016300000000 → "125 万亿"；1686112132178 → "1.7 万亿" */
export function formatCnCompact(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const units: Array<[number, string]> = [
    [1e12, '万亿'],
    [1e8, '亿'],
    [1e4, '万'],
  ];
  for (const [base, unit] of units) {
    if (abs >= base) {
      const scaled = value / base;
      const text = Math.abs(scaled) >= 100 ? scaled.toFixed(0) : trimZeros(scaled.toFixed(digits));
      return `${text} ${unit}`;
    }
  }
  return new Intl.NumberFormat('en-US').format(Math.round(value));
}

/** 输入占比 → 最简整数比，例如 0.75 → "3 : 1" */
export function formatRatio(inputWeight: number): string {
  const inPercent = Math.round(inputWeight * 100);
  const outPercent = 100 - inPercent;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(inPercent, outPercent) || 1;
  return `${inPercent / divisor} : ${outPercent / divisor}`;
}

export function formatPercent(fraction: number, digits = 0): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 10) return `${value.toFixed(0)} 倍`;
  if (value >= 2) return `${value.toFixed(1)} 倍`;
  return `${value.toFixed(2)} 倍`;
}

/** 北京时间，格式 YYYY-MM-DD HH:mm */
export function formatCnTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  const hour = pick('hour') === '24' ? '00' : pick('hour');
  return `${pick('year')}-${pick('month')}-${pick('day')} ${hour}:${pick('minute')}`;
}

/** 北京时间，格式 MM-DD HH:mm（用于顶栏胶囊） */
export function formatShortCnTime(iso: string): string {
  const full = formatCnTime(iso);
  return full.length >= 16 ? full.slice(5) : full;
}

export function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  return date.slice(0, 10);
}

const MODALITY_LABELS: Record<string, string> = {
  text: '文本',
  image: '图像',
  audio: '音频',
  video: '视频',
  file: '文件',
};

export function formatModalities(modalities: string[]): string {
  if (!modalities.length) return '—';
  return modalities.map((item) => MODALITY_LABELS[item] ?? item).join(' / ');
}
