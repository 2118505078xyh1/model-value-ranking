import { RefreshCw } from 'lucide-react';
import { Logo } from './Logo';
import { formatShortCnTime } from '../lib/format';

const NAV_ITEMS = [
  { href: '#board', label: '十强榜单' },
  { href: '#signals', label: '热度与 Harness' },
  { href: '#landscape', label: '能力全景' },
  { href: '#method', label: '计算方法' },
];

interface HeaderProps {
  generatedAt: string;
  refreshing: boolean;
  onRefresh: () => void;
}

export function Header({ generatedAt, refreshing, onRefresh }: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Logo />

        <nav className="main-nav" aria-label="页面导航">
          {NAV_ITEMS.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <span
            className="live-pill"
            title={`数据快照时间 ${formatShortCnTime(generatedAt)}（北京时间）。快照每 30 分钟自动更新，页面每 5 分钟检测一次。`}
          >
            <span className="live-dot" aria-hidden="true" />
            <span className="live-text">
              更新于 <time dateTime={generatedAt}>{formatShortCnTime(generatedAt)}</time>
            </span>
            <span className="live-auto">自动 · 30min</span>
          </span>
          <button
            type="button"
            className={`icon-button ${refreshing ? 'is-spinning' : ''}`}
            onClick={onRefresh}
            aria-label="手动检查最新数据"
            title="手动检查最新数据"
            disabled={refreshing}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
