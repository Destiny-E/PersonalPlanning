/* ==========================================================================
   soon.js —— W2 才会实现的模块占位页
   保持导航完整（九个模块都在），点进去能看到"将做什么"，不会白屏。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.soon = (function () {
  var U = PP.utils;

  /**
   * 造一个占位模块。
   * title: 模块名；desc: 一句话定位；bullets: 计划清单
   */
  function make(title, desc, bullets) {
    var root = null;

    function mount(container) {
      root = U.el('div', { class: 'page-inner' });
      var card = U.el('div', { class: 'card' });
      card.appendChild(U.el('div', { class: 'card-head' }, [
        U.el('h2', { text: title }),
        U.el('span', { class: 'hint', text: '计划在 W2 完成' })
      ]));
      card.appendChild(U.el('p', { text: desc, style: 'color:var(--muted);font-size:13px;margin-bottom:14px' }));

      var list = U.el('div', { style: 'display:flex;flex-direction:column;gap:8px' });
      bullets.forEach(function (b) {
        list.appendChild(U.el('div', {
          style: 'display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--text)'
        }, [
          U.el('span', { style: 'color:var(--accent);line-height:1.4', text: '·' }),
          U.el('span', { text: b })
        ]));
      });
      card.appendChild(list);

      card.appendChild(U.el('div', {
        style: 'margin-top:16px;padding-top:12px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)',
        text: '当前版本已经能保存你的数据：这里的入口和数据结构已经就位，补上界面即可。'
      }));

      root.appendChild(card);
      container.appendChild(root);
    }

    function unmount() { root = null; }

    return { mount: mount, unmount: unmount };
  }

  return { make: make };
})();
