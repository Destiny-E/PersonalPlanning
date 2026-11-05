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
        // 与 store.js 的 migrate 对齐：migrate 把数据升到 2，
        // 全新用户直接拿到 2，避免"首开是 1、刷新后才变 2"的怪状态
        version: 2,
        createdAt: U.nowISO(),
        updatedAt: U.nowISO()
      },
      settings: {
        theme: 'ink-forest',
        simpleMode: true,
        fontSize: 'compact',
        bookGoal: 24,   // 年度读书目标，读书页可以改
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
          id: U.uid('t'), title: '读完《深度学习入门》第 2 章',
          category: '学习', priority: 2, due: d(2), estimate: 45,
          done: false, createdAt: U.nowISO(), doneAt: null, source: 'manual', isDemo: true
        },
        {
          id: U.uid('t'), title: '给家里打个电话',
          category: '社交', priority: 3, due: d(3), estimate: 15,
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
      ],

      // ---- 运动：最近一周记了 5 次，留两天空着，这样连续天数不会太夸张 ----
      sports: [
        { id: U.uid('s'), sport: '跑步', minutes: 30, date: today, createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('s'), sport: '散步', minutes: 40, date: d(-1), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('s'), sport: '帕梅拉', minutes: 25, date: d(-2), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('s'), sport: '羽毛球', minutes: 60, date: d(-4), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('s'), sport: '跑步', minutes: 35, date: d(-5), createdAt: U.nowISO(), isDemo: true }
      ],

      // ---- 心情：最近 7 天，缺一天，用来演示折线断点 ----
      moods: [
        { id: U.uid('m'), date: today, mood: 'happy', sleep: 7.5, energy: 8, text: '大作业的数据结构想清楚了，晚上效率很高。', createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('m'), date: d(-1), mood: 'calm', sleep: 6.5, energy: 6, text: '普通的一天，上课、写代码、跑步。', createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('m'), date: d(-2), mood: 'tired', sleep: 5.5, energy: 4, text: '熬夜改 bug，第二天有点晕。', createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('m'), date: d(-3), mood: 'satisfied', sleep: 8, energy: 7, text: '把记账和计划两个页面连起来了，很有成就感。', createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('m'), date: d(-5), mood: 'irritable', sleep: 6, energy: 3, text: '排队半小时，有点烦。', createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('m'), date: d(-6), mood: 'happy', sleep: 8.5, energy: 9, text: '和室友去吃了顿好的。', createdAt: U.nowISO(), isDemo: true }
      ],

      // ---- 读书：一本读完、一本在读、一本想读 ----
      books: [
        {
          id: U.uid('b'), title: '深度学习入门', author: '斋藤康毅', status: 'reading',
          startDate: d(-12), endDate: '', minutes: 260, rating: 0, review: '',
          addedBy: 'manual', isDemo: true
        },
        {
          id: U.uid('b'), title: '人类简史', author: '尤瓦尔·赫拉利', status: 'done',
          startDate: d(-40), endDate: d(-8), minutes: 620, rating: 9, review: '前几章关于认知革命的部分最有启发。',
          addedBy: 'manual', isDemo: true
        },
        {
          id: U.uid('b'), title: '代码整洁之道', author: 'Robert C. Martin', status: 'wish',
          startDate: '', endDate: '', minutes: 0, rating: 0, review: '',
          addedBy: 'manual', isDemo: true
        }
      ],

      // ---- 旅行：一个进行中的计划，打包清单和行程都给几条 ----
      travel: [
        {
          id: U.uid('v'), destination: '杭州', startDate: d(20), endDate: d(23),
          people: 2, budget: 1500, prefs: ['人文', '美食'],
          packing: [
            { id: U.uid('p'), text: '身份证 / 学生证', done: true },
            { id: U.uid('p'), text: '充电宝 + 数据线', done: false },
            { id: U.uid('p'), text: '薄外套（早晚凉）', done: false }
          ],
          itinerary: [
            { id: U.uid('i'), day: 1, slot: '上午', text: '西湖边骑行，断桥 → 白堤', done: false },
            { id: U.uid('i'), day: 1, slot: '下午', text: '浙江省博物馆', done: false },
            { id: U.uid('i'), day: 2, slot: '全天', text: '灵隐寺 + 龙井村', done: false }
          ],
          aiNote: '', isDemo: true
        }
      ],

      // ---- 备忘：学习 / 生活 两个分页 ----
      memos: [
        { id: U.uid('n'), tab: 'study', text: '概率论第三章的贝叶斯公式还没完全弄懂，考前要再过一遍。', tags: ['期末', '数学'], createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('n'), tab: 'study', text: '老师说的「先跑通再优化」很适合这个项目。', tags: ['方法论'], createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('n'), tab: 'life', text: '宿舍的洗衣液用完了，周末去超市买。', tags: ['采购'], createdAt: U.nowISO(), isDemo: true }
      ],

      // ---- 灵感：5 条闪念 + 3 条素材 ----
      ideas: [
        { id: U.uid('d'), kind: 'flash', text: '能不能让 AI 每天早上根据昨天的记录自动排今天的三件事？', tags: ['产品'], date: d(0), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'flash', text: '把「心情 + 睡眠 + 运动」三张图叠在一起看，也许能看出规律。', tags: ['产品', '数据'], date: d(-1), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'flash', text: '周报可以自动生成：这周花了多少、跑了多少、读完几页。', tags: ['产品'], date: d(-2), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'flash', text: '「计划赶不上变化」——那就让 AI 负责改计划，人只负责说变了什么。', tags: ['想法'], date: d(-2), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'flash', text: '记账的分类不该让人选，应该从备注里自动猜。', tags: ['产品'], date: d(-5), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'material', title: '《设计中的设计》——少即是多', category: '书籍', url: '', text: '删掉功能比加功能更难，也更值钱。', tags: ['金句'], date: d(-3), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'material', title: '播客《三五环》：好的工具让人忘记工具', category: '视频', url: 'https://example.com/podcast', text: '顺手才是好工具的唯一标准。', tags: ['金句'], date: d(-4), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('d'), kind: 'material', title: '深绿 + 暖金：安静但不无聊的配色', category: '文章', url: '', text: '低饱和底色 + 一个暖色点缀，比满屏渐变耐看。', tags: ['配色'], date: d(-6), createdAt: U.nowISO(), isDemo: true }
      ],

      // ---- 习惯：三个习惯，最近 20 天有记录 ----
      habits: [
        { id: U.uid('h'), name: '早起', emoji: '🌅', freq: 'daily', records: buildRecords(d, 20, [0, 1, 2, 5, 6, 9, 12, 13, 16, 19]), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('h'), name: '背单词', emoji: '📖', freq: 'daily', records: buildRecords(d, 20, [1, 2, 3, 4, 6, 7, 8, 10, 11, 14, 15, 17, 18]), createdAt: U.nowISO(), isDemo: true },
        { id: U.uid('h'), name: '跑步', emoji: '🏃', freq: 'weekly', records: buildRecords(d, 20, [0, 3, 6, 9, 13, 16, 19]), createdAt: U.nowISO(), isDemo: true }
      ]
    };
  }

  // 生成"最近 n 天里，第 offsets 天有打卡"的记录表
  function buildRecords(addDays, n, offsets) {
    var out = {};
    offsets.forEach(function (o) { if (o < n) out[addDays(-o)] = true; });
    return out;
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
