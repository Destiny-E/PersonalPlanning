/* ==========================================================================
   state.js —— 初始数据与示例数据
   说明：首次打开时会生成一份"示例数据"，用来让界面不空；所有示例都带 isDemo:true，
        用户可以在设置里一键清掉示例，不影响自己的真实记录。
   ========================================================================== */

window.PP = window.PP || {};

PP.state = (function () {
  var U = PP.utils;

  // 记账 12 分类（设计文档 §5.2：原稿只列了 9 个，这里补足）
  var CATEGORIES = ['餐饮', '交通', '购物', '娱乐', '住房', '教育', '医疗', '通讯', '人情', '工资', '理财', '其他'];
  // 任务分类
  var TASK_CATEGORIES = ['学习', '工作', '生活', '健康', '社交', '其他'];

  // 每个分类一个固定颜色，饼图与列表圆点共用，保证颜色一致
  var CATEGORY_COLORS = {
    '餐饮': '#4CAF7D', '交通': '#5B9BD5', '购物': '#E0A458', '娱乐': '#C77DFF',
    '住房': '#7A8A83', '教育': '#4DD0C1', '医疗': '#D96C6C', '通讯': '#8FA6C9',
    '人情': '#E08A9B', '工资': '#6FD3A2', '理财': '#B8C46A', '其他': '#96A39C'
  };

  function emptyState() {
    return {
      meta: {
        version: 1,
        createdAt: U.nowISO(),
        updatedAt: U.nowISO()
      },
      settings: {
        theme: 'ink-forest',
        simpleMode: true,
        fontSize: 'compact',
        ai: {
          provider: 'deepseek',
          baseURL: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          rememberKey: false,
          autoWriteNew: false,
          useProxy: false
        }
      },
      // 业务数据
      tasks: [],
      goals: [],
      ledger: [],
      sports: [],
      moods: [],
      books: [],
      travel: [],
      memos: [],
      ideas: [],
      habits: [],
      aiHistory: [],
      // 界面记忆
      ui: { activeTab: 'plan', demoLoaded: false }
    };
  }

  // ---------------------------- 示例数据 ----------------------------
  function demoData() {
    var today = U.todayISO();
    var d = function (offset) { return U.addDays(today, offset); };
    // 示例账目要落在"本月"里：月初打开时，往前推几天会跨到上个月，这里夹一下
    var monthStart = U.monthKey(today) + '-01';
    var dm = function (offset) {
      var x = d(offset);
      return x < monthStart ? monthStart : x;
    };
    var mk = function (offset, title, cat, prio, done, estimate) {
      return {
        id: U.uid('t'),
        title: title,
        scope: 'today',
        category: cat,
        priority: prio,
        due: d(offset),
        estimate: estimate || 30,
        done: !!done,
        createdAt: U.nowISO(),
        doneAt: done ? U.nowISO() : null,
        source: 'manual',
        isDemo: true
      };
    };

    return {
      tasks: [
        mk(0, '复习线性代数第三章', '学习', 1, false, 60),
        mk(0, '把个人规划 Agent 的界面骨架搭起来', '学习', 1, true, 90),
        mk(0, '跑步 30 分钟', '健康', 2, false, 30),
        mk(0, '整理这周的课堂笔记', '学习', 3, false, 20),
        {
          id: U.uid('t'), title: '读完《深度学习入门》第 2 章', scope: 'week',
          category: '学习', priority: 2, due: d(2), estimate: 45,
          done: false, createdAt: U.nowISO(), doneAt: null, source: 'manual', isDemo: true
        },
        {
          id: U.uid('t'), title: '给家里打个电话', scope: 'week',
          category: '社交', priority: 3, due: d(4), estimate: 15,
          done: false, createdAt: U.nowISO(), doneAt: null, source: 'manual', isDemo: true
        }
      ],
      goals: [
        {
          id: U.uid('g'), title: '本学期绩点进前 20%', progress: 40, due: '2027-01-15', isDemo: true,
          milestones: [
            { id: U.uid('m'), title: '期中考试不低于 85', done: true },
            { id: U.uid('m'), title: '每周复盘一次错题', done: false },
            { id: U.uid('m'), title: '期末前两周开始集中复习', done: false }
          ]
        },
        {
          id: U.uid('g'), title: '跑完一次 10 公里', progress: 15, due: '2027-03-01', isDemo: true,
          milestones: [
            { id: U.uid('m'), title: '连续两周每周跑 3 次', done: false },
            { id: U.uid('m'), title: '单次跑到 5 公里', done: true }
          ]
        }
      ],
      ledger: [
        { id: U.uid('l'), type: 'expense', category: '餐饮', amount: 18.5, note: '午饭', date: today, createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'expense', category: '交通', amount: 4, note: '地铁', date: today, createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'expense', category: '餐饮', amount: 12, note: '早餐+咖啡', date: dm(-1), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'expense', category: '购物', amount: 129, note: '一双跑鞋', date: dm(-2), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'expense', category: '教育', amount: 68, note: '专业书两本', date: dm(-3), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'expense', category: '娱乐', amount: 45, note: '电影票', date: dm(-4), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'income', category: '工资', amount: 300, note: '家教兼职', date: dm(-5), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('l'), type: 'income', category: '理财', amount: 6.2, note: '零钱通收益', date: dm(-6), createdAt: U.nowISO(), isDemo: true }
      ]
    };
  }

  // 新用户首次进入：空数据 + 示例数据
  function createWithDemo() {
    var s = emptyState();
    var demo = demoData();
    Object.keys(demo).forEach(function (k) { s[k] = demo[k]; });
    s.ui.demoLoaded = true;
    return s;
  }

  return {
    emptyState: emptyState,
    createWithDemo: createWithDemo,
    demoData: demoData,
    CATEGORIES: CATEGORIES,
    TASK_CATEGORIES: TASK_CATEGORIES,
    CATEGORY_COLORS: CATEGORY_COLORS
  };
})();
