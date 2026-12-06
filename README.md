# 个人规划 Agent（墨野 · 深林）

《人工智能导论》课程大作业。一个纯前端的个人工作台：九个模块记录每天的计划、钱、运动、心情、读书、旅行、备忘、灵感与习惯；再接一个大模型，做「输入即安排」「数据教练」「读书推荐」「旅行行程」四个落点。

- 仓库：`D:\Projects\study_c++\AI_daolun\PersoalPlanning`（分支 `main`，25 个提交）
- 线上：<https://personal-planning-agent.netlify.app/>
- 交付物：`dist/index.html`（250.8 KB，双击即用）、`release/personal-planner.zip`、`docs/课程报告.md`、`docs/slides/个人规划Agent.pptx`
- 当前阶段：W0–W4 全部完成；正在做**安卓套壳移植**（新工程另开，见 `docs/Android-移植步骤.md`）

---

## 给新对话 / 新工作区：接手须知

如果你是在一个新会话里第一次读这个仓库，先看这四条，不用翻全部代码：

1. **产物是"一个 HTML 文件"**。`src/` 是源文件，`python build.py` 把 CSS/JS 全部内联成 `dist/index.html`。改代码只改 `src/`，不要手改 `dist/`。
2. **没有后端、没有框架、没有依赖**。全部是普通 `<script>` + 全局命名空间 `PP`；不用 ES module（`file://` 下 `type="module"` 会被 CORS 拦）。数据在 `localStorage` 的 `pp.v1.state` 里，AI 的 Key 单独放 `pp.v1.ai.key`。
3. **唯一的构建依赖是 Python 3**（`build.py` / `make_release.py` / `serve.py` 都是标准库）。Windows 上双击 `run.bat` 起本地服务器，`run_lan.bat` 让同一 WiFi 的手机访问。
4. **安卓端不是重写**，是用 WebView 加载同一份 `dist/index.html`；`docs/Android-移植步骤.md` 里已经写好 AssetLoader、JS 桥、返回键、文件导入导出、打包发布的全过程和验收清单。

可以把这段话直接粘给新对话：

> 这是一个纯前端个人规划应用（九个模块 + 四个 AI 落点），源码在 `src/`，构建产物是单文件 `dist/index.html`。技术约束：不用 ES module、不用框架、所有用户输入走 textContent、数据存 localStorage 的 `pp.v1.state`。我现在要做的是<你的任务>。请先读 `README.md` 的「代码地图」和「数据模型」两节，再动手。

---

## 怎么打开

三种方式，数据互不相通（同一个浏览器里，`file://` 和 `127.0.0.1` 也是两套存储）。

### 1. 双击打开（最简单，不需要 Python）

```
dist/index.html
```

样式和脚本都内联在这一个文件里，所以单独拷到别的电脑也能用；但**数据不跟着文件走**——数据在浏览器的 localStorage 里。

### 2. 本地服务器（推荐）

```bat
run.bat
```

或者手动：

```bash
python serve.py          # 默认 127.0.0.1:8080
python serve.py 9000     # 换端口
```

然后浏览器打开 <http://127.0.0.1:8080>。`serve.py` 同时是本地 API 代理（`POST /api/chat`），接智谱、豆包这类不允许浏览器直连的模型时要用它。

### 3. 手机看

线上地址：<https://personal-planning-agent.netlify.app/>（数据在各自浏览器里）。

同一 WiFi 直接看电脑这一份：

```bat
run_lan.bat
```

窗口会打印 `手机打开: http://192.168.x.x:8080/`，手机连同一个 WiFi 输入即可。校园网常开 AP 隔离，连不上就改用手机热点；第一次运行要在防火墙弹窗里勾「允许」。

---

## 代码地图

```
src/                          约 6,100 行
  index.html            49     页面骨架（脚本顺序有依赖，别乱调）
  app.js               198     导航、hash 路由、顶栏、AI 悬浮球（唯一知道所有模块的地方）
  styles/
    theme.css          179     CSS 变量、按钮、表单、分段控件
    layout.css         143     .app 栅格、侧栏、移动端底栏
    components.css     769     卡片、任务行、日历、图表容器、AI 抽屉
  core/
    utils.js           203     U：uid/日期/金额/el() 造 DOM/图标
    state.js           218     数据结构、示例数据、分类常量
    store.js           170     S：localStorage 读写、订阅、导入导出、版本迁移
    ui.js              131     toast / 模态框 / 确认框 / stat / empty
    charts.js          217     donut / line / bars，手写 SVG
    router.js           65     hash 路由（#/plan …）
    stats.js           156     PP.stats.snapshot(7|30)：把九模块压成给模型的小抄
    ai.js              233     PP.ai：Provider 预设、Key、直连/代理、错误翻译
    agent.js           327     PP.agent：四个落点的 prompt、JSON 校验、写库
  ai/
    panel.js           213     右下角 AI 抽屉
  modules/
    plan.js            426     每日计划（今日 / 本周 / 长期目标）
    ledger.js          240     我的记账
    sport.js           207     运动打卡（月历）
    mood.js            244     心情日记（表情月历）
    books.js           336     读书收获（年度目标 + AI 推荐）
    travel.js          394     旅行计划（清单 + 行程 + AI 规划）
    memo.js            146     备忘录
    ideas.js           308     灵感（闪念 / 素材 / 看板）
    habits.js          240     习惯打卡（单张月视图）
    settings.js        352     设置、AI 配置、数据导入导出
build.py                        把 src 内联成 dist/index.html，并扫描 sk- 防误提交
make_release.py                 构建 + 生成 release/ 分发包与 deploy/
serve.py                        静态服务器 + /api/chat 代理（--lan 开放局域网）
run.bat / run_lan.bat           本机 / 局域网一键启动
dist/index.html                 构建产物（交付用）
docs/                           设计文档、验证记录、报告、PPT、移植步骤
tests/                          W0 时期的探针页面，留作记录
```

依赖方向是单向的：`utils → state → store → 各 core → modules → app`。`modules` 之间不互相 import，跨模块的数据共享只能走 `store`。

---

## 数据模型

存储键 `pp.v1.state`，一个 JSON。顶层：

```js
{
  meta:    { version: 2, createdAt, updatedAt },
  settings:{ theme, simpleMode, fontSize, bookGoal: 24,
             ai: { provider, baseURL, model, rememberKey, autoWriteNew, useProxy } },
  tasks, goals, ledger, sports, moods, books, travel, memos, ideas, habits,
  aiHistory,
  ui:      { activeTab, demoLoaded }
}
```

各实体字段（写代码或改结构时照这个来）：

| 数组 | 关键字段 |
| --- | --- |
| `tasks` | `id, title, category, priority(1高–3低), due, estimate(分钟), done, createdAt, doneAt, isDemo, fromAI` |
| `goals` | `id, title, progress(0–100), due, milestones[{id,title,done}]` |
| `ledger` | `id, type(expense/income), category, amount, note, date, createdAt` |
| `sports` | `id, sport, minutes, date, createdAt` |
| `moods` | `id, date, mood(happy/satisfied/calm/tired/irritable/down), sleep, energy, text` |
| `books` | `id, title, author, status(reading/done/wish), startDate, endDate, minutes, rating(0–10), review` |
| `travel` | `id, destination, startDate, endDate, people, budget, prefs[], packing[{id,text,done}], itinerary[{id,day,slot,text,done}], aiNote` |
| `memos` | `id, tab(study/life), text, tags[], createdAt` |
| `ideas` | `id, kind(flash/material), text, tags[], date`；素材另有 `title, category, url` |
| `habits` | `id, name, emoji, freq(daily/weekly), records{'YYYY-MM-DD':true}` |

约定：

- **同一天的心情只保留一条**（再写就是覆盖），所以 `moods` 按 `date` 当主键用。
- **任务只有一份列表**：今日清单 = `due === 今天`，本周计划 = `due` 落在本周七天，长期目标单独存 `goals`。
- `isDemo: true` 是示例数据，设置页「清除示例」只删这些，不动用户自己录的。
- 结构变了就改 `store.js` 的 `migrate()` 并把 `meta.version` 加一；`emptyState()` 的版本号要和它对齐。

## 对外 API（都是全局对象）

| 命名空间 | 常用方法 |
| --- | --- |
| `PP.utils` (`U`) | `uid todayISO nowISO parseDate fmtDate fmtShort weekdayCN addDays startOfWeek monthKey fmtMonth daysInMonth shiftMonth money duration clamp limit debounce deepClone el clear qs icon sortTasks` |
| `PP.state` | `emptyState createWithDemo demoData CATEGORIES TASK_CATEGORIES CATEGORY_COLORS` |
| `PP.store` (`S` 实例) | `load get update setUI subscribe exportJSON download importJSON clearDemo resetAll flush` |
| `PP.ui` | `toast openModal confirm prompt stat empty` |
| `PP.charts` | `donut(items,opts) line(items,opts) bars(items,opts)` |
| `PP.router` | `start go register currentId` |
| `PP.stats` | `snapshot(range) miniContext() lastDays()` |
| `PP.ai` | `PRESETS config preset getKey setKey clearKey hasKey saveConfig useProxy chat chatJSON parseJSON test endpoint` |
| `PP.agent` | `plan(text) coach(range) books() trip(t) apply(actions) describe(a) normalizeActions(list) LEDGER_CATEGORIES` |

模块统一长这样，`mount` 里订阅一次，数据一变就整块重绘：

```js
PP.modules.plan = (function () {
  var el;
  function render() { /* 用 U.el() 重建整个页面 */ }
  function mount(node) { el = node; S.subscribe(render); render(); }
  function unmount() { /* 解绑事件 */ }
  return { mount: mount, unmount: unmount };
})();
```

---

## AI 层怎么工作

四个落点，全部走同一条流水线：

```
组装上下文（stats.js 压成 1–2 KB 的 JSON）
  → 调模型（ai.js：直连或本地代理，45s 超时）
  → 解析 JSON + 白名单校验（agent.js：未知字段丢弃、数字夹到合法区间）
  → 出提案卡片（panel.js / books.js / travel.js）
  → 用户勾选确认 → apply() 写库 → 记到 aiHistory
```

- **上下文压缩**：不把原始记录发给模型，只发聚合后的数字（运动 265 分钟 / 7 次、任务 4 条完成 1 条…）。日记正文、账目明细都不外发。
- **权限**：默认「提案 → 确认」；设置里可以打开「新增直接写」；修改和删除永远要确认。
- **服务商**：DeepSeek、通义可浏览器直连；智谱、豆包必须走「本地代理」（`serve.py` 的 `/api/chat`，有域名白名单）。
- **Key**：默认只在内存；勾「记住」才写 `pp.v1.ai.key`。导出的 JSON 里不含 Key。
- **实测耗时**：连接测试 0.9s、输入即安排 1.0s、读书推荐 1.3s、数据教练 3.1s、旅行行程 4.4s（DeepSeek `deepseek-chat`）。

---

## 几个约定（改代码前请先看）

- **不用 ES module**：全部普通 `<script>` + 全局 `PP`，这样双击 `file://` 才不会被 CORS 拦。
- **所有用户内容用 `textContent`**：`U.el()` 的 `text` 走 `textContent`，只有内置图标用 `html`，防 XSS；模型返回的内容同样当纯文本。
- **每次改动立即写库**：300ms 防抖，切页/关页面强制 flush，刷新不丢数据。
- **不要用 Windows PowerShell 的 `Get-Content | Set-Content` 改含中文的源文件**（会把 UTF-8 当 GBK 写坏，曾经弄丢过整条 `.card` 规则）；用编辑工具改。
- **`run.bat` / `run_lan.bat` 必须是纯 ASCII + CRLF**，`cmd` 会按 GBK 解析 `.bat`，写中文会变成乱码命令。
- 端口固定 `8080`；`localhost` 和 `127.0.0.1` 是两个源，别互相找数据。

## 怎么改 / 怎么发版

```bash
python build.py          # 改完 src 之后内联，产出 dist/index.html
python make_release.py   # 再生成 release/ 三件套 + deploy/index.html
```

`build.py` 命中 `sk-` 或 `api_key` 会直接失败，防止把 Key 提交上去。开发时也可以只开 `src/index.html`（引用外部文件），改完刷新即可。

分发给别人就发 `release/personal-planner.zip`：对方解压后双击 HTML，不用装任何东西；AI 要他自己的 Key，不填也能用九个模块。

## 交付材料

| 文件 | 内容 |
| --- | --- |
| `dist/index.html` | 成品，双击即用 |
| `release/personal-planner.zip` | 可以直接发给别人的包 |
| `docs/课程报告.md` | 课程报告正文 |
| `docs/slides/个人规划Agent.pptx` | 课堂展示 10 页 |
| `docs/slides/preview/contact-slide.png` | 10 页总览图 |
| `docs/设计文档.md` | 需求、决策、九模块规格、AI 设计、里程碑 |
| `docs/W0-验证报告.md` | 四项技术验证的原始数据 |
| `docs/W3-AI联调记录.md` | 真实调用输出与耗时 |
| `docs/W4-部署与演示.md` | 上线步骤、演示台词、故障救场 |
| `docs/Android-移植步骤.md` | WebView 套壳移植的完整步骤 |

## 已验证的环境

- Windows 11 + Microsoft Edge 156 + Python 3.12.7
- 桌面 1280×940、移动 400×860 布局均正常
- 线上 HTTPS、局域网 HTTP、`file://` 三种形态都跑过真实调用

## 已知限制

- 没有流式输出，数据教练要等 3 秒左右（界面上有"正在想"的占位）。
- 没有 token 计数和成本显示。
- 模型偶尔会把地名/日期排错，所以 AI 结果一律是"提案"，要你确认才写入。
- 数据只在本机浏览器：换电脑要导出 JSON，手机和电脑不通。
- 「记住 Key」在 `file://` 下风险最高（同机其他本地页面能读到），演示时建议不勾。

## 下一步

1. 安卓套壳：按 `docs/Android-移植步骤.md` 走，重点是 `WebViewAssetLoader` + 导出用的 JS 桥。
2. 多轮工具调用：从 `src/core/agent.js` 的 `apply()` 往外扩，把「取数 → 调一次 → 校验写入」升级成 ReAct。
3. 把两周真实使用数据整理成案例，补进报告。
