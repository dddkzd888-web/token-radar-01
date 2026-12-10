// Token Radar — the page. No fetch, no network: window.RADAR (data.js) is the whole dataset.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var board = document.getElementById('board');
  if (!DATA || !DATA.rows) {
    board.innerHTML = '<p class="empty">No data. data.js did not load.</p>';
    return;
  }
  var MODEL = DATA.model;
  var state = { q: '', cat: '', sort: 'implied', tab: 'pre', gw: MODEL.growth_weight, mr: MODEL.maturity_range, bs: MODEL.breadth_step };
  var sandboxChanged = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function pct(n) { if (n == null) return '—'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function age(n) { if (n == null) return '—'; return n < 30 ? n + 'd' : n < 365 ? (n / 30).toFixed(1) + 'mo' : (n / 365).toFixed(1) + 'y'; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function med(vs) { var s = vs.slice().sort(function (a, b) { return a - b; }); var m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  // The sandbox's recomputed implied value for one row, under the sliders' weights.
  function impliedOf(r) {
    var g = 1 + clamp(r.change_7d == null ? 0 : r.change_7d, MODEL.growth_floor, MODEL.growth_cap) / 100 * state.gw;
    var a = r.age_days == null ? MODEL.unknown_age_days : r.age_days;
    var m = MODEL.maturity_floor + Math.min(Math.max(a, 0), MODEL.maturity_days) / MODEL.maturity_days * state.mr;
    var b = 1 + state.bs * Math.min(Math.max(r.chains.length - 1, 0), MODEL.breadth_cap);
    return { implied: Math.max(1, Math.round(r.tvl_usd * r.category_multiple * g * m * b)), g: g, m: m, b: b };
  }

  // The farm plan, derived from the row's own record — the same derivation main.ts writes into board.json.
  function farmSteps(r) {
    var chain = r.chains.length ? r.chains[0] : 'its main chain';
    var capital = r.tvl_usd >= 5e9 ? 250 : r.tvl_usd >= 1e9 ? 150 : r.tvl_usd >= 1e8 ? 100 : 50;
    var hold = r.age_days == null ? 30 : r.age_days < 180 ? 60 : r.age_days < 365 ? 45 : 30;
    var c = (r.category || '').toLowerCase();
    var action;
    if (c.indexOf('lend') > -1 || c.indexOf('cdp') > -1 || c.indexOf('collateralized debt') > -1) action = 'Supply $' + capital + ' of USDC to ' + r.name + ' on ' + chain + ' and keep the loan open.';
    else if (c.indexOf('dex') > -1 || c.indexOf('amm') > -1 || c.indexOf('leveraged farm') > -1) action = 'Provide $' + capital + ' of liquidity to ' + r.name + '\'s deepest pool on ' + chain + ' and keep the position open.';
    else if (c.indexOf('yield aggregator') > -1 || c.indexOf('yield') > -1) action = 'Deposit $' + capital + ' into ' + r.name + '\'s highest-TVL vault on ' + chain + ' and keep the shares.';
    else if (c.indexOf('bridge') > -1 || c.indexOf('cross chain') > -1) action = 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + r.name + ' and use the bridged funds in its app.';
    else if (c.indexOf('staking') > -1 || c.indexOf('restak') > -1) action = 'Stake $' + capital + ' of the chain\'s staking asset through ' + r.name + ' and keep the receipt token.';
    else if (c.indexOf('perpetual') > -1 || c.indexOf('derivative') > -1 || c.indexOf('options') > -1) action = 'Deposit $' + capital + ' of USDC as margin on ' + r.name + ' and open one small hedged trade.';
    else if (c.indexOf('prediction') > -1) action = 'Fund $' + capital + ' and place one market position on ' + r.name + '.';
    else if (c.indexOf('rwa') > -1 || c.indexOf('real world') > -1) action = 'Mint $' + capital + ' of the protocol\'s yield-bearing asset on ' + chain + ' and hold it.';
    else if (c.indexOf('stable') > -1) action = 'Mint or deposit $' + capital + ' of the stable asset through ' + r.name + ' on ' + chain + '.';
    else if (c.indexOf('insurance') > -1) action = 'Buy $' + capital + ' of cover from ' + r.name + ' on ' + chain + ' and keep the policy active.';
    else if (c.indexOf('basis trad') > -1) action = 'Deposit $' + capital + ' into ' + r.name + '\'s basis vault on ' + chain + ' and hold the position.';
    else if (c.indexOf('index') > -1) action = 'Buy $' + capital + ' of the ' + r.name + ' index token on ' + chain + ' and hold it.';
    else if (c.indexOf('privacy') > -1) action = 'Deposit $' + capital + ' through ' + r.name + '\'s shielded pool on ' + chain + ' and keep the note.';
    else if (c.indexOf('oracle') > -1) action = 'Stake $' + capital + ' with a ' + r.name + ' node operator on ' + chain + ' and keep the stake.';
    else if (c.indexOf('allocator') > -1 || c.indexOf('curator') > -1 || c.indexOf('onchain capital') > -1) action = 'Allocate $' + capital + ' to a ' + r.name + ' vault on ' + chain + ' and keep the shares.';
    else if (c.indexOf('liquid') > -1) action = 'Deposit $' + capital + ' of the liquid asset into ' + r.name + ' on ' + chain + ' and keep the position open.';
    else action = 'Deposit $' + capital + ' of USDC into ' + r.name + ' on ' + chain + ' and keep the position open.';
    var gas = capital >= 150 ? 8 : 4;
    var steps = [
      ['Set up a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline on paper.', 'under $3 of gas for the first transaction', '5 minutes'],
      [action, '$' + capital + ' of capital and about $' + gas + ' of gas', '15 minutes to set up'],
      ['Do one qualifying action each week, such as a deposit, a borrow, a swap, a vote or a new position.', 'about $2 of gas a week', '10 minutes a week'],
      ['Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', 'the $' + capital + ' stays in the position', hold + ' days'],
      ['Before you withdraw, open the protocol\'s own points or rewards page and claim only from the link it publishes; never pay anyone to claim for you.', 'no fee to check, and never pay to claim', '10 minutes'],
      ['Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it cleanly.', 'nothing but the log', '5 minutes'],
    ];
    return steps.map(function (s) { return { text: s[0], cost: s[1], time: s[2] }; });
  }

  function rowBySlug(slug) { for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === slug) return DATA.rows[i]; return null; }

  // Header stats and the model statement.
  (function init() {
    var top = DATA.rows[0];
    document.getElementById('stats').innerHTML =
      '<div class="stat"><b>' + DATA.board_size + '</b><span>ranked protocols</span></div>' +
      '<div class="stat"><b>' + DATA.watchlist_size + '</b><span>watchlist</span></div>' +
      '<div class="stat"><b>' + DATA.early_size + '</b><span>early radar</span></div>' +
      '<div class="stat"><b>' + money(top ? top.implied_value_usd : 0) + '</b><span>top implied value</span></div>';
    document.getElementById('asof').textContent = DATA.as_of;
    document.getElementById('model-text').textContent =
      'A protocol\'s category multiple is the median mcap/TVL of live-token protocols in its category, winsorized to [' +
      MODEL.winsor_floor + ', ' + MODEL.winsor_cap + '], shrunk toward the global median ' + DATA.global_multiple +
      ' with prior weight ' + MODEL.shrink_prior + ', clamped to [' + MODEL.multiple_floor + ', ' + MODEL.multiple_cap +
      ']. Growth is 1 + ' + MODEL.growth_weight + ' × 7-day change clamped to [' + MODEL.growth_floor + '%, ' + MODEL.growth_cap +
      '%]. Maturity is ' + MODEL.maturity_floor + ' + ' + MODEL.maturity_range + ' × age up to ' + MODEL.maturity_days +
      ' days (unknown age: ' + MODEL.unknown_age_days + ' days). Breadth is 1 + ' + MODEL.breadth_step +
      ' per extra chain, up to ' + MODEL.breadth_cap + '. Nothing is hardcoded by name: the same function scores every row.';
    var sel = document.getElementById('cat');
    var cats = {};
    DATA.rows.forEach(function (r) { (cats[r.category || 'Other'] = cats[r.category || 'Other'] || []).push(r); });
    Object.keys(cats).sort().forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c + ' (' + cats[c].length + ')'; sel.appendChild(o);
    });
    var strip = document.getElementById('cats');
    Object.keys(cats).sort(function (a, b) { return cats[b].length - cats[a].length; }).forEach(function (c) {
      var rows = cats[c].slice().sort(function (x, y) { return y.implied_value_usd - x.implied_value_usd; });
      var chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'chip'; chip.dataset.cat = c;
      chip.innerHTML = '<b>' + esc(c) + '</b> ' + rows.length + ' · med ' + money(med(rows.map(function (r) { return r.implied_value_usd; }))) + ' <small>top: ' + esc(rows[0].name) + '</small>';
      chip.addEventListener('click', function () {
        state.cat = state.cat === c ? '' : c;
        sel.value = state.cat;
        document.querySelectorAll('.chip').forEach(function (el) { el.classList.toggle('on', el.dataset.cat === state.cat); });
        render();
      });
      strip.appendChild(chip);
    });
  })();

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.cat && (r.category || 'Other') !== state.cat) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var scored = rows.map(function (r) {
      // At the board's own weights the table shows the board's exact values; only a moved
      // sandbox slider recomputes them (and says so).
      return { r: r, v: sandboxChanged ? impliedOf(r).implied : r.implied_value_usd };
    });
    var sort = state.sort;
    scored.sort(function (a, b) {
      if (sort === 'tvl') return b.r.tvl_usd - a.r.tvl_usd;
      if (sort === 'growth') return (b.r.change_7d == null ? -1e9 : b.r.change_7d) - (a.r.change_7d == null ? -1e9 : a.r.change_7d);
      if (sort === 'age') return (b.r.age_days == null ? -1 : b.r.age_days) - (a.r.age_days == null ? -1 : a.r.age_days);
      if (sort === 'name') return a.r.name.localeCompare(b.r.name);
      return b.v - a.v;
    });
    return scored;
  }

  function render() {
    document.getElementById('tab-pre').classList.toggle('active', state.tab === 'pre');
    document.getElementById('tab-live').classList.toggle('active', state.tab === 'live');
    if (state.tab === 'live') { renderLive(); return; }
    var scored = filteredRows();
    if (!scored.length) { board.innerHTML = '<p class="empty">Nothing matches. Clear the search or the category.</p>'; return; }
    var html = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="num">TVL</th><th class="num">7d</th><th class="num hide-sm">Age</th><th class="num">Implied value</th></tr></thead><tbody>';
    scored.forEach(function (s, i) {
      var r = s.r;
      var cls = r.change_7d == null ? '' : r.change_7d >= 0 ? 'up' : 'down';
      html += '<tr data-slug="' + esc(r.slug) + '"><td class="' + (r.rank === 1 ? 'top1' : '') + '">' + (sandboxChanged ? i + 1 : r.rank) + '</td>' +
        '<td><b>' + esc(r.name) + '</b><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num ' + cls + '">' + pct(r.change_7d) + '</td>' +
        '<td class="num hide-sm">' + age(r.age_days) + '</td><td class="num"><b>' + money(s.v) + '</b></td></tr>';
    });
    board.innerHTML = html + '</tbody></table>';
    board.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.dataset.slug); });
    });
  }

  function renderLive() {
    var rows = DATA.live.slice().sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0); });
    var html = '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap/TVL</th><th class="num">7d</th></tr></thead><tbody>';
    rows.forEach(function (r, i) {
      var ratio = r.mcap_usd != null && r.tvl_usd > 0 ? (r.mcap_usd / r.tvl_usd).toFixed(2) : '—';
      var cls = r.change_7d == null ? '' : r.change_7d >= 0 ? 'up' : 'down';
      html += '<tr><td>' + (i + 1) + '</td><td><b>' + esc(r.name) + '</b><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + (r.mcap_usd == null ? '—' : money(r.mcap_usd)) + '</td><td class="num">' + ratio + '</td>' +
        '<td class="num ' + cls + '">' + pct(r.change_7d) + '</td></tr>';
    });
    board.innerHTML = html + '</tbody></table><p class="note">Live-token protocols already trade, so the board shows the market\'s own value — these are the category multiples\' source, not ranked rows.</p>';
  }

  function openDetail(slug) {
    var r = rowBySlug(slug);
    if (!r) return;
    var v = impliedOf(r);
    var steps = farmSteps(r);
    var note = sandboxChanged ? '<p class="note changed">Sandbox is on: recomputed implied value ' + money(v.implied) +
      ' (board: ' + money(r.implied_value_usd) + '). The board itself is unchanged.</p>' : '';
    document.getElementById('detail-body').innerHTML =
      '<h2>' + esc(r.name) + '</h2><p class="slug">rank #' + r.rank + ' · ' + esc(r.slug) + ' · defillama.com/protocol/' + esc(r.slug) + '</p>' +
      '<dl><dt>Category</dt><dd>' + esc(r.category || '—') + '</dd><dt>Chains</dt><dd>' + esc(r.chains.join(', ')) + '</dd>' +
      '<dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd><dt>7-day change</dt><dd>' + pct(r.change_7d) + '</dd>' +
      '<dt>Age</dt><dd>' + age(r.age_days) + '</dd><dt>Category multiple</dt><dd>' + r.category_multiple.toFixed(3) + '×</dd>' +
      '<dt>Growth multiplier</dt><dd>' + r.growth_multiplier.toFixed(3) + '×</dd><dt>Maturity multiplier</dt><dd>' + r.maturity_multiplier.toFixed(3) + '×</dd>' +
      '<dt>Breadth multiplier</dt><dd>' + r.breadth_multiplier.toFixed(3) + '×</dd><dt>Implied value</dt><dd><b>' + money(r.implied_value_usd) + '</b></dd></dl>' +
      note + '<h3>Farm plan</h3><ol>' + steps.map(function (s) {
        return '<li>' + esc(s.text) + '<small>Cost: ' + esc(s.cost) + ' · Time: ' + esc(s.time) + '</small></li>';
      }).join('') + '</ol>';
    var d = document.getElementById('detail');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    // showModal focuses the Close button at the bottom, which scrolls the dialog's content
    // down and hides the title: put the scroll back at the top.
    d.scrollTop = 0;
  }

  document.getElementById('detail-close').addEventListener('click', function () {
    var d = document.getElementById('detail');
    if (typeof d.close === 'function') d.close(); else d.removeAttribute('open');
  });
  document.getElementById('detail').addEventListener('click', function (e) {
    if (e.target === this) { if (typeof this.close === 'function') this.close(); }
  });
  document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; render(); });
  document.getElementById('cat').addEventListener('change', function (e) {
    state.cat = e.target.value;
    document.querySelectorAll('.chip').forEach(function (el) { el.classList.toggle('on', el.dataset.cat === state.cat); });
    render();
  });
  document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
  document.getElementById('tab-pre').addEventListener('click', function () { state.tab = 'pre'; render(); });
  document.getElementById('tab-live').addEventListener('click', function () { state.tab = 'live'; render(); });

  function bindSlider(id, key, labelId, fmt) {
    document.getElementById(id).addEventListener('input', function (e) {
      state[key] = parseFloat(e.target.value);
      document.getElementById(labelId).textContent = fmt(state[key]);
      sandboxChanged = state.gw !== MODEL.growth_weight || state.mr !== MODEL.maturity_range || state.bs !== MODEL.breadth_step;
      var note = document.getElementById('sandbox-note');
      note.textContent = sandboxChanged
        ? 'Sandbox on: the table is re-sorted by recomputed values. The board in board.json is unchanged.'
        : 'Showing the board\'s own values. The sandbox never changes board.json.';
      note.classList.toggle('changed', sandboxChanged);
      render();
    });
  }
  bindSlider('gw', 'gw', 'gw-v', function (v) { return v.toFixed(2); });
  bindSlider('mr', 'mr', 'mr-v', function (v) { return v.toFixed(2); });
  bindSlider('bs', 'bs', 'bs-v', function (v) { return v.toFixed(3); });
  document.getElementById('reset').addEventListener('click', function () {
    state.gw = MODEL.growth_weight; state.mr = MODEL.maturity_range; state.bs = MODEL.breadth_step;
    document.getElementById('gw').value = state.gw; document.getElementById('mr').value = state.mr; document.getElementById('bs').value = state.bs;
    document.getElementById('gw-v').textContent = state.gw.toFixed(2);
    document.getElementById('mr-v').textContent = state.mr.toFixed(2);
    document.getElementById('bs-v').textContent = state.bs.toFixed(3);
    sandboxChanged = false;
    var note = document.getElementById('sandbox-note');
    note.textContent = 'Showing the board\'s own values. The sandbox never changes board.json.';
    note.classList.remove('changed');
    render();
  });

  // Deep links: #q=…, #category=…, #p=<slug> opens the detail on load — and on hash change.
  function applyHash() {
    var h = location.hash.replace(/^#/, '');
    var params = new URLSearchParams(h);
    state.q = params.get('q') || '';
    state.cat = params.get('category') || '';
    document.getElementById('q').value = state.q;
    document.getElementById('cat').value = state.cat;
    document.querySelectorAll('.chip').forEach(function (el) { el.classList.toggle('on', el.dataset.cat === state.cat); });
    render();
    if (params.get('p')) openDetail(params.get('p'));
    else {
      var d = document.getElementById('detail');
      if (d.open && typeof d.close === 'function') d.close();
    }
  }
  window.addEventListener('hashchange', applyHash);
  applyHash();
})();
