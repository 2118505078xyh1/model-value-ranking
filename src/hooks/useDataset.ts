import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dataset } from '../types';

/** 页面自动检测新快照的间隔：5 分钟 */
const POLL_INTERVAL_MS = 5 * 60 * 1000;

function isDataset(value: unknown): value is Dataset {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  const meta = candidate.meta as Record<string, unknown> | undefined;
  const models = candidate.models;
  return (
    typeof meta === 'object' &&
    meta !== null &&
    typeof meta.generatedAt === 'string' &&
    Array.isArray(models) &&
    models.length > 0
  );
}

function buildDataUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}data/latest.json`;
}

type LoadMode = 'initial' | 'poll' | 'manual';

export interface DatasetState {
  dataset: Dataset | null;
  error: string | null;
  refreshing: boolean;
  toast: string | null;
  refresh: () => void;
  retry: () => void;
}

/**
 * 读取 data/latest.json；每 5 分钟（以及标签页重新可见时）静默检查是否有新快照。
 * 更新数据文件后无需刷新页面，榜单会自动切换到最新快照。
 */
export function useDataset(): DatasetState {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const generatedAtRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (mode === 'manual') setRefreshing(true);
      try {
        const response = await fetch(`${buildDataUrl()}?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload: unknown = await response.json();
        if (!isDataset(payload)) throw new Error('数据格式不正确');

        const previous = generatedAtRef.current;
        generatedAtRef.current = payload.meta.generatedAt;
        setDataset(payload);
        setError(null);

        if (mode === 'manual') {
          showToast(previous && previous !== payload.meta.generatedAt ? '已切换到最新数据快照' : '已是最新数据');
        } else if (mode === 'poll' && previous && previous !== payload.meta.generatedAt) {
          showToast('检测到新快照，榜单已自动更新');
        }
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : '未知错误';
        if (mode === 'initial') {
          setError(message);
        } else if (mode === 'manual') {
          showToast('刷新失败，请稍后再试');
        }
      } finally {
        if (mode === 'manual') setRefreshing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load('poll');
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void load('poll');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  return {
    dataset,
    error,
    refreshing,
    toast,
    refresh: () => void load('manual'),
    retry: () => {
      setError(null);
      void load('initial');
    },
  };
}
