import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { StatsStrip, type StatItem } from './components/StatsStrip';
import { Leaderboard } from './components/Leaderboard';
import { LandscapeChart } from './components/LandscapeChart';
import { SignalTables } from './components/SignalTables';
import { Methodology } from './components/Methodology';
import { Footer } from './components/Footer';
import { ModelDrawer } from './components/ModelDrawer';
import { LogoMark } from './components/Logo';
import { useDataset } from './hooks/useDataset';
import {
  clampInputWeight,
  getCapabilityLeader,
  getCapabilityRank,
  getRankings,
  scoreModels,
} from './lib/metrics';
import { formatRatio } from './lib/format';
import type { ModelRecord, Scope } from './types';

type ActiveTab = 'cn' | 'global';

const SCOPE_HIGHLIGHT_LABEL: Record<Scope, string> = {
  cn: '国模十强',
  global: '全球十强',
  overseas: '海外十强',
};

interface BootScreenProps {
  error: string | null;
  onRetry: () => void;
}

function BootScreen({ error, onRetry }: BootScreenProps) {
  return (
    <div className="boot-screen">
      <div className="boot-card">
        <LogoMark size={46} />
        <h1>模力值</h1>
        <p className="boot-sub">AI MODEL VALUE INDEX</p>
        {error ? (
          <>
            <p className="boot-msg">榜单数据加载失败：{error}</p>
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              重新加载
            </button>
          </>
        ) : (
          <>
            <p className="boot-msg">正在读取最新数据快照…</p>
            <div className="boot-bar" aria-hidden="true">
              <i />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { dataset, error, refreshing, toast, refresh, retry } = useDataset();

  const [inputWeight, setInputWeight] = useState(0.75);
  const [activeTab, setActiveTab] = useState<ActiveTab>('cn');
  const [overseasOnly, setOverseasOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const didInitWeight = useRef(false);

  const models = dataset?.models;
  const meta = dataset?.meta;

  useEffect(() => {
    if (!meta || didInitWeight.current) return;
    didInitWeight.current = true;
    setInputWeight(clampInputWeight(meta.defaultInputWeight));
  }, [meta]);

  const scored = useMemo(() => (models ? scoreModels(models, inputWeight) : []), [models, inputWeight]);
  const rankings = useMemo(() => getRankings(scored, meta?.topN ?? 10), [scored, meta?.topN]);
  const capabilityLeader = useMemo(() => getCapabilityLeader(scored), [scored]);

  const scope: Scope = activeTab === 'cn' ? 'cn' : overseasOnly ? 'overseas' : 'global';
  const ranking = rankings[scope];

  const handleSelect = useCallback((model: ModelRecord) => {
    setSelectedId(model.id);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedId(null);
  }, []);

  const handleInputWeightChange = useCallback((weight: number) => {
    setInputWeight(clampInputWeight(weight));
  }, []);

  const selectedModel = useMemo(
    () => (selectedId ? scored.find((model) => model.id === selectedId) ?? null : null),
    [selectedId, scored],
  );
  const selectedCapabilityRank = selectedModel ? getCapabilityRank(scored, selectedModel.id) : null;

  if (!dataset || !meta) {
    return <BootScreen error={error} onRetry={retry} />;
  }

  const champion = rankings.cn[0];
  const runnerUp = rankings.cn[1] ?? null;
  const globalCnCount = rankings.global.filter((model) => model.region === 'cn').length;

  const stats: StatItem[] = [
    {
      value: meta.totalModels,
      label: '已追踪模型',
      note: 'OpenRouter 全量在列条目',
    },
    {
      value: meta.benchmarkedModels,
      label: '有效评测',
      note: '带 AA 智能指数的付费基础模型',
    },
    {
      value: meta.qualifiedModels,
      label: '达标主力',
      note: `AA ≥ ${meta.capabilityFloor} 且 ≥ ${meta.minCoverage} 路信号 · 国模 ${meta.domesticQualified} / 海外 ${meta.overseasQualified}`,
    },
    {
      value: (
        <>
          {globalCnCount}
          <span className="stat-unit"> / {meta.topN}</span>
        </>
      ),
      label: '全球十强中的国模',
      note: `按当前 ${formatRatio(inputWeight)} 配比与综合能力分计算`,
    },
  ];

  return (
    <div className="app">
      <Header generatedAt={meta.generatedAt} refreshing={refreshing} onRefresh={refresh} />

      <main>
        <Hero
          champion={champion}
          runnerUp={runnerUp}
          inputWeight={inputWeight}
          onSelect={handleSelect}
        />

        <StatsStrip items={stats} />

        <Leaderboard
          ranking={ranking}
          activeTab={activeTab}
          overseasOnly={overseasOnly}
          scope={scope}
          inputWeight={inputWeight}
          capabilityLeader={capabilityLeader}
          capabilityFloor={meta.capabilityFloor}
          onTabChange={setActiveTab}
          onOverseasOnlyChange={setOverseasOnly}
          onInputWeightChange={handleInputWeightChange}
          onSelect={handleSelect}
        />

        <SignalTables
          usage={dataset.boards.usage}
          harness={dataset.boards.harness}
          usageDate={meta.usageDate}
          generatedAt={meta.generatedAt}
          models={scored}
          onSelect={handleSelect}
        />

        <LandscapeChart
          scored={scored}
          inputWeight={inputWeight}
          highlighted={ranking}
          highlightLabel={SCOPE_HIGHLIGHT_LABEL[scope]}
          onSelect={handleSelect}
        />

        <Methodology meta={meta} inputWeight={inputWeight} example={ranking[0] ?? null} />

        <Footer generatedAt={meta.generatedAt} />
      </main>

      <ModelDrawer
        model={selectedModel}
        inputWeight={inputWeight}
        weights={meta.weights}
        rankings={rankings}
        capabilityRank={selectedCapabilityRank}
        onClose={handleCloseDrawer}
      />

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-dot" aria-hidden="true" />
          {toast}
        </div>
      ) : null}
    </div>
  );
}
