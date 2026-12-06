/* ==========================================================================
   settings.js —— 设置：数据导出/导入、清理、存储说明
   W1 先把"数据安全"这条线打通：能备份、能恢复、能知道自己存在哪。
   ========================================================================== */

window.PP = window.PP || {};
PP.modules = PP.modules || {};

PP.modules.settings = (function () {
  var U = PP.utils;
  var S = PP.store;
  var UI = PP.ui;

  var root = null;

  function mount(container) {
    root = U.el('div', { class: 'page-inner' });
    container.appendChild(root);
    render();
  }

  function unmount() { root = null; }

  // 同样是存 Key，双击打开、本地服务器、线上域名三种方式的风险并不一样，
  // 这里按 location 判断当前是哪种，给用户一句具体的话，而不是泛泛的"注意安全"。
  function envInfo() {
    if (window.AndroidBridge) {
      return {
        tag: '本机',
        color: 'var(--accent)',
        text: 'Key 只存在这个 App 自己的存储里，不经过任何服务器；手机被 root 或装了恶意软件时仍可能被读到。'
      };
    }
    var p = location.protocol;
    var h = location.hostname;
    var isLocalHost = (h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]');

    if (p === 'file:') {
      return {
        tag: '最高',
        color: 'var(--danger)',
        text: '所有本地网页共用同一份存储，任何一个本地 HTML 文件都能读到你记住的 Key。演示时建议不要勾「记住」。'
      };
    }
    if (isLocalHost) {
      return {
        tag: '较低',
        color: 'var(--gold)',
        text: '只有这个地址加端口的页面能读到；但这个端口一旦被别的程序占用，那个程序也能读到同一份存储。'
      };
    }
    if (p === 'http:') {
      return {
        tag: '中等',
        color: 'var(--gold)',
        text: '局域网 HTTP：页面本身是明文。勾「走本地代理」时，Key 会在局域网里明文经过一次。'
      };
    }
    return {
      tag: '最低',
      color: 'var(--accent)',
      text: 'HTTPS 域名，只有这个域名下的页面能读到。但同一台电脑上的其他程序，仍可翻看浏览器的本地存储。'
    };
  }

  function render() {
    U.clear(root);
    root.appendChild(aiCard());
    root.appendChild(dataCard());
    root.appendChild(storageCard());
    root.appendChild(aboutCard());
  }

  /* ---------------------------- AI 设置 ---------------------------- */

  function aiCard() {
    var AI = PP.ai;
    var cfg = AI.config();
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: 'AI 助手' }),
      U.el('span', { class: 'hint', text: AI.hasKey() ? '已配置' : '还没填 Key' })
    ]));

    // 服务商。安卓壳里没有本地代理，只能直连，智谱/豆包不列出来。
    var android = !!window.AndroidBridge;
    var provKeys = Object.keys(AI.PRESETS).filter(function (k) {
      return !android || AI.PRESETS[k].direct;
    });
    var curProv = provKeys.indexOf(cfg.provider) >= 0 ? cfg.provider : provKeys[0];
    var provSel = U.el('select', { class: 'select', style: 'width:180px' }, provKeys.map(function (k) {
      return U.el('option', { value: k, text: AI.PRESETS[k].name, selected: curProv === k ? 'selected' : null });
    }));
    provSel.addEventListener('change', function () {
      var p = AI.PRESETS[provSel.value];
      AI.saveConfig({
        provider: provSel.value,
        baseURL: p.baseURL,
        model: p.model,
        useProxy: !p.direct   // 不能直连的默认开代理
      });
      render();
      UI.toast('已切换到 ' + p.name, 'accent');
    });

    var keyInput = U.el('input', {
      class: 'input grow', type: 'password', placeholder: 'sk-...',
      value: AI.getKey(), autocomplete: 'off', spellcheck: 'false'
    });
    var remember = U.el('input', {
      type: 'checkbox', class: 'proposal-check', checked: cfg.rememberKey ? 'checked' : null
    });

    keyInput.addEventListener('input', function () {
      AI.setKey(keyInput.value, remember.checked);
    });
    remember.addEventListener('change', function () {
      AI.saveConfig({ rememberKey: remember.checked });
      AI.setKey(keyInput.value, remember.checked);
      UI.toast(remember.checked ? 'Key 会存在本机，下次打开不用重填' : 'Key 只保留在内存，关掉页面就没了', 'accent');
    });

    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { text: '服务商 / 模型', style: 'font-size:13px' }),
        U.el('div', { class: 'row-sub', text: AI.PRESETS[curProv].hint })
      ]),
      provSel
    ]));

    if (android) {
      card.appendChild(U.el('p', {
        class: 'hint', style: 'margin:8px 0 0',
        text: '安卓版只支持能直连的服务商；智谱、豆包要经过电脑上的本地代理，App 里暂不提供。'
      }));
    }

    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { text: 'API Key', style: 'font-size:13px' }),
        U.el('div', { class: 'row-sub', text: android
          ? 'Key 只存在这台手机上，不会上传到别的服务器'
          : 'Key 只在你自己的浏览器里，不会上传到别的服务器' })
      ]),
      U.el('div', { style: 'display:flex;align-items:center;gap:8px;flex:1;max-width:420px' }, [keyInput])
    ]));

    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { text: '记住 Key', style: 'font-size:13px' }),
        U.el('div', { class: 'row-sub', text: android
          ? '不勾选时 Key 只放内存；勾了会存在 App 的本地存储（别人拿到你手机时可能看到）'
          : '不勾选时 Key 只放内存；勾了会存在本机 localStorage（同一台电脑的其他人可能看到）' })
      ]),
      U.el('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)' }, [
        remember, U.el('span', { text: '记住' })
      ])
    ]));

    // 当前打开方式下的 Key 风险，直接说人话
    var env = envInfo();
    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { style: 'font-size:13px' }, [
          U.el('span', { text: '当前打开方式的风险' }),
          U.el('span', { text: ' · ' + env.tag, style: 'color:' + env.color })
        ]),
        U.el('div', { class: 'row-sub', text: env.text })
      ])
    ]));

    // 模型名（豆包必须手填接入点 ID）
    var modelInput = U.el('input', { class: 'input', value: cfg.model || '', placeholder: '模型名，如 deepseek-chat' });
    modelInput.addEventListener('change', function () {
      AI.saveConfig({ model: modelInput.value.trim() });
    });

    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { text: '模型名', style: 'font-size:13px' }),
        U.el('div', { class: 'row-sub', text: android
          ? '一般不用改；想省钱保持 deepseek-chat 就行'
          : '一般不用改；豆包要填控制台里的接入点 ID（ep-xxxx）' })
      ]),
      U.el('div', { style: 'flex:1;max-width:420px' }, [modelInput])
    ]));

    // 代理开关（安卓壳没有 serve.py，整行不显示）
    if (!android) {
      var proxy = U.el('input', {
        type: 'checkbox', class: 'proposal-check', checked: AI.useProxy() ? 'checked' : null
      });
      proxy.addEventListener('change', function () {
        AI.saveConfig({ useProxy: proxy.checked });
        UI.toast(proxy.checked ? '改走本地代理（需要 run.bat 开着）' : '改回浏览器直连', 'accent');
      });

      card.appendChild(U.el('div', { class: 'row' }, [
        U.el('div', { class: 'row-main' }, [
          U.el('div', { text: '走本地代理', style: 'font-size:13px' }),
          U.el('div', { class: 'row-sub', text: AI.PRESETS[curProv].direct
            ? '可选。浏览器直连被拦时打开它，需要先跑 run.bat'
            : '这个服务商不支持浏览器直连，必须打开' })
        ]),
        U.el('label', { style: 'display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)' }, [
          proxy, U.el('span', { text: '开启' })
        ])
      ]));
    }

    // 测试 + 清除
    var result = U.el('span', { class: 'hint' });
    var testBtn = U.el('button', {
      class: 'btn', text: '测试连接',
      onclick: function () {
        AI.setKey(keyInput.value, remember.checked);
        testBtn.disabled = true;
        testBtn.textContent = '测试中…';
        result.textContent = '';
        AI.test().then(function (r) {
          testBtn.disabled = false;
          testBtn.textContent = '测试连接';
          if (r.ok) {
            result.style.color = 'var(--accent)';
            result.textContent = '通了（' + r.ms + 'ms，回复：' + r.text + '）';
            UI.toast('连接正常', 'accent');
          } else {
            result.style.color = 'var(--danger)';
            result.textContent = r.error;
          }
        });
      }
    });

    card.appendChild(U.el('div', { class: 'row' }, [
      U.el('div', { class: 'row-main' }, [
        U.el('div', { text: '连接测试', style: 'font-size:13px' }),
        U.el('div', { class: 'row-sub', text: '发一句最短的话，确认 Key 和网络都通' })
      ]),
      U.el('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end' }, [
        result, testBtn
      ])
    ]));

    card.appendChild(U.el('p', {
      class: 'hint', style: 'margin-top:12px',
      text: android
        ? 'Key 只保存在这个 App 里；卸载 App 或清理数据后需要重新填。导出备份的 JSON 里不包含 Key。'
        : 'Key 只保存在当前浏览器；换电脑或清缓存后需要重新填。导出备份的 JSON 里不包含 Key。'
    }));

    return card;
  }

  /* ---------------------------- 数据管理 ---------------------------- */

  function dataCard() {
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '数据管理' }),
      U.el('span', { class: 'hint', text: window.AndroidBridge ? '换手机时用它搬家' : '换电脑、换浏览器时用它搬家' })
    ]));

    // 导出
    card.appendChild(U.el('div', {
      style: 'display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid rgba(216,224,220,.07)'
    }, [
      U.el('div', { style: 'flex:1' }, [
        U.el('div', { text: '导出全部数据' }),
        U.el('div', { class: 'row-sub', text: window.AndroidBridge
          ? '保存一个 JSON 文件到系统的「下载」目录，包含所有模块的记录与设置'
          : '下载一个 JSON 文件，包含所有模块的记录与设置' })
      ]),
      U.el('button', {
        class: 'btn', text: '导出',
        onclick: function () {
          var r = S.download();
          if (r === 'browser') UI.toast('已开始下载备份文件', 'accent');
          else if (r === 'ok') UI.toast('已保存到系统「下载」目录', 'accent');
          else UI.toast('保存失败：' + r, 'gold');
        }
      })
    ]));

    // 导入
    var fileInput = U.el('input', {
      type: 'file', accept: '.json,application/json', style: 'display:none',
      onchange: function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var res = S.importJSON(String(reader.result || ''));
          if (res.ok) {
            UI.toast('导入成功', 'accent');
            render();
          } else {
            UI.toast('导入失败：' + res.error, 'gold');
          }
          fileInput.value = '';
        };
        reader.readAsText(file);
      }
    });

    card.appendChild(U.el('div', {
      style: 'display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid rgba(216,224,220,.07)'
    }, [
      U.el('div', { style: 'flex:1' }, [
        U.el('div', { text: '从备份导入' }),
        U.el('div', { class: 'row-sub', text: '会覆盖当前全部数据，导入前建议先导出一份' })
      ]),
      fileInput,
      U.el('button', {
        class: 'btn', text: '选择文件',
        onclick: function () {
          UI.confirm({
            title: '导入数据',
            text: '导入会覆盖当前所有记录，确定继续吗？（建议先导出一份当前数据）',
            okText: '继续'
          }).then(function (ok) { if (ok) fileInput.click(); });
        }
      })
    ]));

    // 清示例
    var demoCount = countDemo();
    card.appendChild(U.el('div', {
      style: 'display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid rgba(216,224,220,.07)'
    }, [
      U.el('div', { style: 'flex:1' }, [
        U.el('div', { text: '清除示例数据' }),
        U.el('div', { class: 'row-sub', text: '当前有 ' + demoCount + ' 条示例，你自己录的不会动' })
      ]),
      U.el('button', {
        class: 'btn', text: '清除', disabled: demoCount === 0 ? 'disabled' : null,
        onclick: function () {
          UI.confirm({ title: '清除示例数据', text: '只会删除标记为"示例"的记录。', okText: '清除' })
            .then(function (ok) {
              if (!ok) return;
              S.clearDemo();
              UI.toast('示例数据已清除', 'accent');
              render();
            });
        }
      })
    ]));

    // 清空全部
    card.appendChild(U.el('div', {
      style: 'display:flex;align-items:center;gap:12px;padding:10px 0'
    }, [
      U.el('div', { style: 'flex:1' }, [
        U.el('div', { text: '清空全部数据' }),
        U.el('div', { class: 'row-sub', text: '不可恢复，除非你手里有备份' })
      ]),
      U.el('button', {
        class: 'btn btn-danger', text: '清空',
        onclick: function () {
          UI.confirm({
            title: '清空全部数据',
            text: '所有任务、账目、设置都会被删除，且无法撤销。确定吗？',
            danger: true, okText: '我确定，清空'
          }).then(function (ok) {
            if (!ok) return;
            S.resetAll();
            UI.toast('已清空', 'gold');
            render();
          });
        }
      })
    ]));

    return card;
  }

  /* ---------------------------- 存储说明 ---------------------------- */

  function storageCard() {
    var s = S.get();
    var bytes = new Blob([S.exportJSON()]).size;
    var kb = (bytes / 1024).toFixed(1);

    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [
      U.el('h2', { text: '数据存在哪' }),
      U.el('span', { class: 'hint', text: '阅读一遍能省很多麻烦' })
    ]));

    var android = !!window.AndroidBridge;
    var rows = [
      ['存储位置', android
        ? 'App 自己的 WebView 存储（不在「下载」目录里），本机共 ' + kb + ' KB'
        : '浏览器自己的 localStorage（不在项目文件夹里），本机共 ' + kb + ' KB'],
      ['存储键名', S.KEY]
    ];
    if (!android) {
      rows.push(
        ['双击打开（file://）', '数据和"网页文件"不在一起：拷走 index.html 不会带走记录'],
        ['本地服务器（127.0.0.1:8080）', '和双击打开是两套独立数据，需要靠上面的导出/导入搬家']
      );
    }
    rows.push([
      android ? '卸载 App' : '清理浏览器数据',
      android ? '会连同记录一起删除，重要数据请先导出到「下载」目录'
        : '会连同记录一起清空，重要数据请定期导出'
    ]);

    rows.forEach(function (r) {
      card.appendChild(U.el('div', { class: 'row' }, [
        U.el('div', { class: 'row-main' }, [
          U.el('div', { text: r[0], style: 'font-size:13px' }),
          U.el('div', { class: 'row-sub', text: r[1] })
        ])
      ]));
    });

    return card;
  }

  /* ---------------------------- 关于 ---------------------------- */

  function aboutCard() {
    var card = U.el('div', { class: 'card' });
    card.appendChild(U.el('div', { class: 'card-head' }, [U.el('h2', { text: '关于' })]));
    card.appendChild(U.el('p', {
      style: 'font-size:13px;color:var(--muted);line-height:1.8',
      text: '个人规划 Agent · W3 版本。九个模块全部可用，AI 接入四个落点：输入即安排、数据教练、读书推荐、旅行行程。所有 AI 操作默认先出提案卡片，你点确认才写入。'
    }));
    card.appendChild(U.el('p', {
      style: 'font-size:12px;color:var(--muted);margin-top:10px',
      text: '数据版本 v' + S.get().meta.version + ' · 最近保存 ' + new Date(S.get().meta.updatedAt).toLocaleString('zh-CN')
    }));
    if (window.AndroidBridge) {
      var ver = '';
      try { ver = window.AndroidBridge.getVersion ? window.AndroidBridge.getVersion() : ''; } catch (e) {}
      card.appendChild(U.el('p', {
        style: 'font-size:12px;color:var(--muted);margin-top:6px',
        text: 'Android 版' + (ver ? ' ' + ver : '') + ' · 数据只保存在这台手机上，换机前请先在「数据管理」里导出。'
      }));
    }
    return card;
  }

  /* ---------------------------- 小工具 ---------------------------- */

  function countDemo() {
    var s = S.get();
    var n = 0;
    ['tasks', 'goals', 'ledger', 'sports', 'moods', 'books', 'travel', 'memos', 'ideas', 'habits']
      .forEach(function (k) {
        (s[k] || []).forEach(function (item) { if (item.isDemo) n++; });
      });
    return n;
  }

  return { mount: mount, unmount: unmount };
})();
