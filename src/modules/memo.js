/* ==========================================================================
   memo.js —— 模块七：备忘录
   两个分页（学习 / 生活），每条有正文、自动时间戳、可多个标签。
   标签既能筛选，也能当"文件夹"用。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.memo = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var TABS = [['study', '学习'], ['life', '生活']];

  var root = null;
  var unsub = null;
  var tab = 'study';
  var tagFilter = '';   // 空 = 不筛选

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
    var all = s.memos.filter(function (m) { return m.tab === tab; });

    // 标签集合（当前分页里出现过的）
    var tags = {};
    all.forEach(function (m) { (m.tags || []).forEach(function (t) { tags[t] = (tags[t] || 0) + 1; }); });
    if (tagFilter && !tags[tagFilter]) tagFilter = '';

    root.appendChild(tabBar(all.length));
    root.appendChild(addCard());

    if (Object.keys(tags).length) {
      var row = U.el('div', { class: 'chip-row', style: 'margin:14px 0 0' });
      row.appendChild(U.el('button', {
        class: 'chip chip-btn' + (tagFilter ? '' : ' on'), text: '全部',
        onclick: function () { tagFilter = ''; render(); }
      }));
      Object.keys(tags).forEach(function (t) {
        row.appendChild(U.el('button', {
          class: 'chip chip-btn' + (tagFilter === t ? ' on' : ''), text: '#' + t + ' ' + tags[t],
          onclick: function () { tagFilter = t; render(); }
        }));
      });
      root.appendChild(row);
    }

    root.appendChild(listCard(all));
  }

  function tabBar(total) {
    var bar = U.el('div', { class: 'segmented' });
    TABS.forEach(function (t) {
      bar.appendChild(U.el('button', {
        text: t[1] + (t[0] === tab ? ' · ' + total : ''),
        'aria-selected': String(tab === t[0]),
        onclick: function () { tab = t[0]; tagFilter = ''; render(); }
      }));
    });
    return bar;
  }

  /* ---------------------------- 写一条 ---------------------------- */

  function addCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var text = U.el('textarea', {
      class: 'input textarea', rows: '2', maxlength: '300',
      placeholder: tab === 'study' ? '记下要背的知识点、老师强调的话、作业要求…' : '记下要买的东西、要办的事、生活里的小提醒…'
    });
    var tagInput = U.el('input', {
      class: 'input', placeholder: '标签，用逗号分隔，例如：期末, 数学', maxlength: '40', style: 'width:240px'
    });

    function submit() {
      var t = U.limit(text.value, 300);
      if (!t) { text.focus(); return; }
      var tags = U.limit(tagInput.value, 40).split(/[,，\s]+/).filter(Boolean).slice(0, 5);
      S.update(function (st) {
        st.memos.unshift({
          id: U.uid('n'), tab: tab, text: t, tags: tags,
          createdAt: U.nowISO(), isDemo: false
        });
      });
      text.value = ''; tagInput.value = '';
      UI.toast('已记下', 'accent');
    }

    text.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
    });

    card.appendChild(text);
    card.appendChild(U.el('div', { class: 'form-row form-row-free', style: 'margin-top:10px' }, [
      tagInput,
      U.el('div', { style: 'flex:1' }),
      U.el('span', { class: 'hint', text: 'Ctrl + Enter 保存' }),
      U.el('button', { class: 'btn btn-primary', text: '保存', onclick: submit })
    ]));
    return card;
  }

  /* ---------------------------- 列表 ---------------------------- */

  function listCard(all) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var list = all.filter(function (m) { return !tagFilter || (m.tags || []).indexOf(tagFilter) >= 0; });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: tagFilter ? '#' + tagFilter : (tab === 'study' ? '学习备忘' : '生活备忘') }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: list.length + ' 条' })
    ]));

    if (!list.length) {
      card.appendChild(UI.empty('这里还是空的', '写一条试试，想到什么记什么'));
      return card;
    }

    list.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).forEach(function (m) {
      card.appendChild(U.el('div', { class: 'memo-item' }, [
        U.el('div', { class: 'memo-text', text: m.text }),
        U.el('div', { class: 'memo-meta' }, [
          U.el('span', { class: 'hint', text: fmtWhen(m.createdAt) }),
          U.el('div', { style: 'flex:1' }),
        ].concat((m.tags || []).map(function (t) {
          return U.el('span', { class: 'chip', text: '#' + t });
        })).concat([
          U.el('button', {
            class: 'btn btn-icon', 'aria-label': '删除这条备忘', html: U.icon('trash', 14),
            onclick: function () {
              UI.confirm({ title: '删除备忘', text: '删除后不能恢复。', danger: true, okText: '删除' })
                .then(function (ok) {
                  if (!ok) return;
                  S.update(function (st) { st.memos = st.memos.filter(function (x) { return x.id !== m.id; }); });
                });
            }
          })
        ]))
      ]));
    });

    return card;
  }

  // 今天 14:20 / 昨天 / 11-03
  function fmtWhen(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    var day = U.todayISO(d);
    var today = U.todayISO();
    var hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (day === today) return '今天 ' + hh;
    if (day === U.addDays(today, -1)) return '昨天 ' + hh;
    return U.fmtShort(day) + ' ' + hh;
  }

  return { mount: mount, unmount: unmount };
})();
