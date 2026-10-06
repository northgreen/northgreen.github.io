---
title: Phigros 正向计分与逆向反推计算器
date: 2026-10-07 12:00:00
tags:
  - Phigros
  - 工具
  - 算法
---


## 正向计分

输入 Perfect、Good、Bad、Miss 和最大连击，计算结算分、Acc、评级以及距离满分的分差。

<section class="phigros-tool" data-phigros-score>
  <h3>正向计分</h3>
  <div class="phigros-form-grid">
    <label>Perfect P<input name="p" type="number" min="0" step="1" value="1111"></label>
    <label>Good G<input name="g" type="number" min="0" step="1" value="25"></label>
    <label>Bad B<input name="b" type="number" min="0" step="1" value="1"></label>
    <label>Miss M<input name="m" type="number" min="0" step="1" value="5"></label>
    <label>最大连击 MC<input name="mc" type="number" min="0" step="1" value="881"></label>
  </div>
  <button type="button" data-calculate>计算</button>
  <p class="phigros-error" data-error role="alert" hidden></p>
  <div class="phigros-result" data-result aria-live="polite"></div>
</section>

公式：

```text
判定分 = (P + 0.65 × G) / N × 900000
连击分 = floor(MC / N × 100000)
总分   = ceil(判定分) + 连击分
Acc    = (P + 0.65 × G) / N × 100%
```

## 逆向反推

给定总分和物量，枚举所有可能的 `(P, G, B+M, MC)`。Acc 是结算界面显示的两位小数，因此它使用允许误差区间，而不是把显示值当作精确值。

<section class="phigros-tool" data-phigros-solutions>
  <h3>逆向反推</h3>
  <div class="phigros-form-grid">
    <label>总分<input name="score" type="number" min="0" max="1000000" step="1" value="965521"></label>
    <label>物量 N<input name="n" type="number" min="1" step="1" value="1142"></label>
    <label>Acc（可选）<input name="acc" type="number" min="0" max="100" step="0.01" placeholder="例如 98.71"></label>
    <label>MC（可选）<input name="mc" type="number" min="0" step="1" value="881"></label>
  </div>
  <button type="button" data-find>开始反推</button>
  <p class="phigros-error" data-error role="alert" hidden></p>
  <div class="phigros-result" data-result aria-live="polite"></div>
</section>

逆向结果不是唯一还原：相同的加权命中数可能来自不同的 Perfect/Good 组合；没有额外的 MC 或 Acc 限制时，候选数量会明显增加。

<script>
(function () {
  'use strict';

  function integer(value, name, min) {
    var parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min) throw new Error(name + ' 必须是大于等于 ' + min + ' 的整数');
    return parsed;
  }

  function roundedValue(value, direction, mark) {
    var rounded = direction === 'up' ? Math.ceil(value) : Math.floor(value);
    var exact = Math.abs(value - rounded) < 1e-9;
    return { value: rounded, label: String(rounded) + (exact ? '' : '<sup class="phigros-rounding-mark" title="' + mark + '">' + mark + '</sup>') };
  }

  function calcScore(p, g, b, m, mc) {
    var n = p + g + b + m;
    if (n === 0) throw new Error('总物量 N = 0');
    var breaks = b + m;
    if (breaks === 0 && mc !== n) throw new Error('无 Bad/Miss 时 MC 必须等于 N');
    if (breaks > 0) {
      if (mc > n - breaks) throw new Error('MC 不能超过命中音符数 N - B - M');
      var mcMin = Math.ceil((n - breaks) / (breaks + 1));
      if (mc < mcMin) throw new Error('当前断连次数下，MC 至少为 ' + mcMin);
    }
    if (mc > n) throw new Error('MC 不能超过物量 N');
    var weighted = p + 0.65 * g;
    var judgment = weighted * 900000 / n;
    var comboPart = Math.floor(mc * 100000 / n);
    var score = Math.ceil(judgment) + comboPart;
    var fc = breaks === 0;
    return {
      notes: n,
      acc: +(weighted / n * 100).toFixed(2),
      judgment: judgment,
      comboPart: comboPart,
      score: score,
      lost: 1000000 - score,
      rank: score === 1000000 ? 'φ (AP)' : fc ? '蓝V (FC)' : score >= 960000 ? '白V' : score >= 920000 ? 'S' : score >= 880000 ? 'A' : score >= 820000 ? 'B' : score >= 700000 ? 'C' : 'F'
    };
  }

  function readInteger(form, name, label, min) {
    return integer(form.querySelector('[name="' + name + '"]').value, label, min);
  }

  function renderScore(tool) {
    var form = tool.querySelector('form') || tool;
    var p = readInteger(form, 'p', 'Perfect P', 0);
    var g = readInteger(form, 'g', 'Good G', 0);
    var b = readInteger(form, 'b', 'Bad B', 0);
    var m = readInteger(form, 'm', 'Miss M', 0);
    var mc = readInteger(form, 'mc', 'MC', 0);
    var result = calcScore(p, g, b, m, mc);
    tool.querySelector('[data-result]').innerHTML = '<dl>' +
      '<dt>物量</dt><dd>' + result.notes + '</dd>' +
      '<dt>Acc</dt><dd>' + result.acc + '%</dd>' +
      '<dt>判定分</dt><dd>' + result.judgment.toFixed(3) + '</dd>' +
      '<dt>连击分</dt><dd>' + result.comboPart + '</dd>' +
      '<dt>总分</dt><dd><strong>' + result.score + '</strong></dd>' +
      '<dt>评级</dt><dd>' + result.rank + '</dd>' +
      '<dt>距满分</dt><dd>' + result.lost + '</dd></dl>';
  }

  function renderSolutions(tool) {
    var form = tool.querySelector('form') || tool;
    var score = readInteger(form, 'score', '总分', 0);
    var n = readInteger(form, 'n', '物量 N', 1);
    if (score > 1000000) throw new Error('总分不能超过 1000000');
    var accInput = form.querySelector('[name="acc"]').value.trim();
    var mcInput = form.querySelector('[name="mc"]').value.trim();
    var acc = accInput === '' ? null : Number(accInput);
    var mc = mcInput === '' ? null : integer(mcInput, 'MC', 0);
    if (acc !== null && (!Number.isFinite(acc) || acc < 0 || acc > 100)) throw new Error('Acc 必须是 0~100 的数字');
    var solutions = [];
    for (var k = 0; k <= n; k++) {
      var hits = n - k;
      var lo = k === 0 ? n : Math.ceil(hits / (k + 1));
      var hi = k === 0 ? n : hits;
      var from = Math.max(lo, mc === null ? lo : mc);
      var to = Math.min(hi, mc === null ? hi : mc);
      for (var c = from; c <= to; c++) {
        var comboPart = Math.floor(c * 100000 / n);
        var target = score - comboPart;
        var estimatedGood = Math.round((hits - target * n / 900000) / 0.35);
        for (var g = Math.max(0, estimatedGood - 2); g <= Math.min(hits, estimatedGood + 2); g++) {
          var p = hits - g;
          var weighted = p + 0.65 * g;
          if (acc !== null && (weighted / n * 100 < acc - 0.005 || weighted / n * 100 > acc + 0.005)) continue;
          if (Math.ceil(weighted * 900000 / n) + comboPart !== score) continue;
          solutions.push({ p: p, g: g, breaks: k, mc: c, acc: +(weighted / n * 100).toFixed(2), judgment: roundedValue(weighted * 900000 / n, 'up', '↑'), comboScore: roundedValue(c * 100000 / n, 'down', '↓') });
        }
      }
    }
    solutions.sort(function (a, b) { return a.breaks - b.breaks || b.mc - a.mc || b.p - a.p; });
    tool._phigrosSolutions = solutions;
    tool._phigrosPage = 0;
    renderSolutionPage(tool);
  }

  function renderSolutionPage(tool) {
    var solutions = tool._phigrosSolutions;
    var pageSize = 50;
    var pageCount = Math.max(1, Math.ceil(solutions.length / pageSize));
    tool._phigrosPage = Math.min(tool._phigrosPage || 0, pageCount - 1);
    var start = tool._phigrosPage * pageSize;
    var shown = solutions.slice(start, start + pageSize);
    var end = Math.min(start + shown.length, solutions.length);
    var pageOptions = '';
    for (var page = 0; page < pageCount; page++) {
      var pageStart = page * pageSize + 1;
      var pageEnd = Math.min((page + 1) * pageSize, solutions.length);
      pageOptions += '<option value="' + page + '"' + (page === tool._phigrosPage ? ' selected' : '') + '>第 ' + (page + 1) + ' 页（' + pageStart + '–' + pageEnd + '）</option>';
    }
    var html = '<p>共找到 <strong>' + solutions.length + '</strong> 组，当前显示第 ' + (solutions.length ? start + 1 : 0) + '–' + end + ' 组。</p>';
    if (!shown.length) { tool.querySelector('[data-result]').innerHTML = html + '<p>没有符合条件的解。</p>'; return; }
    if (pageCount > 1) html += '<label class="phigros-page-select">切换结果页<select data-page>' + pageOptions + '</select></label>';
    html += '<p class="phigros-rounding-note"><span aria-hidden="true">↑</span> 向上取整，<span aria-hidden="true">↓</span> 向下取整</p>';
    html += '<div class="phigros-table-wrap"><table><thead><tr><th>P</th><th>G</th><th>B+M</th><th>MC</th><th>Acc</th><th>判定分</th><th>连击分</th></tr></thead><tbody>';
    shown.forEach(function (item) { html += '<tr><td>' + item.p + '</td><td>' + item.g + '</td><td>' + item.breaks + '</td><td>' + item.mc + '</td><td>' + item.acc + '%</td><td>' + item.judgment.label + '</td><td>' + item.comboScore.label + '</td></tr>'; });
    tool.querySelector('[data-result]').innerHTML = html + '</tbody></table></div>';
    var pageSelect = tool.querySelector('[data-page]');
    if (pageSelect) pageSelect.addEventListener('change', function () { tool._phigrosPage = Number(pageSelect.value); renderSolutionPage(tool); });
  }

  function bind(selector, action) {
    document.querySelectorAll(selector).forEach(function (tool) {
      var button = tool.querySelector('button');
      if (tool.dataset.bound) return;
      tool.dataset.bound = 'true';
      button.addEventListener('click', function () {
        var error = tool.querySelector('[data-error]');
        error.hidden = true;
        try { action(tool); } catch (e) { error.textContent = e.message; error.hidden = false; }
      });
      button.click();
    });
  }

  function init() {
    bind('[data-phigros-score]', renderScore);
    bind('[data-phigros-solutions]', renderSolutions);
  }

  document.addEventListener('DOMContentLoaded', init);
  document.addEventListener('pjax:success', init);
})();
</script>
