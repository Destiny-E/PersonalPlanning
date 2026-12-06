/* ==========================================================================
   ai.js —— 大模型调用层（所有网络请求只在这里发）
   1. 一个函数味儿的接口：PP.ai.chat(messages) / PP.ai.chatJSON(messages)
   2. Key 默认只放内存（关掉页面就没了），勾"记住"才写进 localStorage
   3. 两种通道：
      - 直连：浏览器直接请求服务商（DeepSeek、通义支持，W0 实测通过）
      - 代理：请求本地 serve.py 的 /api/chat，由它转发（智谱、豆包被 CORS 拦，必须走这个）
   4. 报错都翻译成人话，避免页面上出现 "Failed to fetch"
   ========================================================================== */

window.PP = window.PP || {};

PP.ai = (function () {
  var S = PP.store;

  // 服务商预设。direct = 浏览器能否直连（W0 实测结论见 docs/W0-验证报告.md）
  var PRESETS = {
    deepseek: {
      name: 'DeepSeek', baseURL: 'https://api.deepseek.com/v1', model: 'deepseek-chat', direct: true,
      hint: '便宜、中文好，推荐'
    },
    qwen: {
      name: '通义千问', baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', direct: true,
      hint: '阿里云百炼，兼容 OpenAI 接口'
    },
    zhipu: {
      name: '智谱 GLM', baseURL: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', direct: false,
      hint: '浏览器直连会被拦，必须开代理'
    },
    doubao: {
      name: '豆包（火山方舟）', baseURL: 'https://ark.cn-beijing.volces.com/api/v3', model: '', direct: false,
      hint: '模型 ID 要填控制台里的接入点 ID，且必须开代理'
    }
  };

  var PROXY_PATH = '/api/chat';
  var KEY_STORE = 'pp.v1.ai.key';   // 只有勾了"记住"才会写这里
  var TIMEOUT = 45000;

  // 内存里的 Key：页面关掉就没了，比 localStorage 安全
  var memKey = '';

  function config() {
    return S.get().settings.ai;
  }

  function preset() {
    return PRESETS[config().provider] || PRESETS.deepseek;
  }

  /* ------------------------------ Key ------------------------------ */

  function getKey() {
    if (memKey) return memKey;
    try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; }
  }

  function setKey(key, remember) {
    memKey = String(key || '').trim();
    try {
      if (remember && memKey) localStorage.setItem(KEY_STORE, memKey);
      else localStorage.removeItem(KEY_STORE);
    } catch (e) { /* 隐私模式下写不进去就算了 */ }
  }

  function clearKey() {
    memKey = '';
    try { localStorage.removeItem(KEY_STORE); } catch (e) {}
  }

  function hasKey() {
    return !!getKey();
  }

  /* ---------------------------- 配置读写 ---------------------------- */

  function saveConfig(patch) {
    S.update(function (st) {
      st.settings.ai = Object.assign({}, st.settings.ai, patch);
    });
  }

  function useProxy() {
    if (window.AndroidBridge) return false;   // 安卓壳里没有 serve.py，只能直连
    var c = config();
    // 用户手动开了代理，或者这个服务商本来就不能直连
    return !!c.useProxy || !preset().direct;
  }

  /* ------------------------------ 调用 ------------------------------ */

  function endpoint() {
    var c = config();
    return String(c.baseURL || preset().baseURL).replace(/\/+$/, '');
  }

  function buildPayload(messages, opts) {
    var c = config();
    var p = {
      model: c.model || preset().model,
      messages: messages,
      temperature: opts.temperature == null ? 0.3 : opts.temperature,
      stream: false
    };
    if (opts.json) p.response_format = { type: 'json_object' };
    if (opts.maxTokens) p.max_tokens = opts.maxTokens;
    return p;
  }

  // 把 fetch 的各种失败翻译成用户能看懂的话
  function normalizeError(e, viaProxy) {
    // 已经是"人话"的错误（缺 Key、HTTP 状态码）就原样抛
    if (e && (e.code === 'no_key' || String(e.code || '').indexOf('http_') === 0)) return e;
    var msg = (e && e.message) || String(e);
    if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) {
      if (window.AndroidBridge) {
        msg = '网络请求没发出去。检查一下手机有没有联网，换个 Wi-Fi 或流量再试';
      } else {
        msg = viaProxy
          ? '连不上本地代理。确认 python serve.py 正在运行，且地址是 127.0.0.1:8080'
          : '浏览器直连被拦住了（服务商不允许跨域）。到「设置 → AI」打开代理，再用 run.bat 启动本地服务后重试';
      }
    } else if (/aborted|timeout/i.test(msg)) {
      msg = '请求超时了（45 秒）。可能是网络慢，也可能是模型在生成很长的内容';
    }
    var err = new Error(msg);
    err.code = 'network';
    return err;
  }

  function httpError(status, bodyText) {
    var detail = '';
    try {
      var j = JSON.parse(bodyText);
      detail = (j.error && (j.error.message || j.error)) || j.message || '';
    } catch (e) {
      detail = String(bodyText || '').slice(0, 120);
    }
    var map = {
      401: 'Key 不对或已失效（401）。到设置里重新填一次',
      402: '账户余额不足（402），去服务商控制台充值',
      403: '这个 Key 没有调用权限（403）',
      404: '接口地址或模型名不对（404）。检查 baseURL 和模型名',
      429: '请求太频繁（429），等几秒再试',
      500: '服务商那边出错了（500），过一会儿再试',
      503: '服务商繁忙（503），过一会儿再试'
    };
    var err = new Error((map[status] || ('请求失败（' + status + '）')) + (detail ? '：' + detail : ''));
    err.code = 'http_' + status;
    return err;
  }

  // 真正发请求。返回模型回复的文本
  function chat(messages, opts) {
    opts = opts || {};
    var key = getKey();
    if (!key) {
      var e = new Error('还没有填 API Key，去「设置 → AI」填一个');
      e.code = 'no_key';
      return Promise.reject(e);
    }

    var payload = buildPayload(messages, opts);
    var viaProxy = useProxy();
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, TIMEOUT);

    var req;
    if (viaProxy) {
      req = fetch(PROXY_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: endpoint(), apiKey: key, payload: payload, timeoutMs: TIMEOUT
        }),
        signal: controller.signal
      });
    } else {
      req = fetch(endpoint() + '/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + key
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
    }

    return req.then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) throw httpError(res.status, text);
        var data;
        try { data = JSON.parse(text); } catch (e2) { throw new Error('服务商返回的不是 JSON：' + text.slice(0, 120)); }
        var choice = data.choices && data.choices[0];
        var content = choice && choice.message && choice.message.content;
        if (!content) throw new Error('模型没有返回内容，换个说法再试一次');
        return content;
      });
    }).catch(function (err) {
      throw normalizeError(err, viaProxy);
    }).then(function (v) {
      clearTimeout(timer);
      return v;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  /* ---------------------------- JSON 解析 ---------------------------- */

  // 模型有时会包一层 ```json，这里剥掉再找第一个完整的对象
  function parseJSON(text) {
    var s = String(text || '').trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();

    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start >= 0 && end > start) s = s.slice(start, end + 1);
    return JSON.parse(s);
  }

  // 要求返回 JSON；解析失败自动补一句"只输出 JSON"重试一次
  function chatJSON(messages, opts) {
    var withRule = messages.concat([{
      role: 'system',
      content: '再提醒一次：只输出一个合法的 JSON 对象，不要 markdown 代码块，不要任何解释文字。'
    }]);
    return chat(messages, Object.assign({}, opts, { json: true })).then(function (text) {
      try {
        return parseJSON(text);
      } catch (e) {
        return chat(withRule, Object.assign({}, opts, { json: true, temperature: 0 })).then(function (t2) {
          try {
            return parseJSON(t2);
          } catch (e2) {
            var err = new Error('模型返回的内容不是合法 JSON，已经重试过一次了');
            err.code = 'bad_json';
            err.raw = String(t2).slice(0, 300);
            throw err;
          }
        });
      }
    });
  }

  /* ---------------------------- 连接测试 ---------------------------- */

  function test() {
    var t0 = Date.now();
    return chat([
      { role: 'system', content: '你是一个测试助手，只回复两个字。' },
      { role: 'user', content: '请回复：正常' }
    ], { temperature: 0, maxTokens: 16 }).then(function (text) {
      return { ok: true, ms: Date.now() - t0, text: String(text).trim().slice(0, 20) };
    }).catch(function (err) {
      return { ok: false, ms: Date.now() - t0, error: err.message, code: err.code };
    });
  }

  return {
    PRESETS: PRESETS,
    config: config,
    preset: preset,
    getKey: getKey,
    setKey: setKey,
    clearKey: clearKey,
    hasKey: hasKey,
    saveConfig: saveConfig,
    useProxy: useProxy,
    chat: chat,
    chatJSON: chatJSON,
    parseJSON: parseJSON,
    test: test,
    endpoint: endpoint
  };
})();
