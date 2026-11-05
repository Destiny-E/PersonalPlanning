/* ==========================================================================
   books.js —— 模块五：读书收获
   一本书从"想读 → 在读 → 读完"走一遍，读完可以打分写短评。
   上面是年度目标进度，下面是最近半年每月读完几本的柱状图。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.books = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var YEAR_GOAL = 24; // 默认一年 24 本；用户可以在页面上改，改完存进 settings.bookGoal

  var STATUS = [
    ['reading', '在读'],
    ['wish', '想读'],
    ['done', '读完']
  ];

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
    var year = U.todayISO().slice(0, 4);

    var doneThisYear = s.books.filter(function (b) {
      return b.status === 'done' && String(b.endDate || '').slice(0, 4) === year;
    });
    var reading = s.books.filter(function (b) { return b.status === 'reading'; });
    var rated = s.books.filter(function (b) { return b.status === 'done' && b.rating > 0; });
    var avgRating = rated.length
      ? (rated.reduce(function (sum, b) { return sum + Number(b.rating || 0); }, 0) / rated.length).toFixed(1)
      : '—';

    var goal = goalOf(s);

    root.appendChild(U.el('div', { class: 'stats' }, [
      UI.stat(year + ' 年目标', doneThisYear.length + ' / ' + goal + ' 本', 'accent'),
      UI.stat('在读', String(reading.length), 'gold'),
      UI.stat('平均评分', String(avgRating)),
      UI.stat('书架总数', String(s.books.length))
    ]));

    root.appendChild(goalCard(doneThisYear.length, goal));
    root.appendChild(addCard());
    root.appendChild(aiCard());
    root.appendChild(monthlyCard(s));
    root.appendChild(listCard(s));
  }

  /* ---------------------------- AI 推荐 ---------------------------- */

  // 推荐结果放在模块里，重绘（比如加了一本）之后还留着
  var recs = null;

  function aiCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var head = U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: 'AI 推荐' }),
      U.el('span', { class: 'hint', text: '按你读过和打的分来挑，不会推书架里已有的' })
    ]);
    card.appendChild(head);

    var body = U.el('div', { style: 'margin-top:12px' });
    card.appendChild(body);

    var btn = U.el('button', {
      class: 'btn', text: recs ? '换一批' : '让 AI 推荐 3 本',
      onclick: function () { run(); }
    });

    function run() {
      if (!PP.ai.hasKey()) {
        UI.toast('先去「设置 → AI」填一个 Key', 'gold');
        return;
      }
      btn.disabled = true;
      btn.textContent = '正在挑书…';
      PP.agent.books().then(function (list) {
        recs = list;
        btn.disabled = false;
        btn.textContent = '换一批';
        paint();
      }).catch(function (err) {
        btn.disabled = false;
        btn.textContent = '让 AI 推荐 3 本';
        UI.toast(err.message, 'gold');
      });
    }

    function paint() {
      U.clear(body);
      if (!recs) {
        body.appendChild(U.el('div', { class: 'hint', text: '点下面的按钮，AI 会参考你在读/读完的书和评分，给 3 本候选。' }));
        body.appendChild(btn);
        return;
      }
      recs.forEach(function (b, i) {
        var row = U.el('div', { class: 'rec-row' }, [
          U.el('div', { class: 'rec-main' }, [
            U.el('div', { class: 'rec-title', text: (i + 1) + '. ' + b.title + (b.author ? ' · ' + b.author : '') }),
            U.el('div', { class: 'hint', text: b.reason }),
            b.tags && b.tags.length ? U.el('div', { class: 'chips', style: 'margin-top:6px' },
              b.tags.map(function (t) { return U.el('span', { class: 'chip', text: '#' + t }); })) : null
          ].filter(Boolean)),
          U.el('button', {
            class: 'btn btn-sm', text: '加入想读',
            onclick: function () {
              PP.agent.apply([{ type: 'add_book', title: b.title, author: b.author, reason: b.reason, tags: b.tags, status: 'want' }]);
              UI.toast('已加入想读', 'accent');
            }
          })
        ]);
        body.appendChild(row);
      });
      body.appendChild(U.el('div', { class: 'row-actions', style: 'margin-top:10px' }, [
        btn,
        U.el('button', {
          class: 'btn btn-sm', text: '全部加入想读',
          onclick: function () {
            var n = PP.agent.apply(recs.map(function (b) {
              return { type: 'add_book', title: b.title, author: b.author, reason: b.reason, tags: b.tags, status: 'want' };
            }));
            UI.toast('加了 ' + n + ' 本', 'accent');
          }
        })
      ]));
    }

    paint();
    return card;
  }

  /* ---------------------------- 年度进度 ---------------------------- */

  // 年度目标存在 settings.bookGoal，老数据没有就用默认值
  function goalOf(s) {
    var g = Number(s.settings && s.settings.bookGoal);
    return g > 0 && g <= 999 ? g : YEAR_GOAL;
  }

  function goalCard(done, goal) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var pct = Math.min(100, Math.round((done / goal) * 100));

    // 目标可以直接改：输入框失焦或回车就保存
    var goalInput = U.el('input', {
      class: 'input', type: 'number', min: '1', max: '999', value: String(goal),
      style: 'width:76px',
      onchange: saveGoal
    });
    goalInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') goalInput.blur();
    });

    function saveGoal() {
      var n = Number(goalInput.value);
      if (!n || n < 1 || n > 999) { goalInput.value = String(goal); return; }
      if (n === goal) return;
      S.update(function (st) { st.settings.bookGoal = n; });
      UI.toast('年度目标改成 ' + n + ' 本', 'accent');
    }

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '今年读完了 ' + done + ' 本' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '目标' }),
      goalInput,
      U.el('span', { class: 'hint', text: '本 / 年' })
    ]));
    card.appendChild(U.el('div', { class: 'progress-line' }, [
      U.el('div', { class: 'progress', style: 'flex:1' }, [U.el('i', { style: 'width:' + pct + '%' })]),
      U.el('span', { class: 'pct', text: pct + '%' })
    ]));
    return card;
  }

  /* ---------------------------- 添加一本书 ---------------------------- */

  function addCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [U.el('h2', { text: '加一本' })]));

    var title = U.el('input', { class: 'input grow', placeholder: '书名', maxlength: '80' });
    var author = U.el('input', { class: 'input', placeholder: '作者', maxlength: '40', style: 'width:150px' });
    var status = U.el('select', { class: 'select', style: 'width:110px' }, [
      U.el('option', { value: 'wish', text: '想读' }),
      U.el('option', { value: 'reading', text: '在读' }),
      U.el('option', { value: 'done', text: '读完' })
    ]);

    function submit() {
      var t = U.limit(title.value, 80);
      if (!t) { title.focus(); return; }
      var st = status.value;
      S.update(function (s) {
        s.books.unshift({
          id: U.uid('b'), title: t, author: U.limit(author.value, 40) || '佚名',
          status: st,
          startDate: st === 'wish' ? '' : U.todayISO(),
          endDate: st === 'done' ? U.todayISO() : '',
          minutes: 0, rating: 0, review: '', addedBy: 'manual', isDemo: false
        });
      });
      title.value = ''; author.value = '';
      UI.toast('已加入书架', 'accent');
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-free' }, [
      title, author, status,
      U.el('button', { class: 'btn btn-primary', text: '添加', onclick: submit })
    ]));
    return card;
  }

  /* ---------------------------- 每月读完几本 ---------------------------- */

  function monthlyCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '每月读完' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '最近 6 个月' })
    ]));

    var today = U.todayISO();
    var items = [];
    for (var i = 5; i >= 0; i--) {
      var d = U.parseDate(today.slice(0, 8) + '01');
      d.setMonth(d.getMonth() - i);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      var count = s.books.filter(function (b) {
        return b.status === 'done' && U.monthKey(b.endDate || '') === key;
      }).length;
      items.push({ label: (d.getMonth() + 1) + '月', value: count });
    }

    card.appendChild(PP.charts.bars(items, { height: 170 }));
    return card;
  }

  /* ---------------------------- 书架列表 ---------------------------- */

  function listCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '我的书架' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '共 ' + s.books.length + ' 本' })
    ]));

    if (!s.books.length) {
      card.appendChild(UI.empty('书架还是空的', '把正在读的那本加进来吧'));
      return card;
    }

    STATUS.forEach(function (pair) {
      var key = pair[0];
      var list = s.books.filter(function (b) { return b.status === key; });
      if (!list.length) return;

      card.appendChild(U.el('div', { class: 'group-title' }, [
        U.el('span', { text: pair[1] }),
        U.el('span', { class: 'hint', text: String(list.length) })
      ]));

      list.forEach(function (b) {
        card.appendChild(bookRow(b));
      });
    });

    return card;
  }

  function bookRow(b) {
    var info = U.el('div', { class: 'row-main' }, [
      U.el('div', { class: 'row-title', text: b.title }),
      U.el('div', {
        class: 'row-sub',
        text: b.author + (b.startDate ? ' · ' + U.fmtShort(b.startDate) + ' 开始' : '') +
          (b.endDate ? ' · ' + U.fmtShort(b.endDate) + ' 读完' : '')
      }),
      b.rating > 0 ? U.el('div', { class: 'stars', text: '★'.repeat(Math.round(b.rating / 2)) + ' ' + b.rating + '/10' }) : null,
      b.review ? U.el('div', { class: 'mood-text', text: b.review }) : null
    ]);

    var actions = [];
    if (b.status === 'wish') {
      actions.push(U.el('button', {
        class: 'btn btn-sm', text: '开始读',
        onclick: function () { setStatus(b, 'reading'); }
      }));
    } else if (b.status === 'reading') {
      actions.push(U.el('button', {
        class: 'btn btn-sm btn-primary', text: '读完了',
        onclick: function () { finish(b); }
      }));
    } else {
      actions.push(U.el('button', {
        class: 'btn btn-sm', text: '改评分',
        onclick: function () { finish(b); }
      }));
    }
    actions.push(U.el('button', {
      class: 'btn btn-icon', 'aria-label': '删除这本书', html: U.icon('trash', 15),
      onclick: function () {
        UI.confirm({ title: '删除', text: '把《' + b.title + '》从书架移除？', danger: true, okText: '删除' })
          .then(function (ok) {
            if (!ok) return;
            S.update(function (s) { s.books = s.books.filter(function (x) { return x.id !== b.id; }); });
          });
      }
    }));

    return U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-emoji', text: b.status === 'done' ? '📗' : (b.status === 'reading' ? '📖' : '📕') }),
      info,
      U.el('div', { class: 'row-actions' }, actions)
    ]);
  }

  function setStatus(b, status) {
    S.update(function (s) {
      var t = s.books.filter(function (x) { return x.id === b.id; })[0];
      if (!t) return;
      t.status = status;
      if (status === 'reading' && !t.startDate) t.startDate = U.todayISO();
      if (status === 'done') t.endDate = U.todayISO();
    });
  }

  // 读完/改评分：弹一个小表单，评分 + 短评
  function finish(b) {
    var rating = U.el('input', { class: 'input', type: 'number', min: '1', max: '10', value: String(b.rating || 8), style: 'width:90px' });
    var review = U.el('textarea', { class: 'input textarea', rows: '3', maxlength: '200', placeholder: '一句话短评（可空）' });
    review.value = b.review || '';

    UI.openModal({
      title: '给《' + b.title + '》打个分',
      body: U.el('div', {}, [
        U.el('div', { class: 'field' }, [U.el('label', { text: '评分（1-10）' }), rating]),
        U.el('div', { class: 'field' }, [U.el('label', { text: '短评' }), review])
      ]),
      actions: [
        { label: '取消', value: null },
        {
          label: '保存', value: 'ok', primary: true,
          onClick: function () {
            var n = Number(rating.value);
            if (!n || n < 1 || n > 10) { rating.focus(); return false; }
            return true;
          }
        }
      ]
    }).then(function (v) {
      if (v !== 'ok') return;
      S.update(function (s) {
        var t = s.books.filter(function (x) { return x.id === b.id; })[0];
        if (!t) return;
        t.status = 'done';
        t.rating = Number(rating.value);
        t.review = U.limit(review.value, 200);
        if (!t.endDate) t.endDate = U.todayISO();
      });
      UI.toast('已标记读完', 'gold');
    });
  }

  return { mount: mount, unmount: unmount };
})();
