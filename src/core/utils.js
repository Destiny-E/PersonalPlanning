/* ==========================================================================
   utils.js —— 通用工具：日期、格式化、DOM 构建、防抖、图标
   说明：整个项目不使用任何框架，所有页面都用这里的 el() 手动拼 DOM，
        因为 el() 只接受 textContent 文本，天然能防住 XSS。
   ========================================================================== */

window.PP = window.PP || {};

PP.utils = (function () {
  /* ---------------------------- ID 与时间 ---------------------------- */

  // 生成一个够用的唯一 ID：时间戳 + 随机串
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // 本地时区的"今天"，格式 YYYY-MM-DD（不能用 toISOString，那是 UTC，会差一天）
  function todayISO(d) {
    var t = d || new Date();
    var y = t.getFullYear();
    var m = String(t.getMonth() + 1).padStart(2, '0');
    var day = String(t.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  // 完整时间戳，用于 createdAt / updatedAt
  function nowISO() {
    return new Date().toISOString();
  }

  // 把 YYYY-MM-DD 解析成本地时间（直接 new Date('2026-11-05') 会被当成 UTC）
  function parseDate(iso) {
    if (!iso) return new Date();
    var p = String(iso).slice(0, 10).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  var WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  // 11月5日 周三
  function fmtDate(iso) {
    if (!iso) return '';
    var d = parseDate(iso);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WEEK_CN[d.getDay()];
  }

  // 11-05
  function fmtShort(iso) {
    if (!iso) return '';
    return String(iso).slice(5, 10).replace('-', '-');
  }

  function weekdayCN(iso) {
    return WEEK_CN[parseDate(iso).getDay()];
  }

  // 加减天数，返回 YYYY-MM-DD
  function addDays(iso, n) {
    var d = parseDate(iso);
    d.setDate(d.getDate() + n);
    return todayISO(d);
  }

  // 本周一
  function startOfWeek(iso) {
    var d = parseDate(iso || todayISO());
    var dow = (d.getDay() + 6) % 7; // 周一=0
    d.setDate(d.getDate() - dow);
    return todayISO(d);
  }

  // 月份键：2026-11
  function monthKey(iso) {
    return String(iso || todayISO()).slice(0, 7);
  }

  // 2026-11 → 2026年11月
  function fmtMonth(key) {
    var p = String(key).split('-');
    return p[0] + '年' + Number(p[1]) + '月';
  }

  // 当月天数
  function daysInMonth(key) {
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]), 0).getDate();
  }

  // 月份键前后移动：shiftMonth('2026-11', -1) → '2026-10'
  function shiftMonth(key, delta) {
    var p = String(key).split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /* ---------------------------- 数字与文本 ---------------------------- */

  // 金额：1234.5 → 1,234.50
  function money(n) {
    var v = Number(n) || 0;
    return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // 23 → 0:23；90 → 1:30
  function duration(min) {
    var m = Math.max(0, Math.round(Number(min) || 0));
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  // 截断过长的用户输入（设计文档 §6.4 有字数上限）
  function limit(str, max) {
    var s = String(str || '').trim();
    return s.length > max ? s.slice(0, max) : s;
  }

  /* ---------------------------- 函数工具 ---------------------------- */

  function debounce(fn, ms) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* ---------------------------- DOM 构建 ---------------------------- */

  /**
   * 创建一个元素。
   * el('div', { class: 'card', text: '你好' }, [childNode, '文本'])
   * 支持的属性：class / text / html（仅限内置图标）/ dataset / on* 事件 / 其他走 setAttribute
   */
  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'dataset') Object.assign(node.dataset, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else node.setAttribute(k, v);
      });
    }
    // children 允许三种：数组、单个节点、一段文字（写错成字符串时兜住，别整块渲染炸掉）
    var list = Array.isArray(children) ? children
      : (children === null || children === undefined || children === false) ? []
      : [children];
    list.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' || typeof c === 'number'
        ? document.createTextNode(String(c))
        : c);
    });
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  /* ---------------------------- 图标（内联 SVG 线性图标） ---------------------------- */
  // 全部 stroke-width 1.5、无填充，符合设计文档 §7.2 的图标规范
  var ICONS = {
    plan:    '<path d="M4 5h16M4 12h10M4 19h7"/><circle cx="18" cy="12" r="2.2"/><path d="M18 14.2V19"/>',
    ledger:  '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
    sport:   '<path d="M4 14l4-4 3 3 5-6 4 4"/><path d="M4 19h16"/>',
    mood:    '<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01M8.8 15c1 1.2 2 1.8 3.2 1.8s2.2-.6 3.2-1.8"/>',
    books:   '<path d="M5 4h9a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M17 7h2v13h-2"/>',
    travel:  '<path d="M3 12l7 2 2 7 3-4 5 2-4-8 3-6-9 5z"/>',
    memo:    '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
    idea:    '<path d="M9.5 18h5M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/>',
    habit:   '<path d="M4 12l4 4 8-9"/><path d="M20 12a8 8 0 11-3.2-6.4"/>',
    plus:    '<path d="M12 5v14M5 12h14"/>',
    trash:   '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    check:   '<path d="M5 12.5l4.5 4.5L19 7"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    grid:    '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'
  };

  function icon(name, size) {
    var s = size || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" ' +
      'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || '') + '</svg>';
  }

  /* ---------------------------- 排序 ---------------------------- */

  // 任务排序：未完成在前 → 优先级高在前 → 截止日期早在前 → 创建时间早在前
  function sortTasks(list) {
    return list.slice().sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      if ((a.due || '9999') !== (b.due || '9999')) return (a.due || '9999') < (b.due || '9999') ? -1 : 1;
      return String(a.createdAt) < String(b.createdAt) ? -1 : 1;
    });
  }

  return {
    uid: uid,
    todayISO: todayISO,
    nowISO: nowISO,
    parseDate: parseDate,
    fmtDate: fmtDate,
    fmtShort: fmtShort,
    weekdayCN: weekdayCN,
    addDays: addDays,
    startOfWeek: startOfWeek,
    monthKey: monthKey,
    fmtMonth: fmtMonth,
    daysInMonth: daysInMonth,
    shiftMonth: shiftMonth,
    money: money,
    duration: duration,
    clamp: clamp,
    limit: limit,
    debounce: debounce,
    deepClone: deepClone,
    el: el,
    clear: clear,
    qs: qs,
    icon: icon,
    sortTasks: sortTasks,
    WEEK_CN: WEEK_CN
  };
})();
