/* ==========================================================================
   ideas.js —— 模块八：灵感积累
   三个分页：
   · 闪念：一句想法，随手记，可以打标签
   · 素材：看到的好东西（文章 / 视频 / 工具），带链接和一句话笔记
   · 看板：按天看"哪天灵感多"，并回看那天的条目
   W3 会在这里加「变成任务」：选中一条闪念 → AI 拆成可执行步骤 → 写入计划。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.ideas = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var TABS = [['flash', '闪念'], ['material', '素材'], ['board', '看板']];
  var MATERIAL_CATS = ['文章', '视频', '工具', '书籍', '图片', '其他'];

  var root = null;
  var unsub = null;
  var tab = 'flash';
  var filterTag = '';
  var boardDate = U.todayISO();   // 看板里选中的日期
  var boardMonth = U.monthKey(U.todayISO());  // 看板显示哪个月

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

    root.appendChild(tabBar(s));
    if (tab === 'flash') {
      root.appendChild(flashAddCard());
      root.appendChild(flashListCard(s.ideas));
    } else if (tab === 'material') {
      root.appendChild(materialAddCard());
      root.appendChild(materialGrid(s.ideas));
    } else {
      root.appendChild(boardCard(s.ideas));
    }
  }

  function tabBar(s) {
    var bar = U.el('div', { class: 'segmented' });
    TABS.forEach(function (t) {
      var n = t[0] === 'board' ? '' : ' · ' + countOf(s.ideas, t[0]);
      bar.appendChild(U.el('button', {
        text: t[1] + n,
        'aria-selected': String(tab === t[0]),
        onclick: function () { tab = t[0]; filterTag = ''; render(); }
      }));
    });
    return bar;
  }

  function countOf(ideas, kind) {
    return ideas.filter(function (i) { return i.kind === kind; }).length;
  }

  /* ---------------------------- 闪念 ---------------------------- */

  function flashAddCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var text = U.el('textarea', {
      class: 'input textarea', rows: '2', maxlength: '200',
      placeholder: '突然想到的一句话，比如：把每周复盘做成一张卡片，贴在书桌前'
    });
    var tagInput = U.el('input', { class: 'input', placeholder: '标签（可选，逗号分隔）', maxlength: '40', style: 'width:220px' });

    function submit() {
      var t = U.limit(text.value, 200);
      if (!t) { text.focus(); return; }
      var tags = U.limit(tagInput.value, 40).split(/[,，\s]+/).filter(Boolean).slice(0, 4);
      S.update(function (st) {
        st.ideas.unshift({
          id: U.uid('d'), kind: 'flash', text: t, tags: tags,
          date: U.todayISO(), createdAt: U.nowISO(), isDemo: false
        });
      });
      text.value = ''; tagInput.value = '';
      UI.toast('记下了一个念头', 'accent');
    }

    text.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
    });

    card.appendChild(text);
    card.appendChild(U.el('div', { class: 'form-row form-row-free', style: 'margin-top:10px' }, [
      tagInput,
      U.el('div', { style: 'flex:1' }),
      U.el('span', { class: 'hint', text: 'Ctrl + Enter 保存' }),
      U.el('button', { class: 'btn btn-primary', text: '收下', onclick: submit })
    ]));
    return card;
  }

  function flashListCard(ideas) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var list = ideas.filter(function (i) { return i.kind === 'flash'; });

    var tags = {};
    list.forEach(function (i) { (i.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
    if (filterTag && !tags[filterTag]) filterTag = '';

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '闪念墙' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '共 ' + list.length + ' 条' })
    ]));

    if (Object.keys(tags).length) {
      var row = U.el('div', { class: 'chip-row', style: 'margin-bottom:12px' });
      row.appendChild(U.el('button', {
        class: 'chip chip-btn' + (filterTag ? '' : ' on'), text: '全部',
        onclick: function () { filterTag = ''; render(); }
      }));
      Object.keys(tags).forEach(function (t) {
        row.appendChild(U.el('button', {
          class: 'chip chip-btn' + (filterTag === t ? ' on' : ''), text: '#' + t,
          onclick: function () { filterTag = t; render(); }
        }));
      });
      card.appendChild(row);
    }

    if (!list.length) {
      card.appendChild(UI.empty('还没有闪念', '脑子里的东西不写下来，三天就忘了'));
      return card;
    }

    var shown = list.filter(function (i) { return !filterTag || (i.tags || []).indexOf(filterTag) >= 0; });
    shown.forEach(function (i) {
      card.appendChild(U.el('div', { class: 'memo-item' }, [
        U.el('div', { class: 'memo-text', text: i.text }),
        U.el('div', { class: 'memo-meta' }, [
          U.el('span', { class: 'hint', text: U.fmtShort(i.date) }),
          U.el('div', { style: 'flex:1' })
        ].concat((i.tags || []).map(function (t) {
          return U.el('span', { class: 'chip', text: '#' + t });
        })).concat([
          U.el('button', {
            class: 'btn btn-icon', 'aria-label': '删除这条闪念', html: U.icon('trash', 14),
            onclick: function () {
              UI.confirm({ title: '删除闪念', text: '删掉就找不回来了。', danger: true, okText: '删除' })
                .then(function (ok) {
                  if (!ok) return;
                  S.update(function (st) { st.ideas = st.ideas.filter(function (x) { return x.id !== i.id; }); });
                });
            }
          })
        ]))
      ]));
    });
    return card;
  }

  /* ---------------------------- 素材 ---------------------------- */

  function materialAddCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var title = U.el('input', { class: 'input grow', placeholder: '标题，例如：如何做一次清晰的汇报', maxlength: '80' });
    var cat = U.el('select', { class: 'select' }, MATERIAL_CATS.map(function (c) {
      return U.el('option', { value: c, text: c });
    }));
    var url = U.el('input', { class: 'input grow', placeholder: '链接（可空）', maxlength: '300' });
    var note = U.el('input', { class: 'input', placeholder: '一句话笔记：它哪里有用？', maxlength: '120' });

    function submit() {
      var t = U.limit(title.value, 80);
      if (!t) { title.focus(); return; }
      var u = U.limit(url.value, 300);
      if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
      S.update(function (st) {
        st.ideas.unshift({
          id: U.uid('m'), kind: 'material', title: t, category: cat.value,
          url: u, text: U.limit(note.value, 120), tags: [],
          date: U.todayISO(), createdAt: U.nowISO(), isDemo: false
        });
      });
      title.value = ''; url.value = ''; note.value = '';
      UI.toast('素材已收藏', 'accent');
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-free' }, [
      title, cat, url, note,
      U.el('button', { class: 'btn btn-primary', text: '收藏', onclick: submit })
    ]));
    return card;
  }

  function materialGrid(ideas) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var list = ideas.filter(function (i) { return i.kind === 'material'; });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '素材库' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '共 ' + list.length + ' 条' })
    ]));

    if (!list.length) {
      card.appendChild(UI.empty('素材库是空的', '看到好文章、好工具，先收进来'));
      return card;
    }

    var grid = U.el('div', { class: 'grid-2' });
    list.forEach(function (i) {
      var head = [
        U.el('span', { class: 'chip', text: i.category || '其他' }),
        U.el('div', { style: 'flex:1' }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除这条素材', html: U.icon('trash', 14),
          onclick: function () {
            UI.confirm({ title: '删除素材', text: '删除后不能恢复。', danger: true, okText: '删除' })
              .then(function (ok) {
                if (!ok) return;
                S.update(function (st) { st.ideas = st.ideas.filter(function (x) { return x.id !== i.id; }); });
              });
          }
        })
      ];

      var titleEl;
      if (i.url) {
        titleEl = U.el('a', {
          class: 'link-title', href: i.url, target: '_blank', rel: 'noopener noreferrer', text: i.title
        });
      } else {
        titleEl = U.el('div', { class: 'link-title', text: i.title });
      }

      grid.appendChild(U.el('div', { class: 'sub-block material-card' }, [
        U.el('div', { class: 'memo-meta', style: 'margin:0 0 8px' }, head),
        titleEl,
        i.text ? U.el('div', { class: 'hint', text: i.text, style: 'margin-top:6px' }) : null,
        U.el('div', { class: 'hint', text: U.fmtShort(i.date), style: 'margin-top:10px' })
      ].filter(Boolean)));
    });

    card.appendChild(grid);
    return card;
  }

  /* ---------------------------- 看板 ---------------------------- */

  function boardCard(ideas) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var today = U.todayISO();
    var mKey = boardMonth;              // 看板当前显示的月份
    var base = boardDate;               // 选中的那天，没选就是 null

    // 统计这个月每天的灵感条数
    var counts = {};
    var monthTotal = 0;
    ideas.forEach(function (i) {
      if (!i.date || i.date.slice(0, 7) !== mKey) return;
      counts[i.date] = (counts[i.date] || 0) + 1;
      monthTotal++;
    });

    var monthLabel = U.el('span', { class: 'hint', style: 'width:96px;text-align:center', text: U.fmtMonth(mKey) });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '灵感看板' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '本月 ' + monthTotal + ' 条' }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '上个月', text: '‹',
        onclick: function () { boardMonth = shiftMonth(boardMonth, -1); boardDate = null; render(); }
      }),
      monthLabel,
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '下个月', text: '›',
        onclick: function () { boardMonth = shiftMonth(boardMonth, 1); boardDate = null; render(); }
      })
    ]));

    // 月历（周一开头）
    var cal = U.el('div', { class: 'cal' });
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      cal.appendChild(U.el('div', { class: 'cal-head', text: w }));
    });

    var first = U.parseDate(mKey + '-01');
    var lead = (first.getDay() + 6) % 7;
    for (var b = 0; b < lead; b++) cal.appendChild(U.el('div', { class: 'cal-blank' }));

    var n = U.daysInMonth(mKey);
    for (var d = 1; d <= n; d++) {
      (function (d) {
        var iso = mKey + '-' + String(d).padStart(2, '0');
        var c = counts[iso] || 0;
        var cell = U.el('div', {
          class: 'cal-cell' + (iso === today ? ' today' : '') + (iso === base ? ' picked' : '') + (c ? ' has' : ''),
          title: c ? c + ' 条记录' : '没有记录',
          onclick: function () { boardDate = iso; render(); }
        }, [
          U.el('span', { class: 'cal-num', text: String(d) })
        ]);
        if (c) {
          // 有记录的格子：右上角一个小圆点，条数越多越实
          cell.appendChild(U.el('i', {
            class: 'cal-dot',
            style: 'opacity:' + Math.min(1, 0.35 + c * 0.22)
          }));
        }
        cal.appendChild(cell);
      })(d);
    }
    card.appendChild(cal);

    // 选中那天的清单
    if (!base) {
      card.appendChild(UI.empty('点一个日子看看', '日历上有绿点的是记过东西的那天'));
      return card;
    }

    var dayItems = ideas.filter(function (i) { return i.date === base; });
    card.appendChild(U.el('div', { class: 'group-title', style: 'margin-top:18px' }, [
      U.el('span', { text: U.fmtDate(base) }),
      U.el('span', { class: 'hint', text: dayItems.length + ' 条' })
    ]));

    if (!dayItems.length) {
      card.appendChild(UI.empty('这天没有记录', '点别的日子看看'));
    } else {
      dayItems.forEach(function (i) {
        card.appendChild(U.el('div', { class: 'check-row' }, [
          U.el('span', { class: 'chip', text: i.kind === 'flash' ? '闪念' : '素材' }),
          U.el('span', { text: i.kind === 'flash' ? i.text : i.title, style: 'flex:1' })
        ]));
      });
    }

    return card;
  }

  // 2026-11 + (-1) → 2026-10
  function shiftMonth(key, delta) {
    var p = key.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  return { mount: mount, unmount: unmount };
})();
