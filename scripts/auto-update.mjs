#!/usr/bin/env node
/**
 * 本地常驻自动更新器：启动时立即更新一次，之后按固定间隔重复。
 *   npm run auto
 *   UPDATE_INTERVAL_MINUTES=180 npm run auto
 *
 * 配合 `npm run dev` 或 `npm run preview`，页面会自动发现新快照（无需刷新）。
 * 生产环境推荐直接使用仓库内置的 GitHub Actions 定时任务。
 */
import { updateData } from './update-data.mjs';

const intervalMinutes = Math.max(5, Number(process.env.UPDATE_INTERVAL_MINUTES) || 360);

let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const dataset = await updateData();
    console.log(`[auto] 更新成功：${dataset.meta.generatedAt}`);
  } catch (error) {
    console.error(`[auto] 更新失败（保留上一份快照）：${error?.message || error}`);
  } finally {
    running = false;
  }
}

console.log(`[auto] 本地自动更新已启动：每 ${intervalMinutes} 分钟检查一次。按 Ctrl+C 退出。`);
await tick();

setInterval(() => {
  console.log(`[auto] 到达计划时间 ${new Date().toISOString()}，开始拉取最新数据…`);
  void tick();
}, intervalMinutes * 60_000);
