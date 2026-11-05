/* ==========================================================================
   mood.js —— 模块四：心情日记
   一天一条（同一天再保存就是覆盖），记心情、睡眠、精力、正文。
   上面是本周心情折线，下面是当月日历：外圈颜色=心情，中间的点=精力。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.mood = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  // [键, emoji, 名称, 分值(1-6, 越高越好), 颜色]
  var MOODS = [
    ['happy', '😄', '开心', 6, '#4CAF7D'],
    ['satisfied', '😌', '满足', 5, '#6FD3A2'],
    ['calm', '🙂', '平静', 4, '#5B9BD5'],
    ['tired', '😫', '疲惫', 3, '#8FA6C9'],
    ['irritable', '😤', '烦躁', 2, '#E0A458'],
    ['down', '😔', '低落', 1, '#D96C6C']
  ];

  function moodOf(key) {
    return MOODS.filter(function (m) { return m[0] === key; })[0] || MOODS[2];
  }

  var root = null;
  var unsub = null;
  var month = U.monthKey(U.todayISO()); // 日历当前显示的月份

  // 表单里的临时选择（重绘时保留用户已填的内容）
  var draft = { date: U.todayISO(), mood: 'calm', sleep: '7', energy: '6', text: '' };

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
    // 每次重绘前，把当前输入框的值记到 draft 里，避免丢字
    captureDraft();

    U.clear(root);
    var s = S.get();

    root.appendChild(weekCard(s));
    root.appendChild(calendarCard(s));
    root.appendChild(editorCard(s));
    root.appendChild(recentCard(s));
  }

  /* ---------------------------- 本周折线 ---------------------------- */

  function weekCard(s) {
    var card = U.el('div', { class: 'card' });
    var today = U.todayISO();
    var monday = U.startOfWeek(today);
    var items = [];
    for (var i = 0; i < 7; i++) {
      var day = U.addDays(monday, i);
      var rec = s.moods.filter(function (m) { return m.date === day; })[0];
      items.push({
        label: U.weekdayCN(day).replace('周', ''),
        value: rec ? moodOf(rec.mood)[3] : null
      });
    }

    var hasData = items.some(function (x) { return x.value !== null; });
    var avg = 0;
    var n = 0;
    items.forEach(function (x) { if (x.value !== null) { avg += x.value; n++; } });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '本周心情' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: n ? '平均 ' + (avg / n).toFixed(1) + ' / 6' : '本周还没记录' })
    ]));

    if (!hasData) {
      card.appendChild(UI.empty('这一周还是空的', '在下面写一篇，折线就会出来'));
    } else {
      card.appendChild(PP.charts.line(items, { min: 1, max: 6, height: 180 }));
      // 图例：从好到坏一行
      card.appendChild(U.el('div', { class: 'legend', style: 'margin-top:10px' }, MOODS.map(function (m) {
        return U.el('span', {}, [
          U.el('i', { style: 'background:' + m[4] }),
          document.createTextNode(m[1] + ' ' + m[2])
        ]);
      })));
    }
    return card;
  }

  /* ---------------------------- 月历 ---------------------------- */

  function calendarCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '心情日历' }),
      U.el('div', { class: 'spacer' }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '上个月', text: '‹',
        onclick: function () { month = shiftMonth(month, -1); render(); }
      }),
      U.el('span', { class: 'hint', style: 'width:96px;text-align:center', text: U.fmtMonth(month) }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '下个月', text: '›',
        onclick: function () { month = shiftMonth(month, 1); render(); }
      })
    ]));

    var grid = U.el('div', { class: 'cal' });
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      grid.appendChild(U.el('div', { class: 'cal-head', text: w }));
    });

    var first = month + '-01';
    var lead = (U.parseDate(first).getDay() + 6) % 7; // 周一=0
    for (var b = 0; b < lead; b++) grid.appendChild(U.el('div', { class: 'cal-blank' }));

    var total = U.daysInMonth(month);
    var today = U.todayISO();
    for (var d = 1; d <= total; d++) {
      var iso = month + '-' + String(d).padStart(2, '0');
      var rec = s.moods.filter(function (m) { return m.date === iso; })[0];
      var cell = U.el('div', {
        class: 'cal-cell' + (iso === today ? ' today' : '') + (rec ? ' has' : ''),
        title: rec ? (moodOf(rec.mood)[2] + ' · 精力 ' + rec.energy) : '没有记录',
        onclick: (function (day) {
          return function () {
            draft.date = day;
            render();
            var box = root.querySelector('textarea');
            if (box) box.focus();
          };
        })(iso)
      }, [
        U.el('span', { class: 'cal-num', text: String(d) })
      ]);

      if (rec) {
        // 外圈用心情颜色，中间的实心点大小/亮度表示精力
        var info = moodOf(rec.mood);
        cell.style.background = hexA(info[4], 0.14);
        cell.style.borderColor = hexA(info[4], 0.55);
        cell.appendChild(U.el('i', {
          class: 'cal-dot',
          style: 'background:' + info[4] + ';opacity:' + (0.35 + (Number(rec.energy) || 5) / 15).toFixed(2)
        }));
      }
      grid.appendChild(cell);
    }

    card.appendChild(grid);
    return card;
  }

  function shiftMonth(key, delta) {
    var p = key.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  // #4CAF7D + 0.2 → rgba(76,175,125,.2)
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* ---------------------------- 写一篇 ---------------------------- */

  function editorCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var existing = s.moods.filter(function (m) { return m.date === draft.date; })[0];

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: existing ? '编辑 ' + U.fmtDate(draft.date) : '写今天' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '同一天再写会覆盖' })
    ]));

    var dateInput = U.el('input', {
      class: 'input', type: 'date', value: draft.date, style: 'width:150px',
      onchange: function () { draft.date = dateInput.value; render(); }
    });

    // 心情：六个可点的 emoji
    var moodRow = U.el('div', { class: 'mood-picker' });
    MOODS.forEach(function (m) {
      moodRow.appendChild(U.el('button', {
        class: 'mood-btn' + (draft.mood === m[0] ? ' on' : ''),
        style: draft.mood === m[0] ? 'color:' + m[4] : '',
        title: m[2],
        onclick: function () { draft.mood = m[0]; render(); }
      }, [
        U.el('span', { class: 'mood-emoji', text: m[1] }),
        U.el('span', { class: 'mood-name', text: m[2] })
      ]));
    });

    var sleepInput = U.el('input', {
      class: 'input', type: 'number', min: '0', max: '14', step: '0.5',
      value: draft.sleep, style: 'width:90px',
      oninput: function () { draft.sleep = sleepInput.value; }
    });

    var energyInput = U.el('input', {
      class: 'range', type: 'range', min: '1', max: '10', step: '1',
      value: draft.energy, style: 'flex:1',
      oninput: function () { draft.energy = energyInput.value; energyLabel.textContent = energyInput.value + ' / 10'; }
    });
    var energyLabel = U.el('span', { class: 'pct', text: draft.energy + ' / 10' });

    var textArea = U.el('textarea', {
      class: 'input textarea', rows: '3', maxlength: '500',
      placeholder: '今天发生了什么？想到什么写什么（最多 500 字）',
      oninput: function () { draft.text = textArea.value; }
    });
    textArea.value = draft.text;

    function save() {
      var rec = {
        id: existing ? existing.id : U.uid('m'),
        date: draft.date,
        mood: draft.mood,
        sleep: Number(draft.sleep) || 0,
        energy: Number(draft.energy) || 5,
        text: U.limit(draft.text, 500),
        createdAt: existing ? existing.createdAt : U.nowISO(),
        isDemo: false
      };
      S.update(function (st) {
        var idx = -1;
        st.moods.forEach(function (m, i) { if (m.date === rec.date) idx = i; });
        if (idx >= 0) st.moods[idx] = rec;
        else st.moods.unshift(rec);
      });
      draft.text = '';
      UI.toast(existing ? '已更新这篇日记' : '已保存今天的日记', 'accent');
      render();
    }

    card.appendChild(U.el('div', { class: 'field' }, [
      U.el('label', { text: '日期' }), dateInput
    ]));
    card.appendChild(U.el('div', { class: 'field' }, [
      U.el('label', { text: '今天的心情' }), moodRow
    ]));
    card.appendChild(U.el('div', { class: 'form-row form-row-free', style: 'margin-bottom:14px' }, [
      U.el('div', { class: 'field grow' }, [U.el('label', { text: '睡了多久（小时）' }), sleepInput]),
      U.el('div', { class: 'field grow' }, [
        U.el('label', { text: '精力值' }),
        U.el('div', { style: 'display:flex;align-items:center;gap:10px' }, [energyInput, energyLabel])
      ])
    ]));
    card.appendChild(U.el('div', { class: 'field' }, [
      U.el('label', { text: '日记' }), textArea
    ]));
    card.appendChild(U.el('div', { style: 'display:flex;gap:10px;justify-content:flex-end;margin-top:12px' }, [
      existing ? U.el('button', {
        class: 'btn', text: '删除这篇',
        onclick: function () {
          UI.confirm({ title: '删除日记', text: '删除 ' + U.fmtDate(draft.date) + ' 的记录？', danger: true, okText: '删除' })
            .then(function (ok) {
              if (!ok) return;
              S.update(function (st) { st.moods = st.moods.filter(function (m) { return m.id !== existing.id; }); });
              draft.text = '';
              render();
            });
        }
      }) : null,
      U.el('button', { class: 'btn btn-primary', text: '保存', onclick: save })
    ]));

    return card;
  }

  // 把输入框里的内容存进 draft，避免 store 通知触发的重绘把用户正在打的字清掉
  function captureDraft() {
    if (!root) return;
    var ta = root.querySelector('textarea');
    if (ta) draft.text = ta.value;
  }

  /* ---------------------------- 最近记录 ---------------------------- */

  function recentCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '最近的日记' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '共 ' + s.moods.length + ' 篇' })
    ]));

    var list = s.moods.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8);
    if (!list.length) {
      card.appendChild(UI.empty('还没有日记', '写一篇试试，哪怕只有一句话'));
      return card;
    }

    list.forEach(function (m) {
      var info = moodOf(m.mood);
      card.appendChild(U.el('div', { class: 'mood-row' }, [
        U.el('div', { class: 'mood-emoji', text: info[1] }),
        U.el('div', { class: 'row-main' }, [
          U.el('div', { class: 'row-title', text: U.fmtDate(m.date) + ' · ' + info[2] }),
          U.el('div', { class: 'row-sub', text: '睡眠 ' + m.sleep + ' 小时 · 精力 ' + m.energy + '/10' }),
          m.text ? U.el('div', { class: 'mood-text', text: m.text }) : null
        ]),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '编辑这篇', text: '✎',
          onclick: function () {
            draft.date = m.date; draft.mood = m.mood; draft.sleep = String(m.sleep);
            draft.energy = String(m.energy); draft.text = m.text || '';
            render();
            root.querySelector('.card:last-child').scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        })
      ]));
    });
    return card;
  }

  return { mount: mount, unmount: unmount, MOODS: MOODS };
})();
