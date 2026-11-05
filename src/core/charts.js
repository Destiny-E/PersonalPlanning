/* ==========================================================================
   charts.js —— 自绘 SVG 图表（不引第三方库）
   目前有：环形占比图、折线图、柱状图。都是纯 SVG，缩放不糊。
   ========================================================================== */

window.PP = window.PP || {};

PP.charts = (function () {
  var U = PP.utils;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  /**
   * 环形占比图。
   * items: [{ label, value, color }]
   * 用 stroke-dasharray 画环，每段之间留 1.5 的缝隙，视觉上更透气。
   */
  function donut(items, opts) {
    opts = opts || {};
    var size = opts.size || 160;
    var stroke = opts.stroke || 22;
    var r = (size - stroke) / 2;
    var c = 2 * Math.PI * r;

    var total = items.reduce(function (s, it) { return s + (Number(it.value) || 0); }, 0);

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    // 显式给宽高，否则 SVG 会被父容器拉伸（viewBox 只负责缩放）
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('class', 'chart');
    svg.setAttribute('role', 'img');

    // 背景环
    var bg = document.createElementNS(SVG_NS, 'circle');
    bg.setAttribute('cx', size / 2);
    bg.setAttribute('cy', size / 2);
    bg.setAttribute('r', r);
    bg.setAttribute('fill', 'none');
    bg.setAttribute('stroke', 'rgba(216,224,220,0.09)');
    bg.setAttribute('stroke-width', stroke);
    svg.appendChild(bg);

    if (total <= 0) {
      svg.setAttribute('aria-label', '暂无数据');
      appendCenter(svg, size, opts.emptyText || '暂无数据', '');
      return svg;
    }

    var offset = 0;
    var g = document.createElementNS(SVG_NS, 'g');
    // 从 12 点方向开始顺时针画
    g.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');

    items.forEach(function (it) {
      var v = Number(it.value) || 0;
      if (v <= 0) return;
      var len = (v / total) * c;
      var seg = document.createElementNS(SVG_NS, 'circle');
      seg.setAttribute('cx', size / 2);
      seg.setAttribute('cy', size / 2);
      seg.setAttribute('r', r);
      seg.setAttribute('fill', 'none');
      seg.setAttribute('stroke', it.color || '#4CAF7D');
      seg.setAttribute('stroke-width', stroke);
      seg.setAttribute('stroke-dasharray', Math.max(0, len - 1.5) + ' ' + (c - Math.max(0, len - 1.5)));
      seg.setAttribute('stroke-dashoffset', -offset);
      seg.setAttribute('stroke-linecap', 'butt');
      g.appendChild(seg);
      offset += len;
    });

    svg.appendChild(g);
    svg.setAttribute('aria-label', (opts.centerLabel || '合计') + ' ' + (opts.centerValue || ''));
    appendCenter(svg, size, opts.centerValue || '', opts.centerLabel || '');
    return svg;
  }

  // 环图中间的文字（两行）
  function appendCenter(svg, size, value, label) {
    var t1 = document.createElementNS(SVG_NS, 'text');
    t1.setAttribute('x', size / 2);
    t1.setAttribute('y', size / 2 + (label ? -2 : 4));
    t1.setAttribute('text-anchor', 'middle');
    t1.setAttribute('fill', '#D8E0DC');
    t1.setAttribute('font-size', '17');
    t1.setAttribute('font-weight', '600');
    t1.textContent = value;
    svg.appendChild(t1);

    if (label) {
      var t2 = document.createElementNS(SVG_NS, 'text');
      t2.setAttribute('x', size / 2);
      t2.setAttribute('y', size / 2 + 16);
      t2.setAttribute('text-anchor', 'middle');
      t2.setAttribute('fill', '#7A8A83');
      t2.setAttribute('font-size', '11');
      t2.textContent = label;
      svg.appendChild(t2);
    }
  }

  /* ---------------------------- 折线图 ---------------------------- */

  /**
   * 折线图。items: [{ label, value }]，value 为 null 表示那天没数据（断开不画点）。
   * opts: { width, height, min, max, color, fill }
   */
  function line(items, opts) {
    opts = opts || {};
    var w = opts.width || 640;
    var h = opts.height || 190;
    var padL = 26, padR = 14, padT = 14, padB = 26;
    var min = opts.min != null ? opts.min : 0;
    var max = opts.max != null ? opts.max : 10;
    var color = opts.color || '#4CAF7D';

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', h);
    svg.setAttribute('class', 'chart chart-line');
    svg.setAttribute('role', 'img');

    var innerW = w - padL - padR;
    var innerH = h - padT - padB;
    var n = Math.max(1, items.length - 1);
    var x = function (i) { return padL + (innerW * i) / n; };
    var y = function (v) { return padT + innerH - ((v - min) / (max - min)) * innerH; };

    // 横向网格线（4 条）
    for (var g = 0; g <= 3; g++) {
      var gy = padT + (innerH * g) / 3;
      var ln = document.createElementNS(SVG_NS, 'line');
      ln.setAttribute('x1', padL); ln.setAttribute('x2', w - padR);
      ln.setAttribute('y1', gy); ln.setAttribute('y2', gy);
      ln.setAttribute('stroke', 'rgba(216,224,220,0.08)');
      svg.appendChild(ln);
    }

    // 有值的点连成线（遇到 null 就断开，各段单独画）
    var seg = [];
    var flush = function () {
      if (seg.length < 2) { seg = []; return; }
      var d = seg.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
      var path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
      seg = [];
    };

    items.forEach(function (it, i) {
      if (it.value === null || it.value === undefined) { flush(); return; }
      seg.push([x(i), y(it.value)]);
    });
    flush();

    // 点 + 底部标签
    items.forEach(function (it, i) {
      if (it.value !== null && it.value !== undefined) {
        var c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', x(i));
        c.setAttribute('cy', y(it.value));
        c.setAttribute('r', 3);
        c.setAttribute('fill', '#101815');
        c.setAttribute('stroke', color);
        c.setAttribute('stroke-width', '2');
        svg.appendChild(c);
      }
      if (it.label) {
        var t = document.createElementNS(SVG_NS, 'text');
        t.setAttribute('x', x(i));
        t.setAttribute('y', h - 8);
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('fill', '#7A8A83');
        t.setAttribute('font-size', '11');
        t.textContent = it.label;
        svg.appendChild(t);
      }
    });

    return svg;
  }

  /* ---------------------------- 柱状图 ---------------------------- */

  /** 柱状图。items: [{ label, value }]，opts: { width, height, color, unit } */
  function bars(items, opts) {
    opts = opts || {};
    var w = opts.width || 640;
    var h = opts.height || 180;
    var padL = 12, padR = 12, padT = 18, padB = 26;
    var color = opts.color || '#4CAF7D';

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', h);
    svg.setAttribute('class', 'chart chart-bars');
    svg.setAttribute('role', 'img');

    var innerW = w - padL - padR;
    var innerH = h - padT - padB;
    var max = 0;
    items.forEach(function (it) { max = Math.max(max, Number(it.value) || 0); });
    if (max <= 0) max = 1;

    var slot = innerW / Math.max(1, items.length);
    var barW = Math.min(38, slot * 0.55);

    items.forEach(function (it, i) {
      var v = Number(it.value) || 0;
      var bh = (v / max) * innerH;
      var bx = padL + slot * i + (slot - barW) / 2;
      var by = padT + innerH - bh;

      if (v > 0) {
        var r = document.createElementNS(SVG_NS, 'rect');
        r.setAttribute('x', bx);
        r.setAttribute('y', by);
        r.setAttribute('width', barW);
        r.setAttribute('height', Math.max(2, bh));
        r.setAttribute('rx', 4);
        r.setAttribute('fill', color);
        r.setAttribute('opacity', '0.85');
        svg.appendChild(r);
      }

      // 柱顶数值
      var val = document.createElementNS(SVG_NS, 'text');
      val.setAttribute('x', bx + barW / 2);
      val.setAttribute('y', by - 6);
      val.setAttribute('text-anchor', 'middle');
      val.setAttribute('fill', v > 0 ? '#D8E0DC' : '#5C6A64');
      val.setAttribute('font-size', '11');
      val.textContent = String(v);
      svg.appendChild(val);

      var t = document.createElementNS(SVG_NS, 'text');
      t.setAttribute('x', bx + barW / 2);
      t.setAttribute('y', h - 8);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('fill', '#7A8A83');
      t.setAttribute('font-size', '11');
      t.textContent = it.label;
      svg.appendChild(t);
    });

    return svg;
  }

  return { donut: donut, line: line, bars: bars };
})();
