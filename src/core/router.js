/* ==========================================================================
   router.js —— 分页切换
   说明：用 URL hash（#/plan）记住当前页，刷新后还在原页面；
        切页时先调旧模块的 unmount()，再调新模块的 mount()，避免事件监听堆积。
   ========================================================================== */

window.PP = window.PP || {};

PP.router = (function () {
  var routes = {};        // { id: { title, sub, mount, unmount } }
  var current = null;     // 当前模块 id
  var container = null;
  var onChange = null;

  function register(id, route) {
    routes[id] = route;
  }

  function currentId() {
    return current;
  }

  function parseHash() {
    var m = String(location.hash || '').match(/^#\/([\w-]+)/);
    return m ? m[1] : null;
  }

  function mountRoute(id) {
    var route = routes[id];
    if (!route) return;

    // 卸载上一个模块
    if (current && routes[current] && typeof routes[current].unmount === 'function') {
      try { routes[current].unmount(); } catch (e) { console.error('[router] unmount 失败', e); }
    }

    current = id;
    PP.utils.clear(container);
    route.mount(container);
    if (onChange) onChange(id, route);
  }

  function go(id, opts) {
    if (!routes[id]) return;
    var hash = '#/' + id;
    if (opts && opts.replace) {
      history.replaceState(null, '', hash);
      mountRoute(id);
    } else if (location.hash !== hash) {
      location.hash = hash;   // 触发 hashchange → mountRoute
    } else {
      mountRoute(id);
    }
  }

  function start(opts) {
    container = opts.container;
    onChange = opts.onChange;
    Object.keys(opts.routes).forEach(function (id) {
      register(id, opts.routes[id]);
    });

    window.addEventListener('hashchange', function () {
      var id = parseHash();
      if (id && routes[id] && id !== current) mountRoute(id);
    });

    var initial = parseHash();
    if (!initial || !routes[initial]) initial = opts.defaultId;

    // 首次进入不产生历史记录，避免"后退"回到空白页
    history.replaceState(null, '', '#/' + initial);
    mountRoute(initial);
  }

  return {
    start: start,
    go: go,
    register: register,
    currentId: currentId
  };
})();
