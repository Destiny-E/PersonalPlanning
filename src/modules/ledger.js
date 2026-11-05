/* ==========================================================================
   ledger.js —— 模块二：我的记账
   顶部三块统计 + 支出分类占比环图 + 明细列表；W3 起作为 AI 教练的数据来源。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.ledger = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var root = null;
  var unsub = null;
  var month = U.monthKey(U.todayISO());   // 当前查看的月份 2026-11
  var formType = 'expense';               // 记账表单当前选的是支出还是收入

  // 收入只有这几类，其余都算支出分类
  var INCOME_CATS = ['工资', '理财', '其他'];
  var EXPENSE_CATS = PP.state.CATEGORIES.filter(function (c) { return INCOME_CATS.indexOf(c) < 0; });

  /* ---------------------------- 生命周期 ---------------------------- */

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
    var monthItems = s.ledger.filter(function (r) { return U.monthKey(r.date) === month; });

    var todayItems = s.ledger.filter(function (r) { return r.date === today; });

    var sumDayExpense = sum(todayItems.filter(function (r) { return r.type === 'expense'; }));
    var sumDayIncome = sum(todayItems.filter(function (r) { return r.type === 'income'; }));
    var sumMonthExpense = sum(monthItems.filter(function (r) { return r.type === 'expense'; }));
    var sumMonthIncome = sum(monthItems.filter(function (r) { return r.type === 'income'; }));

    // 顶部统计
    root.appendChild(U.el('div', { class: 'stats', style: 'margin-bottom:16px' }, [
      stat('今日支出', '¥ ' + U.money(sumDayExpense), 'gold'),
      stat('今日收入', '¥ ' + U.money(sumDayIncome), 'accent'),
      stat('本月支出', '¥ ' + U.money(sumMonthExpense), 'gold'),
      stat('本月收入', '¥ ' + U.money(sumMonthIncome), 'accent'),
      stat('本月结余', '¥ ' + U.money(sumMonthIncome - sumMonthExpense), sumMonthIncome - sumMonthExpense >= 0 ? 'accent' : 'gold')
    ]));

    // 两栏：左录入 + 右图表
    root.appendChild(U.el('div', { class: 'grid-2' }, [
      entryCard(),
      chartCard(monthItems, sumMonthExpense)
    ]));

    root.appendChild(listCard(monthItems));
  }

  /* ---------------------------- 录入卡片 ---------------------------- */

  function entryCard() {
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [U.el('h2', { text: '记一笔' })]));

    // 支出 / 收入 切换
    var seg = U.el('div', { class: 'segmented', style: 'margin-bottom:12px' });
    [['expense', '支出'], ['income', '收入']].forEach(function (it) {
      seg.appendChild(U.el('button', {
        text: it[1],
        'aria-selected': String(formType === it[0]),
        onclick: function () {
          if (formType === it[0]) return;
          formType = it[0];
          render(); // 重绘会重建表单，分类选项随类型切换
        }
      }));
    });
    card.appendChild(seg);

    var cats = formType === 'income' ? INCOME_CATS : EXPENSE_CATS;
    var catSelect = U.el('select', { class: 'select' });
    cats.forEach(function (c) { catSelect.appendChild(U.el('option', { value: c, text: c })); });

    var amountInput = U.el('input', {
      class: 'input', type: 'number', step: '0.01', min: '0.01', placeholder: '金额，如 18.5'
    });
    var noteInput = U.el('input', {
      class: 'input', placeholder: '备注（可空）', maxlength: '80'
    });
    var dateInput = U.el('input', {
      class: 'input', type: 'date', value: U.todayISO()
    });

    function submit() {
      var amount = Math.round((parseFloat(amountInput.value) || 0) * 100) / 100;
      if (!(amount > 0)) {
        UI.toast('请填写大于 0 的金额', 'gold');
        amountInput.focus();
        return;
      }
      var date = dateInput.value || U.todayISO();
      S.update(function (st) {
        st.ledger.unshift({
          id: U.uid('l'),
          type: formType,
          category: catSelect.value,
          amount: amount,
          note: U.limit(noteInput.value, 80),
          date: date,
          createdAt: U.nowISO(),
          isDemo: false
        });
      });
      // 记到别的月份时，自动切过去，避免"记了却看不见"
      if (U.monthKey(date) !== month) month = U.monthKey(date);
      UI.toast(formType === 'income' ? '已记收入' : '已记支出', 'accent');
    }

    // 回车快速提交
    [amountInput, noteInput].forEach(function (input) {
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    });

    card.appendChild(U.el('div', { class: 'field' }, [
      U.el('label', { text: '金额' }),
      amountInput
    ]));
    card.appendChild(U.el('div', { class: 'grid-2', style: 'margin-top:12px' }, [
      U.el('div', { class: 'field' }, [U.el('label', { text: '分类' }), catSelect]),
      U.el('div', { class: 'field' }, [U.el('label', { text: '日期' }), dateInput])
    ]));
    card.appendChild(U.el('div', { class: 'field', style: 'margin-top:12px' }, [
      U.el('label', { text: '备注' }), noteInput
    ]));
    card.appendChild(U.el('button', {
      class: 'btn btn-primary', text: formType === 'income' ? '记收入' : '记支出',
      style: 'width:100%;margin-top:14px', onclick: submit
    }));

    return card;
  }

  /* ---------------------------- 图表卡片 ---------------------------- */

  function chartCard(monthItems, monthExpenseTotal) {
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '本月支出构成' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: U.fmtMonth(month) })
    ]));

    // 按分类聚合
    var byCat = {};
    monthItems.forEach(function (r) {
      if (r.type !== 'expense') return;
      byCat[r.category] = (byCat[r.category] || 0) + Number(r.amount || 0);
    });

    var items = Object.keys(byCat).map(function (c) {
      return { label: c, value: byCat[c], color: PP.state.CATEGORY_COLORS[c] || '#96A39C' };
    }).sort(function (a, b) { return b.value - a.value; });

    var chartWrap = U.el('div', { style: 'display:grid;place-items:center;padding:6px 0' });
    chartWrap.appendChild(PP.charts.donut(items, {
      size: 170,
      centerValue: '¥' + U.money(monthExpenseTotal),
      centerLabel: '本月支出',
      emptyText: '暂无支出'
    }));
    card.appendChild(chartWrap);

    if (items.length) {
      var legend = U.el('div', { class: 'legend' });
      items.slice(0, 6).forEach(function (it) {
        var pct = monthExpenseTotal ? Math.round((it.value / monthExpenseTotal) * 100) : 0;
        legend.appendChild(U.el('span', {}, [
          U.el('i', { style: 'background:' + it.color }),
          document.createTextNode(it.label + ' ' + pct + '%')
        ]));
      });
      card.appendChild(legend);
    }

    return card;
  }

  /* ---------------------------- 明细列表 ---------------------------- */

  function listCard(monthItems) {
    var card = U.el('div', { class: 'card' });

    var monthInput = U.el('input', {
      class: 'input', type: 'month', value: month, style: 'width:150px',
      onchange: function () { month = monthInput.value || month; render(); }
    });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '明细' }),
      U.el('span', { class: 'hint', text: monthItems.length + ' 笔' }),
      U.el('div', { class: 'spacer' }),
      monthInput
    ]));

    if (!monthItems.length) {
      card.appendChild(U.el('div', { class: 'empty' }, [
        U.el('strong', { text: '这个月还没有记录' }),
        U.el('span', { text: '从左边记一笔，或者换个月份看看' })
      ]));
      return card;
    }

    // 按日期倒序；同一天按创建时间倒序
    var sorted = monthItems.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(a.createdAt) < String(b.createdAt) ? 1 : -1;
    });

    sorted.forEach(function (r) {
      var isIncome = r.type === 'income';
      card.appendChild(U.el('div', { class: 'row' }, [
        U.el('span', {
          class: 'cat-dot',
          style: 'background:' + (PP.state.CATEGORY_COLORS[r.category] || '#96A39C')
        }),
        U.el('div', { class: 'row-main' }, [
          U.el('div', { class: 'row-title' }, [
            U.el('span', { text: r.category }),
            r.isDemo ? U.el('span', { class: 'chip', text: '示例' }) : null
          ]),
          U.el('div', {
            class: 'row-sub',
            text: (r.note ? r.note + ' · ' : '') + U.fmtShort(r.date)
          })
        ]),
        U.el('span', {
          class: 'amount ' + (isIncome ? 'income' : 'expense'),
          text: (isIncome ? '+' : '-') + ' ¥' + U.money(r.amount)
        }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除这条记录', html: U.icon('trash', 15),
          onclick: function () {
            UI.confirm({
              title: '删除记录',
              text: r.category + ' ¥' + U.money(r.amount) + (r.note ? '（' + r.note + '）' : '') + '，确定删除？',
              danger: true, okText: '删除'
            }).then(function (ok) {
              if (!ok) return;
              S.update(function (st) {
                st.ledger = st.ledger.filter(function (x) { return x.id !== r.id; });
              });
            });
          }
        })
      ]));
    });

    return card;
  }

  /* ---------------------------- 小工具 ---------------------------- */

  function sum(items) {
    return items.reduce(function (s, r) { return s + (Number(r.amount) || 0); }, 0);
  }

  function stat(label, value, color) {
    return U.el('div', { class: 'stat' }, [
      U.el('div', { class: 'k', text: label }),
      U.el('div', { class: 'v ' + (color || ''), text: value })
    ]);
  }

  return { mount: mount, unmount: unmount };
})();
