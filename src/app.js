/* ==========================================================================
   app.js —— 启动入口：搭骨架、注册路由、接管导航
   这是整个应用唯一"知道所有模块"的地方，模块之间互不引用。
   ========================================================================== */

window.PP = window.PP || {};

PP.app = (function () {
  var U = PP.utils;
  var S = PP.store;

  // 九个模块 + 设置。module 是 PP.modules 里的键名（idea → ideas，habit → habits）。
  var NAV = [
    { id: 'plan',    name: '每日计划', icon: 'plan',    sub: '今天、本周与长期目标', module: 'plan' },
    { id: 'ledger',  name: '我的记账', icon: 'ledger',  sub: '记录每一笔，看清钱去哪了', module: 'ledger' },
    { id: 'sport',   name: '运动打卡', icon: 'sport',   sub: '运动记录 · 连续天数', module: 'sport' },
    { id: 'mood',    name: '心情日记', icon: 'mood',    sub: '心情、睡眠与精力', module: 'mood' },
    { id: 'books',   name: '读书收获', icon: 'books',   sub: '年度目标与读书笔记', module: 'books' },
    { id: 'travel',  name: '旅行计划', icon: 'travel',  sub: '目的地、清单与行程', module: 'travel' },
    { id: 'memo',    name: '备忘录',   icon: 'memo',    sub: '学习与生活两栏', module: 'memo' },
    { id: 'idea',    name: '灵感积累', icon: 'idea',    sub: '闪念、素材与看板', module: 'ideas' },
    { id: 'habit',   name: '习惯打卡', icon: 'habit',   sub: '每日习惯与热力图', module: 'habits' }
  ];

  var routes = {};

  /* ---------------------------- 路由注册 ---------------------------- */

  function buildRoutes() {
    routes.settings = { title: '设置', sub: '数据备份与说明', mount: PP.modules.settings.mount, unmount: PP.modules.settings.unmount };

    NAV.forEach(function (item) {
      var mod = PP.modules[item.module];
      routes[item.id] = { title: item.name, sub: item.sub, mount: mod.mount, unmount: mod.unmount };
    });
  }

  /* ---------------------------- 侧栏与底栏 ---------------------------- */

  function buildSidebar() {
    var side = document.getElementById('sidebar');
    U.clear(side);

    side.appendChild(U.el('div', { class: 'brand' }, [
      U.el('div', { class: 'brand-mark', text: '墨' }),
      U.el('div', {}, [
        U.el('div', { class: 'brand-name', text: '个人规划' }),
        U.el('div', { class: 'brand-sub', text: 'PERSONAL PLANNER' })
      ])
    ]));

    var nav = U.el('nav', { class: 'nav' });
    NAV.forEach(function (item) {
      nav.appendChild(navButton(item, false));
    });
    side.appendChild(nav);

    side.appendChild(U.el('div', { class: 'sidebar-foot' }, [
      U.el('div', {
        text: '数据保存在本浏览器',
        style: 'margin-bottom:6px'
      }),
      U.el('button', {
        class: 'nav-item', style: 'height:30px;padding:0 8px;width:100%',
        onclick: function () { PP.router.go('settings'); }
      }, [
        U.el('span', { html: U.icon('settings', 15) }),
        U.el('span', { text: '设置' })
      ])
    ]));
  }

  function navButton(item, mobile) {
    var btn = U.el('button', {
      class: 'nav-item' + (mobile ? ' mobile' : ''),
      dataset: { nav: item.id },
      onclick: function () { PP.router.go(item.id); }
    });
    btn.innerHTML = U.icon(item.icon, mobile ? 20 : 17);
    btn.appendChild(U.el('span', { text: mobile ? item.name.slice(0, 4) : item.name }));
    return btn;
  }

  // 移动端底栏固定五格：四个常用 + 「更多」
  var MOBILE_MAIN = ['plan', 'ledger', 'sport', 'mood'];

  function buildMobileNav() {
    var nav = document.getElementById('mobile-nav');
    U.clear(nav);
    MOBILE_MAIN.forEach(function (id) {
      var item = NAV.filter(function (n) { return n.id === id; })[0];
      nav.appendChild(navButton(item, true));
    });

    // 第五格：更多（弹出其余模块）
    var moreBtn = U.el('button', {
      class: 'nav-item', dataset: { nav: '__more' }, 'aria-label': '更多功能',
      onclick: openMoreSheet
    });
    moreBtn.innerHTML = U.icon('grid', 20);
    moreBtn.appendChild(U.el('span', { text: '更多' }));
    nav.appendChild(moreBtn);
  }

  // 底部弹出面板：放底栏放不下的那几个模块
  function openMoreSheet() {
    var mask = U.el('div', {
      class: 'sheet-mask',
      onclick: function (e) { if (e.target === mask) close(); }
    });
    var sheet = U.el('div', { class: 'sheet' }, [
      U.el('div', { class: 'sheet-handle' }),
      U.el('div', { class: 'sheet-title', text: '全部功能' })
    ]);

    var grid = U.el('div', { class: 'sheet-grid' });
    NAV.forEach(function (item) {
      if (MOBILE_MAIN.indexOf(item.id) >= 0) return;
      grid.appendChild(sheetItem(item.name, item.icon, item.id));
    });
    // 设置不在 NAV 里，单独补一格
    grid.appendChild(sheetItem('设置', 'settings', 'settings'));
    sheet.appendChild(grid);

    function sheetItem(name, icon, id) {
      return U.el('button', {
        class: 'sheet-item',
        onclick: function () {
          close();
          PP.router.go(id);
        }
      }, [
        U.el('span', { class: 'sheet-ico', html: U.icon(icon, 20) }),
        U.el('span', { text: name })
      ]);
    }

    function close() {
      mask.classList.remove('show');
      setTimeout(function () { if (mask.parentNode) mask.parentNode.removeChild(mask); }, 180);
    }

    mask.appendChild(sheet);
    document.body.appendChild(mask);
    // 下一帧加 show，才有上滑动画
    requestAnimationFrame(function () { mask.classList.add('show'); });
  }

  /* ---------------------------- 顶栏 ---------------------------- */

  function buildTopbar() {
    var bar = document.getElementById('topbar');
    U.clear(bar);

    bar.appendChild(U.el('div', { class: 'topbar-title' }, [
      U.el('h1', { id: 'page-title', text: '每日计划' }),
      U.el('div', { class: 'sub', id: 'page-sub', text: '' })
    ]));

    bar.appendChild(U.el('div', { class: 'topbar-actions' }, [
      U.el('button', {
        class: 'btn btn-sm', title: '导出一份 JSON 备份',
        onclick: function () {
          var r = S.download();
          if (r === 'browser') PP.ui.toast('已导出备份', 'accent');
          else if (r === 'ok') PP.ui.toast('已保存到系统「下载」目录', 'accent');
          else PP.ui.toast('保存失败：' + r, 'gold');
        }
      }, [
        U.el('span', { html: U.icon('memo', 14) }),
        U.el('span', { text: '备份' })
      ])
    ]));
  }

  /* ---------------------------- 切换页面时的联动 ---------------------------- */

  function onChange(id, route) {
    // 高亮当前导航；底栏上不在"四个常用"里的页面，高亮「更多」
    var onMain = MOBILE_MAIN.indexOf(id) >= 0;
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (el) {
      var key = el.getAttribute('data-nav');
      var on = key === id || (key === '__more' && !onMain);
      el.classList.toggle('active', on);
      if (on) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });

    var title = document.getElementById('page-title');
    var sub = document.getElementById('page-sub');
    if (title) title.textContent = route.title || '';
    if (sub) sub.textContent = route.sub || '';
    document.title = (route.title || '个人规划') + ' · 个人规划';

    if (S.get().ui.activeTab !== id) S.setUI({ activeTab: id });
    window.scrollTo(0, 0);
  }

  /* ---------------------------- AI 悬浮按钮 ---------------------------- */

  function buildAiFab() {
    var fab = U.el('button', {
      class: 'ai-fab', title: 'AI 助手：说一句话就能安排，也能复盘数据',
      onclick: function () { PP.panel.toggle(); }
    }, [
      U.el('span', { class: 'ai-dot' }),
      U.el('span', { text: 'AI 助手' })
    ]);
    document.body.appendChild(fab);
  }

  /* ---------------------------- 启动 ---------------------------- */

  // 安卓壳里没有本地代理，网页端保存的智谱/豆包配置进来会走不通，开机时改回直连服务商
  function normalizeForAndroid() {
    if (!window.AndroidBridge || !PP.ai) return;
    var ai = S.get().settings.ai;
    var p = PP.ai.PRESETS[ai.provider];
    if (p && p.direct) return;
    var d = PP.ai.PRESETS.deepseek;
    S.update(function (st) {
      st.settings.ai.provider = 'deepseek';
      st.settings.ai.baseURL = d.baseURL;
      st.settings.ai.model = d.model;
      st.settings.ai.useProxy = false;
    });
  }

  /* ---------------------------- 安卓返回键 ---------------------------- */

  // 安卓端按返回键时由原生 MainActivity 调用，按「最小心智负担」的顺序处理：
  //   弹窗 > 底部「更多」面板 > AI 抽屉 > 回首页 > 退出
  // 返回动作名，原生只在拿到 'exit' 时才真的退出 App。
  PP.androidBack = function () {
    var mask = document.querySelector('.modal-mask');
    if (mask) {
      // 弹窗自己监听 Esc 关闭，这里模拟一下，等价于「取消」
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return 'modal';
    }
    var sheet = document.querySelector('.sheet-mask');
    if (sheet) { sheet.click(); return 'sheet'; }
    if (PP.panel && typeof PP.panel.isOpen === 'function' && PP.panel.isOpen()) {
      PP.panel.close();
      return 'panel';
    }
    if (PP.router.currentId() !== 'plan') {
      PP.router.go('plan', { replace: true });
      return 'home';
    }
    return 'exit';
  };

  function init() {
    S.load();                 // 先载数据，模块渲染时就能读到
    normalizeForAndroid();
    buildRoutes();
    buildSidebar();
    buildMobileNav();
    buildTopbar();

    PP.router.start({
      container: document.getElementById('page'),
      routes: routes,
      defaultId: 'plan',
      onChange: onChange
    });

    buildAiFab();

    // 离开页面前把未落盘的改动写掉（防抖窗口内的数据不会丢）
    window.addEventListener('pagehide', function () { S.flush(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') S.flush();
    });

    // 出错时给用户一句能看懂的话，而不是白屏
    window.addEventListener('error', function (e) {
      console.error(e.error || e.message);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init: init };
})();
