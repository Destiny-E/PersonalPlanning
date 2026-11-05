/* ==========================================================================
   ui.js —— 提示条、确认弹窗
   说明：所有弹窗都返回 Promise，业务代码可以 await，读起来更像"先问再做"。
   ========================================================================== */

window.PP = window.PP || {};

PP.ui = (function () {
  var U = PP.utils;

  /* ---------------------------- 提示条 ---------------------------- */

  function ensureToastWrap() {
    var wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = U.el('div', { class: 'toast-wrap' });
      document.body.appendChild(wrap);
    }
    return wrap;
  }

  // type: '' | 'accent' | 'gold'
  function toast(message, type) {
    var wrap = ensureToastWrap();
    var node = U.el('div', { class: 'toast ' + (type || ''), text: message });
    wrap.appendChild(node);
    setTimeout(function () {
      node.style.opacity = '0';
      node.style.transition = 'opacity .2s';
      setTimeout(function () { node.remove(); }, 220);
    }, 1800);
  }

  /* ---------------------------- 弹窗基础 ---------------------------- */

  /**
   * 打开一个弹窗。
   * options: { title, body: Node, actions: [{label, primary, danger, value}], onClose }
   * 返回 Promise，resolve 的是被点击按钮的 value（点遮罩/Esc 则 resolve(null)）
   */
  function openModal(options) {
    return new Promise(function (resolve) {
      var closed = false;

      function close(value) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey);
        mask.remove();
        resolve(value === undefined ? null : value);
      }

      function onKey(e) {
        if (e.key === 'Escape') close(null);
      }

      var actions = (options.actions || []).map(function (a) {
        return U.el('button', {
          class: 'btn ' + (a.primary ? 'btn-primary' : '') + ' ' + (a.danger ? 'btn-danger' : ''),
          text: a.label,
          onclick: function () {
            // 有校验函数的按钮，校验不通过就不关闭
            if (typeof a.onClick === 'function' && a.onClick() === false) return;
            close(a.value === undefined ? a.label : a.value);
          }
        });
      });

      var box = U.el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [
        U.el('h3', { text: options.title || '' }),
        options.text ? U.el('p', { class: 'modal-text', text: options.text }) : null,
        options.body || null,
        U.el('div', { class: 'modal-actions' }, actions)
      ]);

      var mask = U.el('div', {
        class: 'modal-mask',
        onclick: function (e) { if (e.target === mask) close(null); }
      }, [box]);

      document.body.appendChild(mask);
      document.addEventListener('keydown', onKey);

      // 焦点放到第一个输入框，没有就放到主按钮
      var firstInput = box.querySelector('input, select, textarea');
      var firstBtn = box.querySelector('.btn-primary, .btn');
      (firstInput || firstBtn || box).focus();
      if (firstInput && firstInput.select) firstInput.select();
    });
  }

  // 二次确认：确认删除、清空数据之类的危险操作
  function confirm(options) {
    return openModal({
      title: options.title,
      text: options.text,
      actions: [
        { label: options.cancelText || '取消', value: false },
        { label: options.okText || '确定', value: true, primary: !options.danger, danger: !!options.danger }
      ]
    }).then(function (v) { return v === true; });
  }

  // 单行输入弹窗：新建里程碑之类的轻量录入
  function prompt(options) {
    var input = U.el('input', {
      class: 'input',
      value: options.value || '',
      placeholder: options.placeholder || '',
      maxlength: String(options.maxlength || 200)
    });
    return openModal({
      title: options.title,
      text: options.text,
      body: U.el('div', { class: 'field' }, [input]),
      actions: [
        { label: '取消', value: null },
        {
          label: options.okText || '确定',
          value: '__ok__',
          primary: true,
          onClick: function () {
            if (!input.value.trim()) { input.focus(); return false; }
            return true;
          }
        }
      ]
    }).then(function (v) {
      return v === '__ok__' ? input.value.trim() : null;
    });
  }

  /* ---------------------------- 常用小积木 ---------------------------- */

  // 统计块：上面小字标题，下面数字
  function stat(label, value, color) {
    return U.el('div', { class: 'stat' }, [
      U.el('div', { class: 'k', text: label }),
      U.el('div', { class: 'v ' + (color || ''), text: value })
    ]);
  }

  // 空状态占位
  function empty(title, hint) {
    return U.el('div', { class: 'empty' }, [
      U.el('strong', { text: title }),
      U.el('span', { text: hint })
    ]);
  }

  return {
    toast: toast,
    openModal: openModal,
    confirm: confirm,
    prompt: prompt,
    stat: stat,
    empty: empty
  };
})();
