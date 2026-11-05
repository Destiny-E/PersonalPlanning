/* ==========================================================================
   travel.js —— 模块六：旅行计划
   一个"计划"= 目的地/日期/人数/预算 + 打包清单 + 按天排的行程。
   W3 会在这里接 AI 生成行程（提案卡片 → 勾选 → 写入），现在先把结构做好。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.travel = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var PREF_TAGS = ['人文', '自然', '美食', '亲子', '购物', '拍照', '休闲'];

  var root = null;
  var unsub = null;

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

    root.appendChild(addTripCard());

    if (!s.travel.length) {
      root.appendChild(U.el('div', { class: 'card', style: 'margin-top:16px' }, [
        UI.empty('还没有旅行计划', '上面写个目的地，比如「杭州」，再选个日期')
      ]));
      return;
    }

    s.travel.forEach(function (trip) {
      root.appendChild(tripCard(trip));
    });
  }

  /* ---------------------------- 新建计划 ---------------------------- */

  function addTripCard() {
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '建一个计划' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '打包清单和行程建好后可以逐条添加' })
    ]));

    var dest = U.el('input', { class: 'input grow', placeholder: '目的地，例如：杭州', maxlength: '40' });
    var start = U.el('input', { class: 'input', type: 'date', value: U.addDays(U.todayISO(), 7), style: 'width:150px' });
    var end = U.el('input', { class: 'input', type: 'date', value: U.addDays(U.todayISO(), 9), style: 'width:150px' });
    var people = U.el('input', { class: 'input', type: 'number', min: '1', max: '20', value: '2', style: 'width:80px' });
    var budget = U.el('input', { class: 'input', type: 'number', min: '0', step: '100', value: '1500', style: 'width:110px' });

    // 偏好：小标签，点一下选中/取消
    var prefs = [];
    var prefBox = U.el('div', { class: 'chip-pick' });
    PREF_TAGS.forEach(function (tag) {
      var btn = U.el('button', {
        class: 'chip chip-btn', text: tag,
        onclick: function () {
          var i = prefs.indexOf(tag);
          if (i >= 0) prefs.splice(i, 1); else prefs.push(tag);
          btn.classList.toggle('on');
        }
      });
      prefBox.appendChild(btn);
    });

    function submit() {
      var d = U.limit(dest.value, 40);
      if (!d) { dest.focus(); return; }
      var s1 = start.value || U.todayISO();
      var s2 = end.value && end.value >= s1 ? end.value : s1;
      S.update(function (st) {
        st.travel.unshift({
          id: U.uid('v'), destination: d, startDate: s1, endDate: s2,
          people: Number(people.value) || 1,
          budget: Number(budget.value) || 0,
          prefs: prefs.slice(),
          packing: [
            { id: U.uid('p'), text: '身份证 / 学生证', done: false },
            { id: U.uid('p'), text: '充电宝 + 数据线', done: false },
            { id: U.uid('p'), text: '换洗衣物', done: false }
          ],
          itinerary: [],
          aiNote: '', isDemo: false
        });
      });
      dest.value = '';
      prefs.length = 0;
      UI.toast('计划已建好', 'accent');
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-free' }, [
      U.el('div', { class: 'field grow' }, [U.el('label', { text: '去哪里' }), dest]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '出发' }), start]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '返回' }), end]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '人数' }), people]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '预算（元）' }), budget]),
      U.el('button', { class: 'btn btn-primary', text: '创建', onclick: submit })
    ]));
    card.appendChild(U.el('div', { class: 'field', style: 'margin-top:12px' }, [
      U.el('label', { text: '偏好（可多选）' }), prefBox
    ]));
    return card;
  }

  /* ---------------------------- 单个计划 ---------------------------- */

  function tripCard(trip) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var days = Math.max(1, Math.round((U.parseDate(trip.endDate) - U.parseDate(trip.startDate)) / 86400000) + 1);

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '📍 ' + trip.destination }),
      U.el('span', { class: 'hint', text: U.fmtShort(trip.startDate) + ' — ' + U.fmtShort(trip.endDate) + ' · ' + days + ' 天' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'chip', text: trip.people + ' 人' }),
      U.el('span', { class: 'chip gold', text: '预算 ¥' + U.money(trip.budget) }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '删除计划', html: U.icon('trash', 15),
        onclick: function () {
          UI.confirm({ title: '删除计划', text: '「' + trip.destination + '」的打包清单和行程会一起删除。', danger: true, okText: '删除' })
            .then(function (ok) {
              if (!ok) return;
              S.update(function (st) { st.travel = st.travel.filter(function (x) { return x.id !== trip.id; }); });
            });
        }
      })
    ]));

    if (trip.prefs && trip.prefs.length) {
      var chips = U.el('div', { class: 'chip-row' });
      trip.prefs.forEach(function (p) { chips.appendChild(U.el('span', { class: 'chip', text: p })); });
      card.appendChild(chips);
    }

    card.appendChild(packingBlock(trip));
    card.appendChild(aiBlock(trip, days));
    card.appendChild(itineraryBlock(trip, days));
    return card;
  }

  /* ---------------------------- 打包清单 ---------------------------- */

  function packingBlock(trip) {
    var box = U.el('div', { class: 'sub-block' });
    var done = trip.packing.filter(function (p) { return p.done; }).length;

    box.appendChild(U.el('div', { class: 'sub-head' }, [
      U.el('h3', { text: '打包清单' }),
      U.el('span', { class: 'hint', text: done + ' / ' + trip.packing.length })
    ]));

    trip.packing.forEach(function (p) {
      box.appendChild(U.el('div', { class: 'check-row' + (p.done ? ' done' : '') }, [
        U.el('button', {
          class: 'task-check', 'aria-checked': String(!!p.done),
          html: p.done ? U.icon('check', 12) : '',
          onclick: function () {
            S.update(function (st) {
              var t = findTrip(st, trip.id);
              if (!t) return;
              var it = t.packing.filter(function (x) { return x.id === p.id; })[0];
              if (it) it.done = !it.done;
            });
          }
        }),
        U.el('span', { text: p.text, style: 'flex:1' }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除这一项', text: '×',
          onclick: function () {
            S.update(function (st) {
              var t = findTrip(st, trip.id);
              if (t) t.packing = t.packing.filter(function (x) { return x.id !== p.id; });
            });
          }
        })
      ]));
    });

    var input = U.el('input', {
      class: 'input', placeholder: '还要带什么？回车添加', maxlength: '60',
      onkeydown: function (e) { if (e.key === 'Enter') add(); }
    });

    function add() {
      var text = U.limit(input.value, 60);
      if (!text) return;
      S.update(function (st) {
        var t = findTrip(st, trip.id);
        if (t) t.packing.push({ id: U.uid('p'), text: text, done: false });
      });
    }

    box.appendChild(U.el('div', { style: 'display:flex;gap:8px;margin-top:8px' }, [
      input,
      U.el('button', { class: 'btn btn-sm', text: '添加', onclick: add })
    ]));

    return box;
  }

  /* ---------------------------- 行程 ---------------------------- */

  function itineraryBlock(trip, days) {
    var box = U.el('div', { class: 'sub-block' });

    box.appendChild(U.el('div', { class: 'sub-head' }, [
      U.el('h3', { text: '行程' }),
      U.el('span', { class: 'hint', text: '按天分组' })
    ]));

    if (!trip.itinerary.length) {
      box.appendChild(UI.empty('还没有具体安排', '下面可以一天一天地加'));
    }

    for (var d = 1; d <= days; d++) {
      var ofDay = trip.itinerary.filter(function (it) { return Number(it.day) === d; });
      var date = U.addDays(trip.startDate, d - 1);

      box.appendChild(U.el('div', { class: 'group-title' }, [
        U.el('span', { text: 'Day ' + d }),
        U.el('span', { class: 'hint', text: U.fmtDate(date) })
      ]));

      ofDay.forEach(function (it) {
        box.appendChild(U.el('div', { class: 'check-row' + (it.done ? ' done' : '') }, [
          U.el('span', { class: 'chip', text: it.slot || '全天' }),
          U.el('span', { text: it.text, style: 'flex:1' }),
          U.el('button', {
            class: 'btn btn-icon', 'aria-label': '完成这条', text: it.done ? '✓' : '○',
            onclick: function () {
              S.update(function (st) {
                var t = findTrip(st, trip.id);
                if (!t) return;
                var x = t.itinerary.filter(function (y) { return y.id === it.id; })[0];
                if (x) x.done = !x.done;
              });
            }
          }),
          U.el('button', {
            class: 'btn btn-icon', 'aria-label': '删除这条', text: '×',
            onclick: function () {
              S.update(function (st) {
                var t = findTrip(st, trip.id);
                if (t) t.itinerary = t.itinerary.filter(function (y) { return y.id !== it.id; });
              });
            }
          })
        ]));
      });
    }

    // 添加一条：选第几天 + 时段 + 内容
    var daySel = U.el('select', { class: 'select', style: 'width:86px' });
    for (var i = 1; i <= days; i++) daySel.appendChild(U.el('option', { value: String(i), text: 'Day ' + i }));
    var slotSel = U.el('select', { class: 'select', style: 'width:86px' }, [
      U.el('option', { value: '上午', text: '上午' }),
      U.el('option', { value: '下午', text: '下午' }),
      U.el('option', { value: '晚上', text: '晚上' }),
      U.el('option', { value: '全天', text: '全天' })
    ]);
    var textInput = U.el('input', {
      class: 'input grow', placeholder: '去哪 / 做什么', maxlength: '100',
      onkeydown: function (e) { if (e.key === 'Enter') add(); }
    });

    function add() {
      var text = U.limit(textInput.value, 100);
      if (!text) { textInput.focus(); return; }
      S.update(function (st) {
        var t = findTrip(st, trip.id);
        if (t) t.itinerary.push({
          id: U.uid('i'), day: Number(daySel.value), slot: slotSel.value,
          text: text, done: false
        });
      });
      textInput.value = '';
    }

    box.appendChild(U.el('div', { class: 'form-row form-row-free', style: 'margin-top:10px' }, [
      daySel, slotSel, textInput,
      U.el('button', { class: 'btn btn-sm btn-primary', text: '加入行程', onclick: add })
    ]));

    // AI 规划：生成草案 → 勾选 → 写进行程和打包清单
    return box;
  }

  /* ---------------------------- AI 行程草案 ---------------------------- */

  // 草案按 trip.id 暂存，重绘后还在
  var drafts = {};

  function aiBlock(trip, days) {
    var wrap = U.el('div', { class: 'sub-block' });

    wrap.appendChild(U.el('div', { class: 'sub-head' }, [
      U.el('h3', { text: 'AI 规划' }),
      U.el('span', { class: 'hint', text: '根据目的地、天数、预算和偏好排' })
    ]));

    var body = U.el('div');
    wrap.appendChild(body);

    var btn = U.el('button', {
      class: 'btn btn-sm', text: '让 AI 排一份草案',
      onclick: function () { run(); }
    });

    function run() {
      if (!PP.ai.hasKey()) {
        UI.toast('先去「设置 → AI」填一个 Key', 'gold');
        return;
      }
      btn.disabled = true;
      btn.textContent = '正在排…';
      PP.agent.trip({
        destination: trip.destination, start: trip.startDate, end: trip.endDate,
        people: trip.people, budget: trip.budget, prefs: trip.prefs || []
      }).then(function (draft) {
        drafts[trip.id] = draft;
        btn.disabled = false;
        btn.textContent = '重新排一份';
        paint();
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = '让 AI 排一份草案';
        UI.toast(err.message, 'gold');
      });
    }

    function paint() {
      U.clear(body);
      var draft = drafts[trip.id];

      if (!draft) {
        body.appendChild(U.el('div', { class: 'hint', text: '会给出每天上午/下午/晚上的安排、打包清单和预算粗估，你可以逐条勾选。' }));
        body.appendChild(btn);
        return;
      }

      var picked = [];
      draft.days.forEach(function (d) {
        body.appendChild(U.el('div', { class: 'group-title' }, [
          U.el('span', { text: 'Day ' + d.day }),
          U.el('span', { class: 'hint', text: U.fmtDate(d.date) })
        ]));
        d.items.forEach(function (it) {
          var idx = picked.length;
          picked.push({ on: true, day: d.day, slot: it.slot, text: it.text });
          body.appendChild(U.el('label', { class: 'proposal-item' }, [
            U.el('input', {
              type: 'checkbox', class: 'proposal-check', checked: 'checked',
              onchange: function (e) { picked[idx].on = e.target.checked; refresh(); }
            }),
            U.el('span', { class: 'chip', text: it.slot }),
            U.el('span', { class: 'proposal-txt', text: it.text })
          ]));
        });
      });

      if (draft.budget && (draft.budget.total || Object.keys(draft.budget.breakdown).length)) {
        var parts = Object.keys(draft.budget.breakdown).map(function (k) {
          return k + ' ¥' + draft.budget.breakdown[k];
        });
        body.appendChild(U.el('div', {
          class: 'hint', style: 'margin-top:10px',
          text: '预算粗估：¥' + draft.budget.total + (parts.length ? '（' + parts.join(' / ') + '）' : '')
        }));
      }

      var packPicked = draft.packing.map(function (p) { return { on: true, text: p }; });
      if (packPicked.length) {
        body.appendChild(U.el('div', { class: 'sub-head', style: 'margin-top:12px' }, [
          U.el('h3', { text: '建议带' })
        ]));
        var chips = U.el('div', { class: 'chip-row' });
        packPicked.forEach(function (p, i) {
          var b = U.el('button', {
            class: 'chip-btn on', text: p.text, type: 'button',
            onclick: function () {
              p.on = !p.on;
              b.classList.toggle('on', p.on);
              refresh();
            }
          });
          chips.appendChild(b);
        });
        body.appendChild(chips);
      }

      (draft.notes || []).forEach(function (n) {
        body.appendChild(U.el('div', { class: 'hint', style: 'margin-top:6px', text: '⚠ ' + n }));
      });

      var ok = U.el('button', { class: 'btn btn-primary btn-sm', text: '加入行程' });
      function refresh() {
        var n = picked.filter(function (p) { return p.on; }).length;
        ok.textContent = '加入行程（' + n + ' 条）';
      }
      refresh();

      ok.addEventListener('click', function () {
        var items = picked.filter(function (p) { return p.on; });
        var packs = packPicked.filter(function (p) { return p.on; });
        S.update(function (st) {
          var t = findTrip(st, trip.id);
          if (!t) return;
          items.forEach(function (p) {
            t.itinerary.push({ id: U.uid('i'), day: p.day, slot: p.slot, text: p.text, done: false, fromAI: true });
          });
          packs.forEach(function (p) {
            t.packing.push({ id: U.uid('p'), text: p.text, done: false, fromAI: true });
          });
        });
        delete drafts[trip.id];
        UI.toast('行程已加入，' + items.length + ' 条安排 / ' + packs.length + ' 项行李', 'accent');
      });

      body.appendChild(U.el('div', { class: 'row-actions', style: 'margin-top:12px' }, [
        btn,
        ok,
        U.el('button', { class: 'btn btn-sm btn-ghost', text: '不要了', onclick: function () { delete drafts[trip.id]; paint(); } })
      ]));

      body.appendChild(U.el('div', {
        class: 'hint', style: 'margin-top:8px',
        text: 'AI 生成，开放时间与票价请以官方为准'
      }));
    }

    paint();
    return wrap;
  }

  function findTrip(st, id) {
    return st.travel.filter(function (x) { return x.id === id; })[0];
  }

  return { mount: mount, unmount: unmount };
})();
