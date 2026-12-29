#!/usr/bin/env node
/**
 * 注册/卸载 Windows 计划任务，让本机每 6 小时自动抓取一次最新数据。
 *
 * 用法（需要 PowerShell 7+ / pwsh，或管理员权限的 cmd）：
 *   node scripts/schedule-task.mjs install    # 每 6 小时运行 npm run update
 *   node scripts/schedule-task.mjs uninstall  # 删除计划任务
 *   node scripts/schedule-task.mjs status     # 查看任务状态
 *
 * 说明：任务以当前用户身份运行，命令为
 *   node "<repo>/scripts/update-data.mjs"
 * 每 6 小时触发一次（默认 01:05 / 07:05 / 13:05 / 19:05，避免整点拥挤）。
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TASK_NAME = 'ModelValue-AutoUpdate';
const SCRIPT = path.join(ROOT, 'scripts', 'update-data.mjs');

const action = ['cmd', '/c', 'node', `"${SCRIPT}"`];
const SCHEDULE = { start: '01:05', hoursInterval: 6 };

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} 失败：\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout.trim();
}

function install() {
  const create = [
    '/Create',
    '/TN', TASK_NAME,
    '/TR', action.join(' '),
    '/SC', 'HOURLY',
    '/MO', String(SCHEDULE.hoursInterval),
    '/ST', SCHEDULE.start,
    '/F',
  ];
  // schtasks 的 HOURLY 模式自带 MO 间隔，ST 指定首次启动时间。
  const output = run('schtasks.exe', create);
  console.log(`[schedule] 计划任务「${TASK_NAME}」已创建：每 ${SCHEDULE.hoursInterval} 小时（首次 ${SCHEDULE.start}）运行一次。`);
  console.log(output);
}

function uninstall() {
  try {
    const output = run('schtasks.exe', ['/Delete', '/TN', TASK_NAME, '/F']);
    console.log(`[schedule] 计划任务「${TASK_NAME}」已删除。`);
    console.log(output);
  } catch (error) {
    console.log(`[schedule] 未找到计划任务「${TASK_NAME}」，无需删除。`);
  }
}

function status() {
  try {
    console.log(run('schtasks.exe', ['/Query', '/TN', TASK_NAME, '/V', '/FO', 'LIST']));
  } catch {
    console.log(`[schedule] 计划任务「${TASK_NAME}」不存在。`);
  }
}

const command = process.argv[2] ?? 'status';
try {
  if (command === 'install') install();
  else if (command === 'uninstall') uninstall();
  else if (command === 'status') status();
  else {
    console.error(`未知命令：${command}（可用：install / uninstall / status）`);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(`[schedule] 执行失败：${error?.message || error}`);
  process.exitCode = 1;
}
