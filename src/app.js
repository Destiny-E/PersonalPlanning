/* ==========================================================================
   app.js —— 启动入口：搭骨架、注册路由、接管导航
   这是整个应用唯一"知道所有模块"的地方，模块之间互不引用。
   ========================================================================== */

window.PP = window.PP || {};

PP.app = (function () {
  var U = PP.utils;
  var S = PP.store;

  // 九个模块 + 设置。ready:false 的先用占位页顶着。
  var NAV = [
    { id: 'plan',    name: '每日计划', icon: 'plan',    sub: '今天、本周与长期目标', ready: true },
    { id: 'ledger',  name: '我的记账', icon: 'ledger',  sub: '记录每一笔，看清钱去哪了', ready: true },
    { id: 'sport',   name: '运动打卡', icon: 'sport',   sub: '六种运动 · 连续天数', ready: false },
    { id: 'mood',    name: '心情日记', icon: 'mood',    sub: '心情、睡眠与精力', ready: false },
    { id: 'books',   name: '读书收获', icon: 'books',   sub: '年度目标与读书笔记', ready: false },
    { id: 'travel',  name: '旅行计划', icon: 'travel',  sub: '目的地、清单与行程', ready: false },
    { id: 'memo',    name: '备忘录',   icon: 'memo',    sub: '学习与生活两栏', ready: false },
    { id: 'idea',    name: '灵感积累', icon: 'idea',    sub: '闪念、素材与看板', ready: false },
    { id: 'habit',   name: '习惯打卡', icon: 'habit',   sub: '每日习惯与热力图', ready: false }
  ];

  // 占位页文案（W2 实现对应模块后删掉即可）
  var SOON = {
    sport: ['6 种运动：跑步、帕梅拉、体态、篮球、羽毛球、散步', '连续打卡天数与本周 7 格热力图', 'W3 起并入 AI 数据教练的统计口径'],
    mood: ['6 种心情 + 睡眠时长 + 精力值（1–10）+ 日记正文', '月历双色标记、本周心情折线图', '睡眠 × 精力 × 心情的交叉分析，是 AI 教练最有说服力的洞察'],
    books: ['年度读书目标与完成度进度条', '想读 / 在读 / 读完三态，读完可打分写短评', 'W3：AI 按你的在读与已读记录推荐 3 本候选'],
    travel: ['目的地、起止日期、人数、预算、偏好', '打包清单与按天行程，都可勾选', 'W3：AI 生成行程卡片，逐条勾选后写入'],
    memo: ['学习 / 生活两个分页', '标签筛选与自动时间戳', '本模块不接 AI，保持安静'],
    idea: ['闪念笔记 / 创作素材 / 灵感看板三个分页', '月历显示每天条数，底部近 7 天趋势', '后期可选"把灵感变成任务"'],
    habit: ['名称 + emoji + 频率（每日 / 每周）', '每个习惯独立连续天数', '月度热力图，按当日完成率分四档']
  };

  var routes = {};

  /* ---------------------------- 路由注册 ---------------------------- */

  function buildRoutes() {
    routes.plan = { title: '每日计划', sub: '今天、本周与长期目标', mount: PP.modules.plan.mount, unmount: PP.modules.plan.unmount };
    routes.ledger = { title: '我的记账', sub: '记录每一笔，看清钱去哪了', mount: PP.modules.ledger.mount, unmount: PP.modules.ledger.unmount };
    routes.settings = { title: '设置', sub: '数据备份与说明', mount: PP.modules.settings.mount, unmount: PP.modules.settings.unmount };

    NAV.forEach(function (item) {
      if (item.ready) return;
      var mod = PP.modules.soon.make(item.name, item.sub, SOON[item.id] || []);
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
    if (!item.ready) btn.appendChild(U.el('span', { class: 'soon', text: 'W2' }));
    return btn;
  }

  // 移动端只放最常用的五个
  function buildMobileNav() {
    var nav = document.getElementById('mobile-nav');
    U.clear(nav);
    ['plan', 'ledger', 'sport', 'mood'].forEach(function (id) {
      var item = NAV.filter(function (n) { return n.id === id; })[0];
      nav.appendChild(navButton(item, true));
    });
    // 第五格：设置
    var setBtn = U.el('button', {
      class: 'nav-item', dataset: { nav: 'settings' },
      onclick: function () { PP.router.go('settings'); }
    });
    setBtn.innerHTML = U.icon('settings', 20);
    setBtn.appendChild(U.el('span', { text: '设置' }));
    nav.appendChild(setBtn);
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
          S.download();
          PP.ui.toast('已导出备份', 'accent');
        }
      }, [
        U.el('span', { html: U.icon('memo', 14) }),
        U.el('span', { text: '备份' })
      ])
    ]));
  }

  /* ---------------------------- 切换页面时的联动 ---------------------------- */

  function onChange(id, route) {
    // 高亮当前导航
    Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (el) {
      var on = el.getAttribute('data-nav') === id;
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

  /* ---------------------------- 启动 ---------------------------- */

  function init() {
    S.load();                 // 先载数据，模块渲染时就能读到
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
