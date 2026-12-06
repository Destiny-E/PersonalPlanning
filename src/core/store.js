/* ==========================================================================
   store.js —— 数据的读、写、订阅、导出/导入
   规则（设计文档 §6.4）：
     1. 所有修改都走 store.update(fn)，内部做一次深拷贝再提交，避免"改了一半"的脏数据；
     2. 落盘防抖 300ms，页面隐藏时立即写入；
     3. 每次写入更新 meta.updatedAt。
   ========================================================================== */

window.PP = window.PP || {};

PP.store = (function () {
  var U = PP.utils;
  var KEY = 'pp.v1.state';        // 业务数据 + 设置
  var CURRENT_VERSION = 1;

  var state = null;               // 内存中的当前状态（唯一数据源）
  var listeners = [];             // 订阅者：数据一变就重渲染
  var savePending = false;

  /* ---------------------------- 载入 ---------------------------- */

  function migrate(raw) {
    // 版本迁移入口：以后 state 结构变了，在这里按 version 逐级升级
    if (!raw.meta) raw.meta = { version: 0, createdAt: U.nowISO(), updatedAt: U.nowISO() };
    if (!raw.meta.version) raw.meta.version = 0;
    if (raw.meta.version < 1) {
      // 0 → 1：补上 ai 设置块
      raw.settings = raw.settings || {};
      raw.settings.ai = raw.settings.ai || {
        provider: 'deepseek', baseURL: 'https://api.deepseek.com/v1', model: 'deepseek-chat',
        rememberKey: false, autoWriteNew: false, useProxy: false
      };
      raw.meta.version = 1;
    }
    if (raw.meta.version < 2) {
      // 1 → 2：任务不再分 scope（today/week），统一用 due 日期归类。
      // 今日清单、本周计划、AI 排期操作的是同一份 tasks。
      (raw.tasks || []).forEach(function (t) {
        if (t.scope !== undefined) delete t.scope;
        if (!t.due) t.due = U.todayISO();
      });
      raw.meta.version = 2;
    }
    return raw;
  }

  function load() {
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { text = null; }

    if (!text) {
      // 首次打开：给一份示例数据
      state = PP.state.createWithDemo();
      persistNow();
      return state;
    }

    try {
      var raw = JSON.parse(text);
      var before = (raw.meta && raw.meta.version) || 0;
      state = migrate(raw);
      // 补齐后续版本新增的字段，避免旧数据缺 key 导致页面报错
      var base = PP.state.emptyState();
      Object.keys(base).forEach(function (k) {
        if (state[k] === undefined) state[k] = base[k];
      });
      Object.keys(base.settings).forEach(function (k) {
        if (state.settings[k] === undefined) state.settings[k] = base.settings[k];
      });
      // 迁移过就把新版本号落盘，不然每次打开都要重跑一遍迁移
      if (state.meta.version !== before) persistNow();
    } catch (e) {
      console.error('[store] 数据损坏，已重置为示例数据', e);
      state = PP.state.createWithDemo();
      persistNow();
    }
    return state;
  }

  /* ---------------------------- 落盘 ---------------------------- */

  function persistNow() {
    savePending = false;
    try {
      state.meta.updatedAt = U.nowISO();
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      // 常见原因：隐私模式 / 存储配额满
      console.error('[store] 保存失败', e);
      if (PP.ui && PP.ui.toast) PP.ui.toast('保存失败：浏览器存储不可用或已满', 'gold');
    }
  }

  var scheduleSave = U.debounce(persistNow, 300);

  /* ---------------------------- 读写 ---------------------------- */

  function get() { return state; }

  // 统一的写入口：draft 是深拷贝，改完再整体替换
  function update(mutator) {
    var draft = U.deepClone(state);
    mutator(draft);
    state = draft;
    state.meta.updatedAt = U.nowISO();
    notify();
    savePending = true;
    scheduleSave();
    return state;
  }

  // 只改界面记忆（当前分页等），不触发重新渲染
  function setUI(patch) {
    state.ui = Object.assign({}, state.ui, patch);
    savePending = true;
    scheduleSave();
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  function notify() {
    listeners.slice().forEach(function (fn) {
      try { fn(state); } catch (e) { console.error('[store] 订阅回调出错', e); }
    });
  }

  /* ---------------------------- 导出 / 导入 ---------------------------- */

  function exportJSON() {
    return JSON.stringify(state, null, 2);
  }

  // 返回 'browser'（浏览器开始下载）| 'ok'（原生已保存）| 其它字符串（原生保存失败的原因）。
  // 安卓壳里没有 <a download>，由 MainActivity 注入的 AndroidBridge 写进系统「下载」目录。
  function download() {
    var text = exportJSON();
    var name = 'personal-planning-' + U.todayISO() + '.json';

    if (window.AndroidBridge && typeof window.AndroidBridge.saveJSON === 'function') {
      try {
        return String(window.AndroidBridge.saveJSON(name, text) || 'ok');
      } catch (e) {
        return '原生保存调用失败：' + (e && e.message ? e.message : e);
      }
    }

    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return 'browser';
  }

  // 返回 { ok, error }，不抛异常，方便界面提示
  function importJSON(text) {
    var raw;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: '不是合法的 JSON 文件' };
    }
    if (!raw || typeof raw !== 'object' || !raw.meta || !Array.isArray(raw.tasks)) {
      return { ok: false, error: '文件内容不像本应用的数据（缺少 meta 或 tasks）' };
    }
    state = migrate(raw);
    var base = PP.state.emptyState();
    Object.keys(base).forEach(function (k) { if (state[k] === undefined) state[k] = base[k]; });
    persistNow();
    notify();
    return { ok: true };
  }

  /* ---------------------------- 维护操作 ---------------------------- */

  // 只删示例数据，保留用户自己录的
  function clearDemo() {
    update(function (s) {
      ['tasks', 'goals', 'ledger', 'sports', 'moods', 'books', 'travel', 'memos', 'ideas', 'habits']
        .forEach(function (k) {
          s[k] = (s[k] || []).filter(function (item) { return !item.isDemo; });
        });
      s.ui.demoLoaded = false;
    });
  }

  // 清空全部数据（危险操作，界面要二次确认）
  function resetAll() {
    state = PP.state.emptyState();
    state.ui.demoLoaded = false;
    persistNow();
    notify();
  }

  // 页面关闭/切后台前，把还没落盘的改动立刻写掉
  function flush() {
    if (savePending) persistNow();
  }

  return {
    KEY: KEY,
    load: load,
    get: get,
    update: update,
    setUI: setUI,
    subscribe: subscribe,
    exportJSON: exportJSON,
    download: download,
    importJSON: importJSON,
    clearDemo: clearDemo,
    resetAll: resetAll,
    flush: flush
  };
})();
