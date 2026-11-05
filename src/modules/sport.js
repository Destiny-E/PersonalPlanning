/* ==========================================================================
   sport.js —— 模块三：运动打卡
   记一笔运动（项目 + 日期 + 分钟），下面是本周 7 格热力图和最近记录。
   连续天数 = 从今天（或昨天）往前数，连续每天都至少有一条记录的天数。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.sport = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  // 常见运动；选"自定义"可以自己填名字
  var SPORTS = [
    ['跑步', '🏃'], ['快走', '🚶'], ['骑行', '🚴'], ['游泳', '🏊'],
    ['跳绳', '🤸'], ['篮球', '🏀'], ['足球', '⚽'], ['羽毛球', '🏸'],
    ['乒乓球', '🏓'], ['力量训练', '💪'], ['帕梅拉', '🤸'], ['瑜伽', '🧘'],
    ['爬山', '⛰️'], ['其他', '🏅']
  ];
  var CUSTOM = '__custom__';

  function emojiOf(name) {
    var hit = SPORTS.filter(function (x) { return x[0] === name; })[0];
    return hit ? hit[1] : '💪';
  }

  var root = null;
  var unsub = null;
  var month = U.monthKey(U.todayISO()); // 月历显示哪个月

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
    var monday = U.startOfWeek(today);
    var days = [];
    for (var i = 0; i < 7; i++) days.push(U.addDays(monday, i));

    // 本周的记录
    var weekRec = s.sports.filter(function (r) { return r.date >= days[0] && r.date <= days[6]; });
    var weekMin = weekRec.reduce(function (sum, r) { return sum + (Number(r.minutes) || 0); }, 0);
    var totalMin = s.sports.reduce(function (sum, r) { return sum + (Number(r.minutes) || 0); }, 0);

    root.appendChild(U.el('div', { class: 'stats' }, [
      UI.stat('本周次数', String(weekRec.length)),
      UI.stat('本周时长', weekMin + ' 分钟', 'accent'),
      UI.stat('连续打卡', streak(s.sports) + ' 天', 'gold'),
      UI.stat('累计', Math.round(totalMin / 60) + ' 小时')
    ]));

    root.appendChild(formCard());
    root.appendChild(monthCard(s));
    root.appendChild(recentCard(s));
  }

  /* ---------------------------- 打卡表单 ---------------------------- */

  function formCard() {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [U.el('h2', { text: '记一笔' })]));

    // 记录表单
    var sportSel = U.el('select', { class: 'select', style: 'width:130px' });
    SPORTS.forEach(function (sp) {
      sportSel.appendChild(U.el('option', { value: sp[0], text: sp[1] + ' ' + sp[0] }));
    });
    sportSel.appendChild(U.el('option', { value: CUSTOM, text: '＋ 自定义' }));

    // 选"自定义"时才出现的输入框
    var customInput = U.el('input', {
      class: 'input', placeholder: '运动名称，如 划船机', maxlength: '12',
      style: 'display:none;width:140px'
    });
    sportSel.addEventListener('change', function () {
      customInput.style.display = sportSel.value === CUSTOM ? '' : 'none';
      if (sportSel.value === CUSTOM) customInput.focus();
    });

    var dateInput = U.el('input', { class: 'input', type: 'date', value: U.todayISO(), style: 'width:150px' });
    var minInput = U.el('input', {
      class: 'input', type: 'number', min: '1', step: '5', value: '30',
      placeholder: '分钟', style: 'width:96px'
    });

    function submit() {
      var minutes = Number(minInput.value);
      if (!minutes || minutes <= 0) { minInput.focus(); return; }

      var name = sportSel.value;
      if (name === CUSTOM) {
        name = U.limit(customInput.value, 12).trim();
        if (!name) { customInput.focus(); return; }
      }

      S.update(function (st) {
        st.sports.unshift({
          id: U.uid('s'), sport: name, minutes: minutes,
          date: dateInput.value || U.todayISO(), createdAt: U.nowISO(), isDemo: false
        });
      });
      UI.toast('已记录 ' + name + ' ' + minutes + ' 分钟', 'accent');
      minInput.value = '30';
      customInput.value = '';
      customInput.style.display = 'none';
      sportSel.value = SPORTS[0][0];
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-free', style: 'margin-top:16px' }, [
      sportSel, customInput, dateInput, minInput,
      U.el('button', { class: 'btn btn-primary', text: '打卡', onclick: submit })
    ]));

    return card;
  }

  /* ---------------------------- 月历热力图 ---------------------------- */

  function monthCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    var today = U.todayISO();
    var mKey = month;
    var n = U.daysInMonth(mKey);

    // 这个月每天的分钟数
    var perDay = {};
    var monthMin = 0;
    var monthDays = 0;
    s.sports.forEach(function (r) {
      if (!r.date || r.date.slice(0, 7) !== mKey) return;
      perDay[r.date] = (perDay[r.date] || 0) + (Number(r.minutes) || 0);
    });
    Object.keys(perDay).forEach(function (k) { monthMin += perDay[k]; monthDays++; });

    var maxMin = 1;
    Object.keys(perDay).forEach(function (k) { if (perDay[k] > maxMin) maxMin = perDay[k]; });

    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '运动月历' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '本月 ' + monthDays + ' 天 · ' + monthMin + ' 分钟' }),
      U.el('div', { class: 'month-nav' }, [
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '上个月', text: '‹',
          onclick: function () { month = U.shiftMonth(month, -1); render(); }
        }),
        U.el('span', { class: 'hint', style: 'min-width:84px;text-align:center', text: U.fmtMonth(mKey) }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '下个月', text: '›',
          onclick: function () { month = U.shiftMonth(month, 1); render(); }
        })
      ])
    ]));

    var cal = U.el('div', { class: 'cal' });
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      cal.appendChild(U.el('div', { class: 'cal-head', text: w }));
    });

    var lead = (U.parseDate(mKey + '-01').getDay() + 6) % 7;
    for (var b = 0; b < lead; b++) cal.appendChild(U.el('div', { class: 'cal-blank' }));

    for (var d = 1; d <= n; d++) {
      var iso = mKey + '-' + String(d).padStart(2, '0');
      var m = perDay[iso] || 0;
      // 有记录就按分钟数给底色，越多越深
      var bg = m === 0 ? 'transparent'
        : 'rgba(76,175,125,' + (0.1 + (m / maxMin) * 0.42).toFixed(2) + ')';
      cal.appendChild(U.el('div', {
        class: 'cal-cell' + (iso === today ? ' today' : '') + (m ? ' has' : ''),
        style: 'background:' + bg,
        title: m ? (m + ' 分钟') : '没有运动'
      }, [
        U.el('span', { class: 'cal-num', text: String(d) }),
        m ? U.el('div', { class: 'cal-min', text: m + "'" }) : null
      ].filter(Boolean)));
    }
    card.appendChild(cal);

    return card;
  }

  /* ---------------------------- 最近记录 ---------------------------- */

  function recentCard(s) {
    var card = U.el('div', { class: 'card', style: 'margin-top:16px' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '最近记录' }),
      U.el('div', { class: 'spacer' }),
      U.el('span', { class: 'hint', text: '共 ' + s.sports.length + ' 条' })
    ]));

    var list = s.sports.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 12);
    if (!list.length) {
      card.appendChild(UI.empty('还没有运动记录', '今天动一动，回来打个卡'));
      return card;
    }

    var box = U.el('div');
    list.forEach(function (r) {
      box.appendChild(U.el('div', { class: 'row' }, [
        U.el('div', { class: 'row-emoji', text: emojiOf(r.sport) }),
        U.el('div', { class: 'row-main' }, [
          U.el('div', { class: 'row-title', text: r.sport }),
          U.el('div', { class: 'row-sub', text: U.fmtDate(r.date) })
        ]),
        U.el('div', { class: 'row-amount', text: r.minutes + ' 分钟' }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除记录', html: U.icon('trash', 15),
          onclick: function () {
            S.update(function (st) { st.sports = st.sports.filter(function (x) { return x.id !== r.id; }); });
          }
        })
      ]));
    });
    card.appendChild(box);
    return card;
  }

  /* ---------------------------- 连续天数 ---------------------------- */

  // 从今天往前数：今天没记就允许从昨天开始（不然早上打开连续数会归零，很打击人）
  function streak(sports) {
    var set = {};
    sports.forEach(function (r) { set[r.date] = true; });
    var day = U.todayISO();
    if (!set[day]) day = U.addDays(day, -1);
    var n = 0;
    while (set[day]) { n++; day = U.addDays(day, -1); }
    return n;
  }

  return { mount: mount, unmount: unmount };
})();
