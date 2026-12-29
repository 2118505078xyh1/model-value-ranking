# 模力值 · ModelValue

> 每一美元，能买到多少智能？——大模型性价比实时榜单（国模十强 vs 全球十强）

把 **四路第三方能力信号** 与 **OpenRouter 的实时挂牌价** 放进同一个公式：

```
综合能力分 = AA 智能指数 × 40% + Arena Agent × 20% + Arena WebDev × 20% + OpenRouter 当日调用量 × 20%
             （各路原始分先换算为榜内百分位 0–100；缺失信号按剩余权重归一化；至少 2 路信号才计分）
性价比指数 = 综合能力分 ÷ 混合价格          （单位：分 / 美元）
混合价格   = 输入价 × 输入占比 + 输出价 × 输出占比   （USD / 1M tokens）
```

另设两张独立信号副榜：**OpenRouter 当日调用量排行**（模型的 token 调用量）与 **Harness 调用量排行**（OpenRouter 应用榜 Coding Agents 分类的今日 token 调用量）。

数据每 30 分钟自动抓取一次，页面每 5 分钟检测新快照，**无需刷新**即可切换到最新榜单。

---

## 快速开始

```bash
npm install
npm run update     # 抓取一次最新数据（生成 public/data/latest.json）
npm run dev        # 本地开发，默认 http://localhost:5173
```

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 类型检查 + 生产构建到 `dist/` |
| `npm run preview` | 本地预览生产构建 |
| `npm run update` | 抓取一次最新数据快照 |
| `npm run auto` | 常驻本地自动更新器（默认每 30 分钟，`UPDATE_INTERVAL_MINUTES` 可调） |
| `npm run schedule install` | 注册 Windows 计划任务（每 30 分钟自动抓取，`uninstall` 卸载，`status` 查看） |
| `npm run check` | 仅做 TypeScript 类型检查 |

---

## 榜单口径

- **取样**：读取 OpenRouter `/api/v1/models`，仅保留带 AA 智能指数的**付费文本基础模型**；
  剔除 `:free` / `:batch` / `:tee` 变体、`~` 自动别名、零价与负价路由（`openrouter/auto` 等）、非文本输出模型。
- **能力信号**：AA 智能指数（来自 OpenRouter `benchmarks` 字段）、Arena Agent 指数、Arena WebDev ELO（前端 / 网站生成）、OpenRouter 当日 token 调用量；
  四路原始分量纲不同（0–100 / 约 1400 / 约 1900 / token 数），先各自换算为榜内百分位（0–100），再按 **40% / 20% / 20% / 20%** 加权。
  同一条目存在多个档位配置（如 Max / High）时只取最高分。缺失信号按剩余权重归一化；至少拿到 2 路信号才计算综合能力分。
- **入榜门槛**：AA 智能指数 ≥ **30** 且至少 **2 路信号**为主力线，未达线模型不进入正式榜单，只在上方全景图中以灰点呈现。
- **范围**：
  - **国模榜**：仅中国厂商（DeepSeek、阿里通义、月之暗面、智谱 GLM、MiniMax、阶跃星辰、百度文心、腾讯混元、小米、蚂蚁 InclusionAI 等）。
  - **全球榜**：全部模型；可一键「排除国模，仅看海外」。
- **排序**：性价比指数降序；同分时依次比较综合能力分、发布日期、名称。
- **配比**：页面上的滑块只影响混合价（输入/输出 Token 占比 10%–90%，步进 5%），价格、排名、速读结论随之重算；综合能力分与权重不变。
- **副榜**：模型调用量榜取 OpenRouter 公开统计中最新一天的数据；Harness 榜取 OpenRouter 应用与智能体排行「Coding Agents」分类的当日 token 调用量前 15 名（仅含自愿开启用量追踪的公开应用）。另有一张能力信号对照表，把 AA 智能指数超过 30 分的模型作为列，逐行列出 AA 智能指数、Arena Agent 指数与 Arena WebDev ELO。

> 榜单按 API 挂牌单价计算，不含缓存命中、Batch 折扣、免费额度与汇率因素；数据来自公开接口，仅供参考，不构成采购建议。

---

## 自动更新

| 场景 | 方案 |
| --- | --- |
| 本地开发 | `npm run auto` 常驻，每 30 分钟抓取一次 |
| Windows 长期运行 | `npm run schedule install` 注册计划任务，系统空闲时也会自动更新 |
| 服务器部署 | `npm run build` 后用任意静态服务器托管 `dist/`；仓库内置 GitHub Actions |
| GitHub Actions | `.github/workflows/update-data.yml` 每 30 分钟运行 `scripts/update-data.mjs`，有变化就提交新快照并自动部署 Pages |

抓取失败时会**保留上一份可用快照**，不会用空数据覆盖榜单。四个外部信号源若单独抓取失败（例如镜像站对机房 IP 返回 403），会沿用 `data/sources-cache.json` 中上一次成功的数据，并在快照的 `meta.sources` 里标注 `fallback: "cache"` 与缓存时间。

### 新增厂商 / 调整口径

全部集中在 `scripts/update-data.mjs` 与 `scripts/enrich.mjs`：

- `PROVIDERS`（`update-data.mjs`）：开发商档案（中文名、字标、主题色、国别）。新增国产厂商在这里加一行即可自动进入「国模榜」。
- `CAPABILITY_FLOOR`（`update-data.mjs`）：AA 智能指数门槛（默认 30）。
- `WEIGHTS` / `MIN_COVERAGE`（`enrich.mjs`）：四路信号权重（默认 40/20/20/20）与最少信号路数（默认 2）。
- `DEFAULT_INPUT_WEIGHT`（`update-data.mjs`）：默认输入占比（默认 0.75，即 3:1）。
- `TOP_N`（`update-data.mjs`）：榜单长度（默认 10）。

---

## 项目结构

```
model-value-ranking/
├── scripts/
│   ├── update-data.mjs      # 抓取 + 清洗 + 生成快照
│   ├── sources.mjs          # 外部榜单 / 用量的抓取与解析
│   ├── enrich.mjs           # 四路信号匹配、百分位换算、综合能力分与副榜
│   └── auto-update.mjs      # 本地常驻自动更新
├── public/data/latest.json  # 前端读取的数据快照（自动生成）
├── data/history/            # 每日历史快照（自动生成）
├── data/sources-cache.json  # 外部信号上一次成功抓取的缓存（自动生成）
├── src/
│   ├── App.tsx              # 页面编排与状态
│   ├── components/          # Hero / 榜单 / 图表 / 方法论 / 详情抽屉
│   ├── hooks/useDataset.ts  # 快照读取 + 5 分钟轮询
│   ├── lib/                 # 指标计算、格式化、结论生成
│   └── styles/              # 分模块样式
└── .github/workflows/       # 定时自动更新 + Pages 部署
```

---

## 部署

### GitHub Pages（推荐）

仓库内置两个工作流：

| 工作流 | 触发 | 作用 |
| --- | --- | --- |
| `update-data.yml` | 每 30 分钟 / 手动 | 抓取最新数据快照，有变化就提交 |
| `deploy-pages.yml` | 推送到 `main` / 数据更新完成后自动触发 / 手动 | 构建并发布到 GitHub Pages |

启用步骤：**Settings → Pages → Source 选 `GitHub Actions`**。发布后访问 `https://<你的用户名>.github.io/<仓库名>/`。

> Vite 的 `base` 已设为相对路径，因此 Pages 子路径部署可直接打开，无需额外配置。

### 自托管

```bash
npm run build     # 产物在 dist/
npx serve dist    # 或任意静态服务器
```

---

## 数据来源

- [OpenRouter Models API](https://openrouter.ai/api/v1/models) —— 模型清单、挂牌价格、上下文长度、模态。
- [OpenRouter 公开用量统计](https://openrouter.ai/api/frontend/v1/public/stats/rankings/models) —— 当日各模型 token 调用量与请求数。
- [Artificial Analysis](https://artificialanalysis.ai/) —— Intelligence Index 与各细分能力指数（经 OpenRouter `benchmarks` 字段读取）。
- [Arena Agent 榜（benchlm.ai 镜像）](https://benchlm.ai/benchmarks/arena-agent) —— Agent 会话能力。
- [Arena WebDev 榜（benchmarklist.com 镜像）](https://benchmarklist.com/benchmarks/arena_ai_code/) —— 网站 / 前端生成 ELO。
- [OpenRouter 应用与智能体排行](https://openrouter.ai/apps/category/coding) —— Coding Agents（harness）按当日 token 调用量排行。

> arena.ai 原始站有 Cloudflare 访问保护，服务端无法直连，因此 Arena 两榜通过公开镜像读取；评分口径仍以原始榜单为准。任一外部源抓取失败时只降级对应信号并记录在数据文件的 `meta.sources` 中。

数据版权归 OpenRouter、Artificial Analysis、Arena 及各镜像站所有，本项目仅做公开数据的二次整理与可视化。

---

## 安全说明

- 仓库内**不含任何密钥**。如需提高 OpenRouter API 配额，可在 GitHub 仓库设置中添加名为 `OPENROUTER_API_KEY` 的 Secret，工作流会自动读取；不配置也能正常运行（走公开接口）。
- `.env`、`.env.*`、`*.local` 已在 `.gitignore` 中排除，请勿把本地配置提交上来。
- 代码中不包含任何个人路径、账号或设备信息。

---

## 许可

[MIT](./LICENSE) · 数据版权归 OpenRouter 与 Artificial Analysis 所有，本项目仅做公开数据的二次整理与可视化。

