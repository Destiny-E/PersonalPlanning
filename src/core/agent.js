/* ==========================================================================
   agent.js —— 四个 AI 落点的"大脑"
   固定套路：准备上下文 → 让模型吐 JSON → 校验/清洗 → 变成提案 → 用户确认 → 落地
   这里只负责"想"和"写库"，界面在 ai/panel.js 和各模块里
   ========================================================================== */

window.PP = window.PP || {};

PP.agent = (function () {
  var U = PP.utils;
  var S = PP.store;
  var AI = PP.ai;
  var ST = PP.stats;

  var TASK_CATEGORIES = ['学习', '工作', '生活', '健康', '社交', '其他'];
  var LEDGER_CATEGORIES = ['餐饮', '交通', '购物', '娱乐', '住房', '教育', '医疗', '通讯', '人情', '工资', '理财', '其他'];

  function clamp(n, lo, hi, dflt) {
    var v = Number(n);
    if (!isFinite(v)) return dflt;
    return Math.min(hi, Math.max(lo, v));
  }

  function txt(v, max) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function isoDate(v, fallback) {
    var s = String(v || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
  }

  function oneOf(v, list, dflt) {
    return list.indexOf(v) >= 0 ? v : dflt;
  }

  /* ==========================================================================
     一、输入即安排（A）
     ========================================================================== */

  var PLAN_SYSTEM =
    '你是一个个人计划助手，负责把用户随口说的一句话，变成可以执行的任务。\n' +
    '只输出 JSON，格式：{"tasks":[{"title":"任务标题","category":"学习|工作|生活|健康|社交|其他",' +
    '"priority":1,"due":"YYYY-MM-DD","estimate":60}],"reply":"一句自然的回话"}\n' +
    '规则：\n' +
    '1. 一句话里有多件事就拆成多条任务；只有一件就只给一条。\n' +
    '2. priority 只能是 1（重要且急）、2（一般）、3（不急）；用户说"重要/必须/急/ddl"给 1。\n' +
    '3. due 是截止日期，用 YYYY-MM-DD。用户说"今天/明天/后天/下周三/月底"，都换算成具体日期。\n' +
    '4. estimate 是预计分钟数，用户没说就按事情大小估一个（30/60/120 这种）。\n' +
    '5. title 用动词开头、不超过 20 字，不要带日期和优先级（那些有单独字段）。\n' +
    '6. 如果这句话根本不是任务（比如只是打招呼），tasks 给空数组，reply 正常回话。\n' +
    '7. reply 不超过 40 字，用中文，不要重复任务清单。';

  function plan(text) {
    var ctx = ST.miniContext();
    var user =
      '今天是 ' + ctx.today + '（' + ctx.weekday + '）。\n' +
      '今天已有 ' + ctx.todayTaskCount + ' 个任务，完成 ' + ctx.todayDoneCount + ' 个。\n' +
      '最近要做的：' + JSON.stringify(ctx.upcoming) + '\n' +
      '长期目标：' + JSON.stringify(ctx.goals) + '\n\n' +
      '用户说：' + text;

    return AI.chatJSON([
      { role: 'system', content: PLAN_SYSTEM },
      { role: 'user', content: user }
    ], { temperature: 0.2 }).then(function (data) {
      var today = U.todayISO();
      var tasks = (data.tasks || []).slice(0, 8).map(function (t) {
        return {
          type: 'add_task',
          title: txt(t.title, 40) || '未命名任务',
          category: oneOf(t.category, TASK_CATEGORIES, '其他'),
          priority: clamp(t.priority, 1, 3, 2),
          due: isoDate(t.due, today),
          estimate: clamp(t.estimate, 0, 1440, 30)
        };
      }).filter(function (t) { return t.title; });

      return { reply: txt(data.reply, 80) || (tasks.length ? '整理好了，确认一下？' : '这句话里没听出要做的事。'), actions: tasks };
    });
  }

  /* ==========================================================================
     二、数据教练（B）
     ========================================================================== */

  var COACH_SYSTEM =
    '你是一个克制的个人数据教练。用户记录了自己的任务、记账、运动、心情、习惯、读书。\n' +
    '你要从数据里找出"看得见的规律"，而不是泛泛给建议。\n' +
    '只输出 JSON：\n' +
    '{"overview":"两三句话总结这段时间的状态",' +
    '"insights":[{"title":"洞察标题","evidence":"具体数字证据","suggestion":"可执行建议","confidence":0.7}],' +
    '"actions":[{"type":"add_task|add_habit|add_memo","...":"同对应类型字段"}]}\n' +
    '规则：\n' +
    '1. insights 给 2–3 条，必须引用输入里的真实数字（比如"睡眠<6h 的 3 天，精力均值 3.2"）。\n' +
    '2. 没有数据支撑的话不要说；数据太少就直说"记录还少，先记一周"。\n' +
    '3. confidence 是 0–1 的小数，代表你对这条洞察的把握。\n' +
    '4. actions 最多 2 条，只在真的有用时给；没有就给空数组。\n' +
    '5. 语气像一个了解你的朋友，不说教，不用"您"。';

  function coach(range) {
    var snap = ST.snapshot(range || 7);
    var s = S.get();
    // 把"已经有的东西"告诉模型，免得它建议一个你已经建过的习惯
    var existing = {
      habits: s.habits.map(function (h) { return h.name; }),
      openTasks: s.tasks.filter(function (t) { return !t.done; }).slice(-12).map(function (t) { return t.title; })
    };
    return AI.chatJSON([
      { role: 'system', content: COACH_SYSTEM },
      {
        role: 'user',
        content: '这是近 ' + snap.range + ' 天的数据：\n' + JSON.stringify(snap) +
          '\n\n用户已经有的习惯：' + JSON.stringify(existing.habits) +
          '\n还没做完的任务：' + JSON.stringify(existing.openTasks) +
          '\n（建议不要重复已有的习惯或任务）'
      }
    ], { temperature: 0.4 }).then(function (data) {
      var insights = (data.insights || []).slice(0, 4).map(function (it) {
        return {
          title: txt(it.title, 60) || '洞察',
          evidence: txt(it.evidence, 160),
          suggestion: txt(it.suggestion, 120),
          confidence: clamp(it.confidence, 0, 1, 0.5)
        };
      });
      return {
        overview: txt(data.overview, 220),
        insights: insights,
        actions: normalizeActions(data.actions)
      };
    });
  }

  /* ==========================================================================
     三、读书推荐（C）
     ========================================================================== */

  var BOOK_SYSTEM =
    '你是一个懂行的读书顾问。根据用户书架（在读、读完、评分、短评），推荐 3 本他可能喜欢的书。\n' +
    '只输出 JSON：{"books":[{"title":"书名","author":"作者","reason":"为什么推荐给他（要引用他读过的书或评分）","tags":["标签1","标签2"]}]}\n' +
    '规则：不要推荐他书架上已有的书；不要推荐同一本书的重复版本；reason 每条 40 字以内，说人话，不要营销腔。';

  function books() {
    var snap = ST.snapshot(7);
    return AI.chatJSON([
      { role: 'system', content: BOOK_SYSTEM },
      { role: 'user', content: '我的书架：' + JSON.stringify(snap.books) + '\n我今年想读 ' + (snap.books.goal - snap.books.doneCount) + ' 本。' }
    ], { temperature: 0.7 }).then(function (data) {
      return (data.books || []).slice(0, 3).map(function (b) {
        return {
          type: 'add_book',
          title: txt(b.title, 60),
          author: txt(b.author, 40),
          reason: txt(b.reason, 80),
          tags: (b.tags || []).slice(0, 3).map(function (t) { return txt(t, 10); }),
          status: 'want'
        };
      }).filter(function (b) { return b.title; });
    });
  }

  /* ==========================================================================
     四、旅行行程（D）
     ========================================================================== */

  var TRIP_SYSTEM =
    '你是一个务实的旅行规划助手。根据目的地、日期、人数、预算、偏好，排一份能直接用的行程。\n' +
    '只输出 JSON：\n' +
    '{"days":[{"day":1,"date":"YYYY-MM-DD","items":[{"slot":"上午","text":"做什么"}]}],' +
    '"packing":["要带的东西"],' +
    '"budget":{"total":2400,"breakdown":{"交通":800,"住宿":900,"餐饮":500,"门票":200}},' +
    '"notes":["需要注意的事"]}\n' +
    '规则：\n' +
    '1. 天数必须和日期区间一致，每天 3–4 个安排（上午/下午/晚上）。\n' +
    '2. 行程要具体到地点和顺序，不要写"自由活动"这种废话；同一天别把城市两头排在一起。\n' +
    '3. packing 给 6–10 条，结合目的地和季节。\n' +
    '4. budget 的总分项加起来要接近 total，不能超出用户预算太多。\n' +
    '5. notes 给 1–3 条真实有用的提醒（预约、闭馆日、交通）。';

  function trip(t) {
    var days = Math.max(1, Math.min(15, Math.round((U.parseDate(t.end) - U.parseDate(t.start)) / 86400000) + 1));
    var user = JSON.stringify({
      destination: t.destination,
      start: t.start,
      end: t.end,
      days: days,
      people: t.people,
      budget: t.budget,
      prefs: t.prefs || []
    });
    return AI.chatJSON([
      { role: 'system', content: TRIP_SYSTEM },
      { role: 'user', content: user }
    ], { temperature: 0.6, maxTokens: 1600 }).then(function (data) {
      var out = {
        days: (data.days || []).slice(0, days).map(function (d, i) {
          return {
            day: i + 1,
            date: isoDate(d.date, U.addDays(t.start, i)),
            items: (d.items || []).slice(0, 6).map(function (it) {
              return { slot: oneOf(it.slot, ['上午', '下午', '晚上'], '上午'), text: txt(it.text, 60) };
            }).filter(function (it) { return it.text; })
          };
        }),
        packing: (data.packing || []).slice(0, 12).map(function (p) { return txt(p, 20); }).filter(Boolean),
        budget: {
          total: clamp(data.budget && data.budget.total, 0, 1000000, t.budget || 0),
          breakdown: {}
        },
        notes: (data.notes || []).slice(0, 3).map(function (n) { return txt(n, 80); })
      };
      var bd = (data.budget && data.budget.breakdown) || {};
      Object.keys(bd).slice(0, 6).forEach(function (k) {
        out.budget.breakdown[txt(k, 8)] = clamp(bd[k], 0, 1000000, 0);
      });
      return out;
    });
  }

  /* ==========================================================================
     五、提案清洗 + 落地
     ========================================================================== */

  function normalizeActions(list) {
    return (list || []).slice(0, 6).map(function (a) {
      if (!a || !a.type) return null;
      var today = U.todayISO();
      switch (a.type) {
        case 'add_task':
          return {
            type: 'add_task',
            title: txt(a.title, 40),
            category: oneOf(a.category, TASK_CATEGORIES, '其他'),
            priority: clamp(a.priority, 1, 3, 2),
            due: isoDate(a.due, today),
            estimate: clamp(a.estimate, 0, 1440, 30)
          };
        case 'add_habit':
          return {
            type: 'add_habit',
            name: txt(a.name, 30),
            emoji: txt(a.emoji, 4) || '✅'
          };
        case 'add_memo':
          return {
            type: 'add_memo',
            tab: oneOf(a.tab, ['study', 'life'], 'life'),
            content: txt(a.content || a.text, 500),
            tags: (a.tags || []).slice(0, 5).map(function (t) { return txt(t, 10); })
          };
        case 'add_idea':
          return {
            type: 'add_idea',
            text: txt(a.text || a.content, 200),
            tags: (a.tags || []).slice(0, 5).map(function (t) { return txt(t, 10); })
          };
        default:
          return null;   // 未知类型直接丢弃（设计文档 §4.4）
      }
    }).filter(function (a) {
      if (!a) return false;
      if (a.type === 'add_task') return !!a.title;
      if (a.type === 'add_habit') return !!a.name;
      if (a.type === 'add_memo') return !!a.content;
      if (a.type === 'add_idea') return !!a.text;
      return false;
    });
  }

  // 提案卡片上显示的那句话
  function describe(a) {
    switch (a.type) {
      case 'add_task':
        return {
          icon: 'plan',
          title: a.title,
          meta: a.category + ' · ' + ['', '高', '中', '低'][a.priority] + '优先级 · ' +
            (a.due === U.todayISO() ? '今天' : U.fmtShort(a.due)) + ' · ' + a.estimate + ' 分钟'
        };
      case 'add_habit':
        return { icon: 'habit', title: a.name, meta: '新习惯 · 每天' };
      case 'add_memo':
        return { icon: 'memo', title: a.content, meta: (a.tab === 'study' ? '学习' : '生活') + '备忘' + (a.tags.length ? ' · #' + a.tags.join(' #') : '') };
      case 'add_idea':
        return { icon: 'idea', title: a.text, meta: '收进闪念' + (a.tags.length ? ' · #' + a.tags.join(' #') : '') };
      case 'add_book':
        return { icon: 'books', title: a.title + (a.author ? ' · ' + a.author : ''), meta: a.reason || '加入想读' };
      default:
        return { icon: 'plus', title: '未知操作', meta: '' };
    }
  }

  // 真正写库。返回写了几条（重复的会跳过）
  function apply(actions) {
    var n = 0;
    S.update(function (st) {
      actions.forEach(function (a) {
        switch (a.type) {
          case 'add_task':
            if (st.tasks.some(function (t) { return t.title === a.title && t.due === a.due; })) break;
            st.tasks.push({
              id: U.uid('t'), title: a.title, category: a.category, priority: a.priority,
              due: a.due, estimate: a.estimate, done: false,
              createdAt: U.nowISO(), isDemo: false, fromAI: true
            });
            n++;
            break;
          case 'add_habit':
            if (st.habits.some(function (h) { return h.name === a.name; })) break;
            st.habits.push({
              id: U.uid('h'), name: a.name, emoji: a.emoji, freq: 'daily',
              records: {}, createdAt: U.nowISO(), isDemo: false, fromAI: true
            });
            n++;
            break;
          case 'add_memo':
            st.memos.push({
              id: U.uid('m'), tab: a.tab, content: a.content, tags: a.tags,
              createdAt: U.nowISO(), isDemo: false, fromAI: true
            });
            n++;
            break;
          case 'add_idea':
            st.ideas.push({
              id: U.uid('i'), kind: 'flash', text: a.text, tags: a.tags,
              createdAt: U.nowISO(), isDemo: false, fromAI: true
            });
            n++;
            break;
          case 'add_book':
            if (!st.books.some(function (b) { return b.title === a.title; })) {
              st.books.push({
                id: U.uid('b'), title: a.title, author: a.author, status: 'want',
                rating: null, comment: a.reason || '', tags: a.tags || [],
                startedAt: null, finishedAt: null,
                createdAt: U.nowISO(), isDemo: false, fromAI: true
              });
              n++;
            }
            break;
        }
      });
      st.aiHistory = st.aiHistory || [];
      st.aiHistory.push({ at: U.nowISO(), count: n, types: actions.map(function (a) { return a.type; }) });
      if (st.aiHistory.length > 50) st.aiHistory = st.aiHistory.slice(-50);
    });
    return n;
  }

  return {
    plan: plan,
    coach: coach,
    books: books,
    trip: trip,
    apply: apply,
    describe: describe,
    normalizeActions: normalizeActions,
    TASK_CATEGORIES: TASK_CATEGORIES,
    LEDGER_CATEGORIES: LEDGER_CATEGORIES
  };
})();
