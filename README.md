# 个人规划 Agent（墨野 · 深林）

《人工智能导论》课程大作业。一个纯前端的个人工作台：九个模块记录每天的计划、钱、运动、心情、读书、旅行、备忘、灵感与习惯；再接一个大模型，做「输入即安排」「数据教练」「读书推荐」「旅行行程」四个落点。

当前进度：**W4（九个模块 + AI 四个落点 + 分发包 + 部署文档 + 课程报告 + 10 页 PPT）**。

---

## 怎么打开

有三种打开方式，数据互不相通（同一个浏览器里，`file://` 和 `127.0.0.1` 是两套存储）。

### 1. 双击打开（最简单，不需要 Python）

```
dist/index.html
```

双击即可。所有样式和脚本都内联在这一个文件里，所以它单独拷到别的电脑也能用，但**数据不会跟着文件走**——数据存在浏览器的 localStorage 里。

### 2. 本地服务器（推荐，之后接 AI 也用它）

```bat
run.bat
```

或者手动：

```bash
python serve.py          # 默认 127.0.0.1:8080
python serve.py 9000     # 换端口
```

然后浏览器打开 <http://127.0.0.1:8080>。

`serve.py` 同时是一个本地 API 代理（`POST /api/chat`），W3 接智谱、豆包这类不允许浏览器直连的模型时会用到它。

### 3. 手机看

**线上地址（推荐，已经部署好）**

<https://personal-planning-agent.netlify.app/>

手机或别人的电脑直接打开这个网址就能用，不用装任何东西。数据集在各自浏览器里，互不相通。

**同一个 WiFi 直接看电脑上的这一份**

```bat
run_lan.bat
```

窗口里会打印 `手机打开: http://192.168.x.x:8080/`，手机连同一个 WiFi、浏览器输这个地址即可。

- 校园网常开 AP 隔离，手机可能连不上——改用手机热点，电脑连热点后再跑一次；
- 第一次运行 Windows 会弹防火墙，两个网络类型都勾上「允许」；
- 手机上的数据在手机浏览器里，和电脑那份不是一套，要同一批数据就用设置页导出/导入 JSON。

想换一个自己的托管地址：`docs/W4-部署与演示.md` 里有 Netlify Drop 的完整步骤（Cloudflare 在这条网络下基本打不开，EdgeOne 免费版默认域名只有 3 小时预览）。

---

## 怎么改

**不要直接改 `dist/index.html`**，它是构建产物。改 `src/` 下的源文件，然后：

```bash
python build.py
```

`build.py` 会把 `src/styles/*.css`、`src/core/*.js`、`src/modules/*.js`、`src/app.js` 全部内联进 `dist/index.html`，并检查有没有把 API Key 误写进代码（命中 `sk-` 或 `api_key` 会直接失败）。

开发时可以只开 `src/index.html`（它引用外部文件），改完刷新即可，不必每次构建——但 `file://` 下的外部脚本没有缓存问题，直接刷新就行。

### 目录

```
src/
  index.html            页面骨架，注意脚本顺序
  app.js                导航、路由、顶栏（唯一"知道所有模块"的地方）
  styles/               theme（变量/控件）→ layout（栅格/侧栏）→ components（组件）
  core/
    utils.js            uid、日期、金额、DOM 构造 U.el()、图标
    state.js            数据结构、示例数据、分类常量
    store.js            localStorage 读写、订阅、导入导出、版本迁移
    ui.js               toast、弹窗、确认框
    charts.js           环图 / 折线 / 柱状（手写 SVG，无第三方库）
    router.js           hash 路由
    stats.js            把九个模块的数据压成给模型看的小抄
    ai.js               模型调用层：Provider 预设、Key、直连/代理、错误翻译
    agent.js            四个落点的 prompt、JSON 校验、提案写库
  ai/
    panel.js            右下角 AI 助手抽屉（输入即安排 + 数据教练）
  modules/
    plan.js             每日计划（今日 / 本周 / 长期目标）
    ledger.js           我的记账
    sport.js            运动打卡
    mood.js             心情日记
    books.js            读书收获
    travel.js           旅行计划
    memo.js             备忘录
    ideas.js            灵感积累
    habits.js           习惯打卡
    settings.js         设置与数据管理
build.py
serve.py
run.bat
dist/index.html         构建产物（交付用）
docs/                   设计文档、W0 验证报告、截图
tests/                  W0 时期的探针页面，保留作记录
```

---

## 几个约定

- **不用 ES module**：全部是普通 `<script>` + 全局命名空间 `PP`，这样双击 `file://` 打开才不会被 CORS 拦。
- **所有用户输入都用 `textContent` 写入**：`U.el()` 的 `text` 走 `textContent`，只有内置图标用 `html`，避免 XSS。
- **每次改动立即写 localStorage**（300ms 防抖，切页/关闭页面时强制 flush），刷新不丢数据。
- **数据键**：`pp.v1.state`；AI 的 Key 单独放 `pp.v1.ai.key`，默认只存在内存里。
- **版本迁移**：`store.js` 的 `migrate()` 处理老数据结构；当前版本 `meta.version = 2`。

## 已验证的环境

- Windows 11 + Microsoft Edge 156 + Python 3.12.7
- 桌面 1280×940、移动 400×860 布局均正常

## 接上大模型

1. 打开应用 → 左下角「设置」→ 第一张卡「AI 助手」。
2. 服务商选 DeepSeek，把 Key 粘进「API Key」，想省事就勾「记住」（存在本机 `pp.v1.ai.key`，不会进导出的 JSON）。
3. 点「测试连接」，显示"通了"就 OK。
4. 右下角「AI 助手」：直接说话拆任务，或点「本周复盘」看数据洞察。
5. 读书页有「AI 推荐」，旅行页有「AI 规划」。

换智谱 / 豆包时：这两个服务商不允许浏览器直连，要在设置里打开「走本地代理」，并先用 `run.bat` 起服务（`serve.py` 会把请求转发到 `/chat/completions`）。

Key 只存在你自己的浏览器里，代码和备份文件里都没有。

## 发给别人（W4）

```bash
python make_release.py
```

会重新构建一次，然后生成：

- `release/personal-planner.html`：单独一个文件，双击就能用；
- `release/HOW-TO-USE.txt`：给对方看的说明（怎么打开、数据在哪、怎么填 Key）；
- `release/personal-planner.zip`：上面两个打包，**发这个 zip**；
- `deploy/index.html`：拖到 Cloudflare Pages / EdgeOne 用的那份。

对方不需要装任何东西；AI 功能需要他自己填 Key，不填也能用九个模块。

## 交付材料

| 文件 | 内容 |
| --- | --- |
| `dist/index.html` | 成品，双击即用 |
| `release/personal-planner.zip` | 可以直接发给别人的包 |
| `docs/课程报告.md` | 课程报告正文 |
| `docs/slides/个人规划Agent.pptx` | 课堂展示 10 页 |
| `docs/slides/preview/contact-slide.png` | 10 页总览图 |
| `docs/W4-部署与演示.md` | 上线步骤、演示台词、故障救场 |
| `docs/W3-AI联调记录.md` | 真实调用输出与耗时 |

## 下一步

1. 把两周真实使用数据整理成案例；
2. 以后想做多轮工具调用时，从 `src/core/agent.js` 的 `apply()` 往外扩。

## 已知限制

- 没有流式输出，教练要等 3 秒左右；
- 没有 token 计数和成本显示；
- 模型偶尔会把地名/日期排错，所以所有 AI 结果都是"提案"，要你点确认才写入。
