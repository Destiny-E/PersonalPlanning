/* ==========================================================================
   charts.js —— 自绘 SVG 图表（不引第三方库）
   W1 只用到环形占比图；折线/柱状/热力图在 W2 追加。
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

  return { donut: donut };
})();
