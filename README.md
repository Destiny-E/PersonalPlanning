# 个人规划 Agent（墨野 · 深林）

《人工智能导论》课程大作业。一个纯前端的个人工作台：九个模块记录每天的计划、钱、运动、心情、读书、旅行、备忘、灵感与习惯，W3 会把大模型接进来做「输入即安排」和「数据教练」。

当前进度：**W2（九个模块全部可用，尚未接 AI）**。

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

手机不能双击打开本地 HTML。做法见设计文档 §3：把 `dist/index.html` 传到静态托管，手机访问网址即可（数据仍在手机浏览器里）。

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

## 下一步（W3）

1. 设置页接入模型通道（DeepSeek / 通义 / 智谱 / 豆包预设）
2. 「输入即安排」：一句话 → AI 输出结构化任务 → 提案卡片勾选 → 写入
3. 「数据教练」：把统计口径整理成上下文 → AI 给 3 条洞察 + 1 个行动
4. 读书推荐、旅行行程（复用同一套提案卡片）
