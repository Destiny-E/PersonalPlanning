/* ==========================================================================
   plan.js —— 模块一：每日计划（今日清单 / 本周计划 / 长期目标）
   今日清单与本周计划共用同一份 tasks（靠 due 日期归类），长期目标用 goals。
   在今日加的默认今天，在本周加的可以选本周任意一天，两边看到的是同一份数据。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.plan = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var root = null;      // 本模块的根节点
  var unsub = null;     // store 订阅句柄
  var tab = 'today';    // 当前分页
  var hideDone = false; // 今日清单是否隐藏已完成

  var PRIORITY_TEXT = { 1: '高', 2: '中', 3: '低' };
  var PRIORITY_CLASS = { 1: 'gold', 2: 'accent', 3: '' };

  /* ---------------------------- 生命周期 ---------------------------- */

  function mount(container) {
    root = U.el('div', { class: 'page-inner' });
    container.appendChild(root);
    render();
    // 数据一变就重绘（项目里所有模块都是这个模式，简单可靠）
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
    root.appendChild(tabBar());
    if (tab === 'today') renderToday();
    else if (tab === 'week') renderWeek();
    else renderGoals();
    checkCoinReward();
  }

  /* ---------------------------- 分页切换 ---------------------------- */

  function tabBar() {
    var bar = U.el('div', { class: 'segmented', style: 'margin-bottom:16px' });
    [['today', '今日清单'], ['week', '本周计划'], ['goals', '长期目标']].forEach(function (it) {
      bar.appendChild(U.el('button', {
        text: it[1],
        'aria-selected': String(tab === it[0]),
        onclick: function () { tab = it[0]; render(); }
      }));
    });
    return bar;
  }

  /* ---------------------------- 今日清单 ---------------------------- */

  function renderToday() {
    var s = S.get();
    var today = U.todayISO();
    var list = s.tasks.filter(function (t) { return t.due === today; });
    // 之前几天没做完的任务也显示在今日（标记"已过期"），做完就自动消失
    var overdue = s.tasks.filter(function (t) {
      return t.due && t.due < today && !t.done;
    });
    var all = list.concat(overdue);
    var doneCount = all.filter(function (t) { return t.done; }).length;
    var pct = all.length ? Math.round((doneCount / all.length) * 100) : 0;

    var card = U.el('div', { class: 'card' });

    // 头部
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '今日清单' }),
      U.el('span', { class: 'hint', text: U.fmtDate(today) }),
      U.el('div', { class: 'spacer' }),
      U.el('button', {
        class: 'btn btn-sm btn-ghost',
        text: hideDone ? '显示已完成' : '隐藏已完成',
        onclick: function () { hideDone = !hideDone; render(); }
      })
    ]));

    // 进度
    card.appendChild(U.el('div', { class: 'progress-line' }, [
      U.el('div', { class: 'progress', style: 'flex:1' }, [
        U.el('i', { style: 'width:' + pct + '%' })
      ]),
      U.el('span', { class: 'pct', text: doneCount + ' / ' + all.length + ' · ' + pct + '%' })
    ]));

    // 录入区
    card.appendChild(addTaskForm('today'));
    card.appendChild(U.el('div', { style: 'height:12px' }));

    // 列表
    var visible = hideDone ? all.filter(function (t) { return !t.done; }) : all;
    if (!visible.length) {
      card.appendChild(emptyState('今天还没有安排', '在下面写一句要做的事，回车即可加入'));
    } else {
      var listBox = U.el('div', { class: 'task-list' });
      U.sortTasks(visible).forEach(function (t) {
        listBox.appendChild(taskRow(t, t.due < today && !t.done));
      });
      card.appendChild(listBox);
    }

    root.appendChild(card);
  }

  /* ---------------------------- 本周计划 ---------------------------- */

  function renderWeek() {
    var s = S.get();
    var monday = U.startOfWeek(U.todayISO());
    var days = [];
    for (var i = 0; i < 7; i++) days.push(U.addDays(monday, i));

    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '本周计划' }),
      U.el('span', { class: 'hint', text: U.fmtShort(days[0]) + ' — ' + U.fmtShort(days[6]) })
    ]));
    card.appendChild(addTaskForm('week'));
    card.appendChild(U.el('div', { style: 'height:16px' }));

    // 本周 = 同一份 tasks 里 due 落在本周七天的那些，和今日清单共用一个数据源
    var weekTasks = s.tasks.filter(function (t) {
      return t.due && t.due >= days[0] && t.due <= days[6];
    });
    var weekDone = weekTasks.filter(function (t) { return t.done; }).length;
    var weekPct = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0;

    card.appendChild(U.el('div', { class: 'progress-line', style: 'margin-bottom:14px' }, [
      U.el('div', { class: 'progress', style: 'flex:1' }, [
        U.el('i', { style: 'width:' + weekPct + '%' })
      ]),
      U.el('span', { class: 'pct', text: '本周 ' + weekDone + ' / ' + weekTasks.length + ' · ' + weekPct + '%' })
    ]));

    days.forEach(function (day) {
      var ofDay = weekTasks.filter(function (t) { return t.due === day; });
      var isToday = day === U.todayISO();
      var isPast = day < U.todayISO();

      var group = U.el('div', { style: 'margin-bottom:' + (ofDay.length ? '14px' : '8px') });
      // 空的日子只留一行标题，点一下就能把任务加到这天
      group.appendChild(U.el('div', {
        style: 'display:flex;align-items:center;gap:8px;margin-bottom:' + (ofDay.length ? '8px' : '0')
      }, [
        U.el('span', {
          text: U.weekdayCN(day),
          style: 'font-weight:600;color:' + (isToday ? 'var(--accent)' : (isPast ? 'var(--muted)' : 'var(--text)'))
        }),
        U.el('span', { class: 'hint', style: 'font-size:12px;color:var(--muted)', text: U.fmtShort(day) }),
        isToday ? U.el('span', { class: 'chip accent', text: '今天' }) : null,
        U.el('div', { style: 'flex:1;height:1px;background:var(--line)' }),
        ofDay.length ? null : U.el('button', {
          class: 'btn btn-sm btn-ghost', text: '+ 安排',
          onclick: function () {
            var input = root.querySelector('.form-row input[type=date]');
            if (input) { input.value = day; input.focus(); }
            var title = root.querySelector('.form-row input.grow');
            if (title) title.focus();
          }
        })
      ]));

      if (ofDay.length) {
        var box = U.el('div', { class: 'task-list' });
        U.sortTasks(ofDay).forEach(function (t) {
          box.appendChild(taskRow(t, !t.done && isPast));
        });
        group.appendChild(box);
      }
      card.appendChild(group);
    });

    root.appendChild(card);
  }

  /* ---------------------------- 长期目标 ---------------------------- */

  function renderGoals() {
    var s = S.get();
    var goals = s.goals || [];

    // 汇总
    var avg = goals.length
      ? Math.round(goals.reduce(function (sum, g) { return sum + (Number(g.progress) || 0); }, 0) / goals.length)
      : 0;
    var msTotal = 0, msDone = 0;
    goals.forEach(function (g) {
      (g.milestones || []).forEach(function (m) {
        msTotal++;
        if (m.done) msDone++;
      });
    });

    var stats = U.el('div', { class: 'stats', style: 'margin-bottom:16px' }, [
      stat('目标数', String(goals.length)),
      stat('平均进度', avg + '%', 'accent'),
      stat('里程碑', msDone + ' / ' + msTotal, 'gold')
    ]);
    root.appendChild(stats);

    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '长期目标' }),
      U.el('span', { class: 'hint', text: '拖动进度条即可更新' })
    ]));

    // 新增目标
    var titleInput = U.el('input', {
      class: 'input grow', placeholder: '目标名称，例如：通过英语六级', maxlength: '100',
      onkeydown: function (e) { if (e.key === 'Enter') submit(); }
    });
    var dueInput = U.el('input', { class: 'input', type: 'date', value: U.addDays(U.todayISO(), 90) });

    function submit() {
      var title = U.limit(titleInput.value, 100);
      if (!title) { titleInput.focus(); return; }
      S.update(function (st) {
        st.goals.unshift({
          id: U.uid('g'), title: title, progress: 0, due: dueInput.value || '',
          milestones: [], isDemo: false
        });
      });
      UI.toast('已添加目标', 'accent');
    }

    card.appendChild(U.el('div', { class: 'form-row form-row-goal', style: 'margin-bottom:16px' }, [
      titleInput, dueInput,
      U.el('button', { class: 'btn btn-primary', text: '添加', onclick: submit })
    ]));

    if (!goals.length) {
      card.appendChild(emptyState('还没有长期目标', '先写下你想在三个月内达成的一件事'));
    }

    goals.forEach(function (g) {
      card.appendChild(goalBlock(g));
    });

    root.appendChild(card);
  }

  function goalBlock(g) {
    var box = U.el('div', {
      style: 'padding:14px 0;border-top:1px solid rgba(216,224,220,.08)'
    });

    // 标题行
    box.appendChild(U.el('div', { style: 'display:flex;align-items:center;gap:10px;margin-bottom:8px' }, [
      U.el('div', { style: 'flex:1;min-width:0' }, [
        U.el('div', { text: g.title, style: 'font-weight:600' }),
        U.el('div', {
          text: (g.due ? '截止 ' + g.due : '无截止日期') + ' · ' + (g.milestones || []).filter(function (m) { return m.done; }).length +
            '/' + (g.milestones || []).length + ' 个里程碑',
          style: 'font-size:11px;color:var(--muted);margin-top:2px'
        })
      ]),
      U.el('span', { class: 'chip accent', text: (g.progress || 0) + '%' }),
      U.el('button', {
        class: 'btn btn-icon', 'aria-label': '删除目标', html: U.icon('trash', 15),
        onclick: function () {
          UI.confirm({ title: '删除目标', text: '「' + g.title + '」及其里程碑会一起删除。', danger: true, okText: '删除' })
            .then(function (ok) {
              if (!ok) return;
              S.update(function (st) { st.goals = st.goals.filter(function (x) { return x.id !== g.id; }); });
            });
        }
      })
    ]));

    // 进度条：拖动时只改本地显示，松手才写数据（避免重绘打断拖动）
    var pctLabel = U.el('span', { class: 'pct', text: (g.progress || 0) + '%' });
    var range = U.el('input', {
      class: 'goal-range', type: 'range', min: '0', max: '100', step: '5',
      value: String(g.progress || 0)
    });
    range.addEventListener('input', function () { pctLabel.textContent = range.value + '%'; });
    range.addEventListener('change', function () {
      S.update(function (st) {
        var target = st.goals.filter(function (x) { return x.id === g.id; })[0];
        if (target) target.progress = Number(range.value);
      });
    });

    box.appendChild(U.el('div', { class: 'progress-line', style: 'margin-bottom:10px' }, [
      range, pctLabel
    ]));

    // 里程碑
    var msBox = U.el('div');
    (g.milestones || []).forEach(function (m) {
      msBox.appendChild(U.el('div', { class: 'milestone ' + (m.done ? 'done' : '') }, [
        U.el('button', {
          class: 'task-check', 'aria-checked': String(!!m.done),
          html: m.done ? U.icon('check', 12) : '',
          onclick: function () {
            S.update(function (st) {
              var target = st.goals.filter(function (x) { return x.id === g.id; })[0];
              if (!target) return;
              var mm = target.milestones.filter(function (x) { return x.id === m.id; })[0];
              if (mm) mm.done = !mm.done;
            });
          }
        }),
        U.el('span', { text: m.title, style: 'flex:1' }),
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除里程碑', html: U.icon('trash', 13),
          onclick: function () {
            S.update(function (st) {
              var target = st.goals.filter(function (x) { return x.id === g.id; })[0];
              if (target) target.milestones = target.milestones.filter(function (x) { return x.id !== m.id; });
            });
          }
        })
      ]));
    });
    box.appendChild(msBox);

    box.appendChild(U.el('button', {
      class: 'btn btn-sm btn-ghost', text: '+ 添加里程碑', style: 'margin-top:6px',
      onclick: function () {
        UI.prompt({ title: '添加里程碑', placeholder: '例如：完成第一章习题', maxlength: 80 }).then(function (text) {
          if (!text) return;
          S.update(function (st) {
            var target = st.goals.filter(function (x) { return x.id === g.id; })[0];
            if (target) target.milestones.push({ id: U.uid('m'), title: text, done: false });
          });
        });
      }
    }));

    return box;
  }

  /* ---------------------------- 任务：表单与行 ---------------------------- */

  // mode: 'today' | 'week'
  // 今日清单里加的一定是今天，所以不显示日期框；本周计划里加的要选周几，默认今天
  function addTaskForm(mode) {
    var titleInput = U.el('input', {
      class: 'input grow', placeholder: '要做什么？回车即可添加', maxlength: '200',
      onkeydown: function (e) { if (e.key === 'Enter') submit(); }
    });

    var catSelect = U.el('select', { class: 'select', style: 'width:110px' });
    PP.state.TASK_CATEGORIES.forEach(function (c) {
      catSelect.appendChild(U.el('option', { value: c, text: c }));
    });

    var prioSelect = U.el('select', { class: 'select', style: 'width:96px' }, [
      U.el('option', { value: '1', text: '高优先级' }),
      U.el('option', { value: '2', text: '中优先级', selected: 'selected' }),
      U.el('option', { value: '3', text: '低优先级' })
    ]);

    var dueInput = mode === 'week' ? U.el('input', {
      class: 'input', type: 'date', style: 'width:150px', value: U.todayISO()
    }) : null;

    var estInput = U.el('input', {
      class: 'input', type: 'number', min: '0', step: '5', placeholder: '分钟',
      style: 'width:84px', value: '30'
    });

    function submit() {
      var title = U.limit(titleInput.value, 200);
      if (!title) { titleInput.focus(); return; }
      var due = dueInput && dueInput.value ? dueInput.value : U.todayISO();
      S.update(function (st) {
        st.tasks.unshift({
          id: U.uid('t'),
          title: title,
          category: catSelect.value,
          priority: Number(prioSelect.value),
          due: due,
          estimate: Number(estInput.value) || 0,
          done: false,
          createdAt: U.nowISO(),
          doneAt: null,
          source: 'manual',
          isDemo: false
        });
      });
      titleInput.value = '';
      titleInput.focus();
    }

    var children = [titleInput, catSelect, prioSelect];
    if (dueInput) children.push(dueInput);
    children.push(estInput);
    children.push(U.el('button', { class: 'btn btn-primary', text: '添加', onclick: submit }));
    return U.el('div', { class: 'form-row' }, children);
  }

  // legacy：是否"遗留任务"（截止日早于今天还没做完）在元信息里提示
  function taskRow(t, isOverdue) {
    var check = U.el('button', {
      class: 'task-check',
      'aria-checked': String(!!t.done),
      'aria-label': t.done ? '标记为未完成' : '标记为完成',
      html: t.done ? U.icon('check', 12) : '',
      onclick: function () { toggleTask(t.id); }
    });

    var meta = U.el('div', { class: 'task-meta' }, [
      U.el('span', { class: 'chip', text: t.category || '其他' }),
      U.el('span', { class: 'chip ' + (PRIORITY_CLASS[t.priority] || ''), text: (PRIORITY_TEXT[t.priority] || '中') + '优先级' }),
      t.due ? U.el('span', { class: 'chip', text: t.due === U.todayISO() ? '今天' : U.fmtShort(t.due) }) : null,
      t.estimate ? U.el('span', { class: 'chip', text: t.estimate + ' 分钟' }) : null,
      isOverdue ? U.el('span', { class: 'chip danger', text: '已过期' }) : null
    ]);

    return U.el('div', { class: 'task ' + (t.done ? 'done' : '') }, [
      check,
      U.el('div', { class: 'task-body' }, [
        U.el('div', { class: 'task-title', text: t.title }),
        meta
      ]),
      U.el('div', { class: 'task-actions' }, [
        U.el('button', {
          class: 'btn btn-icon', 'aria-label': '删除任务', html: U.icon('trash', 15),
          onclick: function () {
            UI.confirm({ title: '删除任务', text: '确定删除「' + t.title + '」？', danger: true, okText: '删除' })
              .then(function (ok) {
                if (!ok) return;
                S.update(function (st) {
                  st.tasks = st.tasks.filter(function (x) { return x.id !== t.id; });
                });
              });
          }
        })
      ])
    ]);
  }

  function toggleTask(id) {
    var before = S.get();
    var wasAllDone = isTodayAllDone(before);

    S.update(function (st) {
      var t = st.tasks.filter(function (x) { return x.id === id; })[0];
      if (!t) return;
      t.done = !t.done;
      t.doneAt = t.done ? U.nowISO() : null;
    });

    // 刚把今天最后一件做完 → 金币奖励
    if (!wasAllDone && isTodayAllDone(S.get())) rewardCoin();
  }

  function isTodayAllDone(s) {
    var today = U.todayISO();
    var list = s.tasks.filter(function (t) { return t.due === today; });
    return list.length > 0 && list.every(function (t) { return t.done; });
  }

  // 记录"今天已经领过金币"，避免重复触发
  function checkCoinReward() {
    var s = S.get();
    if (!isTodayAllDone(s)) return;
    if (s.ui.coinDate === U.todayISO()) return;
    S.update(function (st) { st.ui.coinDate = U.todayISO(); });
    rewardCoin();
  }

  function rewardCoin() {
    var node = U.el('div', { class: 'coin-burst', text: '🪙' });
    document.body.appendChild(node);
    setTimeout(function () { node.remove(); }, 1200);
    UI.toast('今日任务全部完成，金币 +1', 'gold');
  }

  /* ---------------------------- 小工具 ---------------------------- */

  function stat(label, value, color) {
    return U.el('div', { class: 'stat' }, [
      U.el('div', { class: 'k', text: label }),
      U.el('div', { class: 'v ' + (color || ''), text: value })
    ]);
  }

  function emptyState(title, hint) {
    return U.el('div', { class: 'empty' }, [
      U.el('strong', { text: title }),
      U.el('span', { text: hint })
    ]);
  }

  return { mount: mount, unmount: unmount };
})();
