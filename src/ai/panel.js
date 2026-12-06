/* ==========================================================================
   panel.js —— 右下角那个"AI"小助手
   用得最多的两个入口（A 输入即安排、B 数据教练）都收在这里：
   - 输入一句话 → 模型拆成任务 → 提案卡片 → 勾选 → 写进今日/本周
   - 点"本周复盘" → 生成洞察 → 顺带给出可采纳的行动
   ========================================================================== */

window.PP = window.PP || {};

PP.panel = (function () {
  var U = PP.utils;
  var UI = PP.ui;
  var S = PP.store;
  var AI = PP.ai;
  var AG = PP.agent;

  var root = null;      // 整个抽屉
  var bodyEl = null;    // 消息区
  var inputEl = null;   // 输入框
  var busy = false;

  function ensure() {
    if (root) return;

    root = U.el('div', { class: 'ai-drawer', 'aria-hidden': 'true' });

    var head = U.el('div', { class: 'ai-head' }, [
      U.el('div', { class: 'ai-head-title' }, [
        U.el('span', { class: 'ai-dot' }),
        U.el('strong', { text: 'AI 助手' })
      ]),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '关闭', html: U.icon('plus', 14),
        style: 'transform:rotate(45deg)',
        onclick: close
      })
    ]);

    bodyEl = U.el('div', { class: 'ai-body' });

    inputEl = U.el('textarea', {
      class: 'textarea ai-input', rows: '2',
      placeholder: '说一句，比如：下周三前交 AI 大作业，很重要，大概要 6 小时',
      onkeydown: function (e) {
        if ((e.key === 'Enter') && !e.shiftKey) { e.preventDefault(); send(); }
      }
    });

    var composer = U.el('div', { class: 'ai-composer' }, [
      inputEl,
      U.el('button', { class: 'btn btn-primary ai-send', text: '发送', onclick: send })
    ]);

    root.appendChild(head);
    root.appendChild(bodyEl);
    root.appendChild(composer);
    document.body.appendChild(root);

    welcome();
  }

  /* ---------------------------- 消息渲染 ---------------------------- */

  function scrollDown() {
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  function bubble(cls, children) {
    var b = U.el('div', { class: 'ai-msg ' + cls }, children);
    bodyEl.appendChild(b);
    scrollDown();
    return b;
  }

  function welcome() {
    U.clear(bodyEl);
    bubble('ai-msg-ai', [
      U.el('div', { text: '你好，我可以把你说的一句话变成任务，也能帮你复盘这周的数据。' })
    ]);
    var chips = U.el('div', { class: 'ai-chips' }, [
      chip('下周三前交 AI 大作业，很重要，大概 6 小时', '试试：拆一个任务'),
      chip('__coach7', '本周复盘'),
      chip('__coach30', '近 30 天看看')
    ]);
    bubble('ai-msg-ai', [U.el('div', { class: 'hint', text: '或者点一个：' }), chips]);
  }

  function chip(text, label) {
    return U.el('button', {
      class: 'chip-btn ai-chip', text: label,
      onclick: function () {
        if (text === '__coach7') return coach(7);
        if (text === '__coach30') return coach(30);
        inputEl.value = text;
        inputEl.focus();
      }
    });
  }

  function thinking(text) {
    var b = bubble('ai-msg-ai ai-thinking', [U.el('span', { class: 'ai-spin' }), U.el('span', { text: text || '想一下…' })]);
    return b;
  }

  function errorMsg(err) {
    bubble('ai-msg-ai ai-error', [
      U.el('div', { text: err.message || String(err) }),
      err.code === 'no_key' ? U.el('button', {
        class: 'btn btn-sm', text: '去设置里填 Key', style: 'margin-top:8px',
        onclick: function () { close(); PP.router.go('settings'); }
      }) : null
    ].filter(Boolean));
  }

  /* ---------------------------- 发送 ---------------------------- */

  function setBusy(v) {
    busy = v;
    if (root) root.classList.toggle('is-busy', v);
  }

  function send() {
    if (busy) return;
    var text = U.limit(inputEl.value, 300).trim();
    if (!text) { inputEl.focus(); return; }
    inputEl.value = '';
    bubble('ai-msg-user', [U.el('div', { text: text })]);

    var t = thinking('正在拆成任务…');
    setBusy(true);
    AG.plan(text).then(function (res) {
      t.remove();
      setBusy(false);
      if (!res.actions.length) {
        bubble('ai-msg-ai', [U.el('div', { text: res.reply })]);
        return;
      }
      bubble('ai-msg-ai', [
        U.el('div', { text: res.reply }),
        proposalCard(res.actions, '加入计划')
      ]);
    }).catch(function (err) {
      t.remove();
      setBusy(false);
      errorMsg(err);
    });
  }

  /* ---------------------------- 提案卡片 ---------------------------- */

  function proposalCard(actions, okText, onDone) {
    var picked = actions.map(function () { return true; });

    var list = U.el('div', { class: 'proposal-list' });
    actions.forEach(function (a, i) {
      var d = AG.describe(a);
      var box = U.el('input', {
        type: 'checkbox', checked: 'checked', class: 'proposal-check',
        onchange: function () { picked[i] = box.checked; refresh(); }
      });
      list.appendChild(U.el('label', { class: 'proposal-item' }, [
        box,
        U.el('span', { class: 'proposal-ico', html: U.icon(d.icon, 15) }),
        U.el('span', { class: 'proposal-txt' }, [
          U.el('div', { class: 'proposal-title', text: d.title }),
          U.el('div', { class: 'hint', text: d.meta })
        ])
      ]));
    });

    var btn = U.el('button', { class: 'btn btn-primary btn-sm', text: okText });
    var foot = U.el('div', { class: 'proposal-foot' }, [
      U.el('button', { class: 'btn btn-ghost btn-sm', text: '都不要', onclick: function () { card.remove(); } }),
      btn
    ]);

    var card = U.el('div', { class: 'proposal' }, [list, foot]);

    function refresh() {
      var n = picked.filter(Boolean).length;
      btn.textContent = okText + '（' + n + '）';
      btn.disabled = n === 0;
    }

    btn.addEventListener('click', function () {
      var chosen = actions.filter(function (_, i) { return picked[i]; });
      var n = AG.apply(chosen);
      card.remove();
      bubble('ai-msg-ai', [U.el('div', { text: '好，' + n + ' 条已经加进去了。' })]);
      if (onDone) onDone(n);
    });

    refresh();
    return card;
  }

  /* ---------------------------- 教练 ---------------------------- */

  function coach(range) {
    if (busy) return;
    bubble('ai-msg-user', [U.el('div', { text: range === 30 ? '帮我看看近 30 天' : '帮我复盘这周' })]);
    var t = thinking('正在翻你的记录…');
    setBusy(true);

    AG.coach(range).then(function (res) {
      t.remove();
      setBusy(false);

      var wrap = U.el('div', { class: 'coach' });
      if (res.overview) wrap.appendChild(U.el('p', { class: 'coach-overview', text: res.overview }));

      res.insights.forEach(function (it) {
        wrap.appendChild(U.el('div', { class: 'insight' }, [
          U.el('div', { class: 'insight-title' }, [
            U.el('span', { text: it.title }),
            U.el('span', { class: 'insight-conf', text: Math.round(it.confidence * 100) + '%' })
          ]),
          it.evidence ? U.el('div', { class: 'hint', text: '依据：' + it.evidence }) : null,
          it.suggestion ? U.el('div', { class: 'insight-tip', text: '→ ' + it.suggestion }) : null
        ].filter(Boolean)));
      });

      if (res.actions && res.actions.length) {
        wrap.appendChild(U.el('div', { class: 'hint', style: 'margin-top:10px', text: '顺手可以：' }));
        wrap.appendChild(proposalCard(res.actions, '采纳'));
      }
      bubble('ai-msg-ai', [wrap]);
    }).catch(function (err) {
      t.remove();
      setBusy(false);
      errorMsg(err);
    });
  }

  /* ---------------------------- 开关 ---------------------------- */

  function open() {
    ensure();
    document.body.classList.add('ai-open');
    root.classList.add('show');
    root.setAttribute('aria-hidden', 'false');
    setTimeout(function () { inputEl.focus(); }, 220);
  }

  function close() {
    if (!root) return;
    document.body.classList.remove('ai-open');
    root.classList.remove('show');
    root.setAttribute('aria-hidden', 'true');
  }

  function toggle() {
    if (!root || !root.classList.contains('show')) open();
    else close();
  }

  function isOpen() {
    return !!(root && root.classList.contains('show'));
  }

  return { open: open, close: close, toggle: toggle, isOpen: isOpen };
})();
