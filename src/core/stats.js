/* ==========================================================================
   stats.js —— 把九个模块的数据压成一份"小抄"，给 AI 当上下文用
   原则：只给数字和短文本，别把整份日记塞进去（又贵又没用，还容易跑题）
   ========================================================================== */

window.PP = window.PP || {};

PP.stats = (function () {
  var U = PP.utils;
  var S = PP.store;

  function inRange(date, from, to) {
    return date && date >= from && date <= to;
  }

  // 近 n 天（含今天）的日期键
  function lastDays(n) {
    var out = [];
    var today = U.todayISO();
    for (var i = n - 1; i >= 0; i--) out.push(U.addDays(today, -i));
    return out;
  }

  function sum(list, key) {
    return list.reduce(function (a, x) { return a + (Number(x[key]) || 0); }, 0);
  }

  /* ---------------------------- 分模块统计 ---------------------------- */

  function taskStats(s, days) {
    var from = days[0], to = days[days.length - 1];
    var list = s.tasks.filter(function (t) { return inRange(t.due, from, to); });
    var done = list.filter(function (t) { return t.done; });
    var today = U.todayISO();
    var overdue = s.tasks.filter(function (t) { return !t.done && t.due && t.due < today; });
    return {
      range: list.length,
      done: done.length,
      rate: list.length ? Math.round(done.length / list.length * 100) : null,
      overdue: overdue.length,
      overdueTitles: overdue.slice(0, 5).map(function (t) { return t.title; })
    };
  }

  function ledgerStats(s, days) {
    var from = days[0], to = days[days.length - 1];
    var list = s.ledger.filter(function (r) { return inRange(r.date, from, to); });
    var expense = list.filter(function (r) { return r.type === 'expense'; });
    var income = list.filter(function (r) { return r.type === 'income'; });
    var byCat = {};
    expense.forEach(function (r) {
      byCat[r.category] = (byCat[r.category] || 0) + (Number(r.amount) || 0);
    });
    var top = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; }).slice(0, 4)
      .map(function (k) { return { cat: k, amount: Math.round(byCat[k]) }; });
    return {
      expense: Math.round(sum(expense, 'amount')),
      income: Math.round(sum(income, 'amount')),
      topCategories: top
    };
  }

  function sportStats(s, days) {
    var list = s.sports.filter(function (r) { return inRange(r.date, days[0], days[days.length - 1]); });
    return {
      times: list.length,
      minutes: sum(list, 'minutes'),
      detail: list.slice(-6).map(function (r) { return r.date.slice(5) + ' ' + r.sport + r.minutes + '分'; })
    };
  }

  function moodStats(s, days) {
    var list = s.moods.filter(function (m) { return inRange(m.date, days[0], days[days.length - 1]); });
    if (!list.length) return { count: 0 };
    var sleep = list.filter(function (m) { return m.sleep; });
    var energy = list.filter(function (m) { return m.energy; });
    var dist = {};
    list.forEach(function (m) { dist[m.mood] = (dist[m.mood] || 0) + 1; });
    // 睡不够 6 小时的那几天，第二天精力多少
    var lowSleep = list.filter(function (m) { return Number(m.sleep) > 0 && Number(m.sleep) < 6; });
    var goodSleep = list.filter(function (m) { return Number(m.sleep) >= 6; });
    var avgE = function (arr) {
      var v = arr.filter(function (m) { return m.energy; });
      return v.length ? +(v.reduce(function (a, m) { return a + Number(m.energy); }, 0) / v.length).toFixed(1) : null;
    };
    return {
      count: list.length,
      avgSleep: sleep.length ? +(sum(sleep, 'sleep') / sleep.length).toFixed(1) : null,
      avgEnergy: energy.length ? +(sum(energy, 'energy') / energy.length).toFixed(1) : null,
      moodDist: dist,
      lowSleepDays: lowSleep.length,
      energyLowSleep: avgE(lowSleep),
      energyGoodSleep: avgE(goodSleep)
    };
  }

  function habitStats(s, days) {
    return s.habits.map(function (h) {
      var rec = h.records || {};
      var hit = days.filter(function (d) { return rec[d]; }).length;
      var cur = 0;
      var today = U.todayISO();
      var cursor = rec[today] ? today : U.addDays(today, -1);
      while (rec[cursor] && cur < 400) { cur++; cursor = U.addDays(cursor, -1); }
      return { name: h.name, hitDays: hit, streak: cur };
    });
  }

  function bookStats(s) {
    var reading = s.books.filter(function (b) { return b.status === 'reading'; });
    var done = s.books.filter(function (b) { return b.status === 'done'; });
    var rated = done.filter(function (b) { return b.rating; });
    return {
      reading: reading.map(function (b) { return { title: b.title, author: b.author }; }),
      readingCount: reading.length,
      doneCount: done.length,
      recentDone: done.slice(-4).map(function (b) {
        return { title: b.title, author: b.author, rating: b.rating || null, comment: b.comment || '' };
      }),
      avgRating: rated.length
        ? +(rated.reduce(function (a, b) { return a + Number(b.rating); }, 0) / rated.length).toFixed(1)
        : null,
      goal: s.settings.bookGoal || 24
    };
  }

  /* ---------------------------- 对外 ---------------------------- */

  // days=7 或 30
  function snapshot(range) {
    var s = S.get();
    var days = lastDays(range || 7);
    return {
      today: U.todayISO(),
      weekday: U.weekdayCN(U.todayISO()),
      range: range || 7,
      tasks: taskStats(s, days),
      ledger: ledgerStats(s, days),
      sport: sportStats(s, days),
      mood: moodStats(s, days),
      habits: habitStats(s, days),
      books: bookStats(s),
      goals: s.goals.map(function (g) {
        return { name: g.name, progress: g.progress, deadline: g.deadline };
      })
    };
  }

  // 一句话摘要，给"输入即安排"当背景（不用太大）
  function miniContext() {
    var s = S.get();
    var today = U.todayISO();
    var todayTasks = s.tasks.filter(function (t) { return t.due === today; });
    return {
      today: today,
      weekday: U.weekdayCN(today),
      todayTaskCount: todayTasks.length,
      todayDoneCount: todayTasks.filter(function (t) { return t.done; }).length,
      upcoming: s.tasks
        .filter(function (t) { return !t.done && t.due && t.due >= today; })
        .sort(function (a, b) { return a.due < b.due ? -1 : 1; })
        .slice(0, 6)
        .map(function (t) { return { title: t.title, due: t.due, priority: t.priority }; }),
      goals: s.goals.slice(0, 4).map(function (g) { return { name: g.name, deadline: g.deadline, progress: g.progress }; }),
      taskCategories: PP.state.TASK_CATEGORIES || []
    };
  }

  return {
    snapshot: snapshot,
    miniContext: miniContext,
    lastDays: lastDays
  };
})();
