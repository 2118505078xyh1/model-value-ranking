export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="#C9F75A" />
      <path
        d="M8 22V16.5M13.5 22V12M19 22V14.5M24.5 22V9"
        stroke="#0A0C10"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <a className="brand" href="#top" aria-label="模力值 · 回到顶部">
      <LogoMark />
      <span className="brand-text">
        <strong>模力值</strong>
        <span>MODEL VALUE</span>
      </span>
    </a>
  );
}
