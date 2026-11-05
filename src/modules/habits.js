/* ==========================================================================
   habits.js —— 模块九：习惯打卡
   每个习惯有一张"今日卡片"（点了就打勾）和一张月度热力图。
   连续天数从今天往回数，今天还没打卡就从昨天开始数——避免"早上打开显示 0 天"。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.habits = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var EMOJIS = ['💧', '📖', '🏃', '🧘', '🌙', '✍️', '🥗', '🎧'];

  var root = null;
  var unsub = null;
  var habitIdx = 0;                            // 月视图当前看第几个习惯
  var habitMonth = U.monthKey(U.todayISO());   // 月视图显示哪个月

  function mount(container) {
    root = U.el('div', { class: 'page-inner' });
    container.appendChild(root);
    render();
    unsub = S.subscribe(render);
  }

  function unmount() {
    if (unsub) unsub();
    unsub = null;
    root = null;
  }

  function render() {
    if (!root) return;
    U.clear(root);
    var s = S.get();
    var today = U.todayISO();

    root.appendChild(addCard());

    if (!s.habits.length) {
      root.appendChild(U.el('div', { class: 'card', style: 'margin-top:16px' }, [
        UI.empty('还没有习惯', '从一件小到不可能失败的事开始，比如「每天喝 8 杯水」')
      ]));
      return;
    }

    // 今日进度
    var doneToday = s.habits.filter(function (h) { return h.records && h.records[today]; }).length;
    var statCard = U.el('div', { class: 'stats', style: 'margin-top:16px' }, [
      UI.stat('今日完成', doneToday + ' / ' + s.habits.length),
      UI.stat('完成率', Math.round(doneToday / s.habits.length * 100) + '%', 'var(--accent)'),
      UI.stat('习惯数', String(s.habits.length))
    ]);
    root.appendChild(statCard);

    // 今日打卡
    var todayCard = U.el('div', { class: 'card', style: 'margin-top:16px' });
    todayCard.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '今天' }),
      U.el('span', { class: 'hint', text: U.fmtDate(today) })
    ]));
    s.habits.forEach(function (h) {
      todayCard.appendChild(habitRow(h, today));
    });
    root.appendChild(todayCard);

    // 一张月视图，左右可以换习惯、换月份
    root.appendChild(heatmapCard(s));
  }

  function addCard() {
    var card = U.el('div', { class: 'card' });

    // emoji 不写死：输入框可以直接敲任意表情，旁边给几个常用的做快捷入口
    var emojiInput = U.el('input', {
      class: 'input emoji-input', value: '💧', maxlength: '4',
      'aria-label': '习惯图标（可以输入任意表情）',
      oninput: function () {
        var chars = Array.from(emojiInput.value);
        if (chars.length > 1) emojiInput.value = chars[chars.length - 1]; // 只留最后一个字符
      }
    });

    var name = U.el('input', {
      class: 'input grow', placeholder: '习惯名称，例如：每天喝 8 杯水', maxlength: '30',
      onkeydown: function (e) { if (e.key === 'Enter') submit(); }
    });

    function submit() {
      var n = U.limit(name.value, 30);
      if (!n) { name.focus(); return; }
      S.update(function (st) {
        st.habits.push({
          id: U.uid('h'), name: n, emoji: emojiInput.value.trim() || '✅', freq: 'daily',
          records: {}, createdAt: U.nowISO(), isDemo: false
        });
      });
      name.value = '';
      emojiInput.value = '💧';
      UI.toast('习惯已添加', 'accent');
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-free' }, [
      emojiInput, name,
      U.el('button', { class: 'btn btn-primary', text: '添加', onclick: submit })
    ]));

    // 快捷表情：点一下就填进输入框，也可以自己敲
    var quick = U.el('div', { class: 'emoji-quick' }, [
      U.el('span', { class: 'hint', text: '常用：' })
    ]);
    EMOJIS.forEach(function (e) {
      quick.appendChild(U.el('button', {
        class: 'chip-btn', type: 'button', text: e, title: '用 ' + e,
        onclick: function () { emojiInput.value = e; name.focus(); }
      }));
    });
    quick.appendChild(U.el('span', {
      class: 'hint', style: 'margin-left:auto',
      text: '想用别的？点输入框，用系统表情键盘选'
    }));
    card.appendChild(quick);

    return card;
  }

  function habitRow(h, today) {
    var done = !!(h.records && h.records[today]);
    var st = streak(h, today);

    return U.el('div', { class: 'check-row' + (done ? ' is-done' : '') }, [
      U.el('span', { text: h.emoji, class: 'habit-emoji' }),
      U.el('div', { style: 'flex:1' }, [
        U.el('div', { text: h.name }),
        U.el('div', { class: 'hint', text: st ? '连续 ' + st + ' 天' : '今天开始' })
      ]),
      U.el('button', {
        class: 'btn ' + (done ? 'btn-sm btn-done' : 'btn-sm btn-primary'),
        text: done ? '✓ 已打卡' : '打卡',
        onclick: function () {
          S.update(function (st2) {
            var x = st2.habits.filter(function (y) { return y.id === h.id; })[0];
            if (!x) return;
            x.records = x.records || {};
            if (x.records[today]) delete x.records[today];
            else x.records[today] = true;
          });
        }
      }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '删除这个习惯', html: U.icon('trash', 14),
        onclick: function () {
          UI.confirm({ title: '删除习惯', text: '「' + h.name + '」的记录会一起删除。', danger: true, okText: '删除' })
            .then(function (ok) {
              if (!ok) return;
              S.update(function (st2) {
                st2.habits = st2.habits.filter(function (x) { return x.id !== h.id; });
              });
            });
        }
      })
    ]);
  }

  /* ---------------------------- 月视图 ---------------------------- */

  // 一张月历：左边 ‹ 习惯 › 换习惯，右边 ‹ 年月 › 换月份
  function heatmapCard(s) {
    if (!s.habits.length) return U.el('div');
    if (habitIdx >= s.habits.length) habitIdx = 0;
    if (habitIdx < 0) habitIdx = s.habits.length - 1;

    var h = s.habits[habitIdx];
    var today = U.todayISO();
    var mKey = habitMonth;
    var n = U.daysInMonth(mKey);
    var rec = h.records || {};

    // 只统计"已经过去的日子"，未来还没到，不该算进完成率
    var doneCount = 0;
    var passed = 0;
    for (var i = 1; i <= n; i++) {
      var iso0 = mKey + '-' + String(i).padStart(2, '0');
      if (iso0 > today) continue;
      passed++;
      if (rec[iso0]) doneCount++;
    }

    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });

    var head = U.el('div', { class: 'card-head' });
    head.appendChild(U.el('div', { class: 'habit-nav' }, [
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '上一个习惯', text: '‹',
        onclick: function () { habitIdx = (habitIdx - 1 + s.habits.length) % s.habits.length; render(); }
      }),
      U.el('h2', { text: h.emoji + ' ' + h.name }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '下一个习惯', text: '›',
        onclick: function () { habitIdx = (habitIdx + 1) % s.habits.length; render(); }
      })
    ]));
    head.appendChild(U.el('div', { class: 'spacer' }));
    head.appendChild(U.el('span', {
      class: 'hint',
      text: '本月 ' + doneCount + ' / ' + passed + ' 天 · 连续 ' + streak(h, today) + ' 天'
    }));
    head.appendChild(U.el('div', { class: 'month-nav' }, [
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '上个月', text: '‹',
        onclick: function () { habitMonth = U.shiftMonth(habitMonth, -1); render(); }
      }),
      U.el('span', { class: 'hint', style: 'min-width:84px;text-align:center', text: U.fmtMonth(mKey) }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '下个月', text: '›',
        onclick: function () { habitMonth = U.shiftMonth(habitMonth, 1); render(); }
      })
    ]));
    card.appendChild(head);

    var cal = U.el('div', { class: 'cal' });
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      cal.appendChild(U.el('div', { class: 'cal-head', text: w }));
    });

    var lead = (U.parseDate(mKey + '-01').getDay() + 6) % 7;
    for (var b = 0; b < lead; b++) cal.appendChild(U.el('div', { class: 'cal-blank' }));

    for (var d = 1; d <= n; d++) {
      (function (d) {
        var iso = mKey + '-' + String(d).padStart(2, '0');
        var on = !!rec[iso];
        var future = iso > today;
        cal.appendChild(U.el('div', {
          class: 'cal-cell' + (on ? ' on' : '') + (iso === today ? ' today' : '') + (future ? ' future' : ''),
          title: iso + (on ? ' 已打卡' : ' 未打卡') + (future ? '' : ' · 点一下切换'),
          style: future ? '' : 'cursor:pointer',
          onclick: function () {
            if (future) return;
            S.update(function (st2) {
              var x = st2.habits.filter(function (y) { return y.id === h.id; })[0];
              if (!x) return;
              x.records = x.records || {};
              if (x.records[iso]) delete x.records[iso];
              else x.records[iso] = true;
            });
          }
        }, [
          U.el('span', { class: 'cal-num', text: String(d) })
        ]));
      })(d);
    }

    card.appendChild(cal);
    card.appendChild(U.el('div', {
      class: 'hint', style: 'margin-top:8px',
      text: '点某一天可以直接补打卡 / 取消，右上角可切换月份'
    }));
    return card;
  }

  // 连续天数：今天没打就从昨天算，昨天也没有就 0
  function streak(h, today) {
    var rec = h.records || {};
    var cur = rec[today] ? today : U.addDays(today, -1);
    var count = 0;
    while (rec[cur] && count < 999) {
      count++;
      cur = U.addDays(cur, -1);
    }
    return count;
  }

  return { mount: mount, unmount: unmount };
})();
