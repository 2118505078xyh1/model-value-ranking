import { ArrowUpRight } from 'lucide-react';
import { Logo } from './Logo';
import { formatCnTime } from '../lib/format';

interface FooterProps {
  generatedAt: string;
}

export function Footer({ generatedAt }: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <Logo />
            <p>把「综合能力」和「价格」放在同一把尺子上，找到真正值得调用的大模型。</p>
            <div className="footer-update">
              <span className="live-dot" aria-hidden="true" />
              最新快照 {formatCnTime(generatedAt)}（北京时间）
            </div>
          </div>

          <div className="footer-col">
            <h4>数据来源</h4>
            <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer">
              OpenRouter 价格 · 当日调用量
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="https://artificialanalysis.ai/" target="_blank" rel="noreferrer">
              Artificial Analysis 智能指数
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="https://benchlm.ai/benchmarks/arena-agent" target="_blank" rel="noreferrer">
              Arena Agent 榜 · AA Coding Agents
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="https://benchmarklist.com/benchmarks/arena_ai_code/" target="_blank" rel="noreferrer">
              Arena WebDev 榜
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <span className="footer-muted">Arena 榜经公开镜像读取（arena.ai 有访问保护）</span>
          </div>

          <div className="footer-col">
            <h4>自动更新</h4>
            <span>数据快照：每 6 小时抓取一次</span>
            <span>页面检测：每 5 分钟一次，无需刷新</span>
            <span>本地常驻：npm run auto</span>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© 2026 模力值 ModelValue · 公开数据整理，仅供参考，不构成采购建议</span>
          <a href="#top" className="back-top">
            回到顶部 ↑
          </a>
        </div>
      </div>
    </footer>
  );
}
