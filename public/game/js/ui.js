/* Everything on screen: building the page, drawing each frame, handling clicks, saving. */
(function () {
  'use strict';
  const { Data, Game, fmt, Sound } = window.NNW;
  const { VENTURES, AGENTS, UPGRADES, WEIGHT_UPGRADES, PARADIGM, RESEARCH, HYPE, WIRE } = Data;

  const SAVE_KEY = 'neural-net-worth.save';
  const TOKENS = 16;          // segments in each progress bar
  const STREAM_BELOW = 0.25;  // runs faster than this are shown as a steady stream
  const AWAY_AFTER = 120;     // a gap this long (seconds) counts as time away
  const RETRAIN_MIN = 100;    // enough to afford Fine-tuning; resets for fewer cost more than they return

  const ICONS = [
    '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.6 7.6 8.4 6 8.4-6"/>',
    '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 10h.01M12 10h.01M15.5 10h.01"/>',
    '<rect x="2.5" y="6.5" width="19" height="11" rx="2.5"/><path d="M6 10.2h.01M9 10.2h.01M12 10.2h.01M15 10.2h.01M18 10.2h.01M7.5 14h9"/>',
    '<rect x="3.5" y="4" width="17" height="10" rx="2.5"/><path d="m10.5 7 3.5 2-3.5 2zM5 17.5h14M7.5 20.5h9"/>',
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
    '<path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5l-3 14"/>',
    '<path d="M5 11.5 6.6 7a2 2 0 0 1 1.9-1.4h7a2 2 0 0 1 1.9 1.4l1.6 4.5"/><rect x="3.5" y="11.5" width="17" height="6" rx="2"/><path d="M7 14.5h.01M17 14.5h.01M6.5 17.5v2M17.5 17.5v2"/>',
    '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4.6M9.5 12.8h.01M14.5 12.8h.01M10 16h4M2.8 12.5v3M21.2 12.5v3"/><circle cx="12" cy="3.6" r="1"/>',
    '<rect x="4" y="3.5" width="16" height="5" rx="1.5"/><rect x="4" y="9.5" width="16" height="5" rx="1.5"/><rect x="4" y="15.5" width="16" height="5" rx="1.5"/><path d="M7 6h.01M7 12h.01M7 18h.01M11 6h6M11 12h6M11 18h6"/>',
    '<path d="M12 3c.6 4.6 2.4 7.4 9 9-6.6 1.6-8.4 4.4-9 9-.6-4.6-2.4-7.4-9-9 6.6-1.6 8.4-4.4 9-9z"/><circle cx="12" cy="12" r="1.3"/>',
  ];

  const $ = (sel, rootEl) => (rootEl || document).querySelector(sel);

  // Only touch the DOM when a value actually changed.
  function setText(node, text) {
    if (node._text !== text) { node._text = text; node.textContent = text; }
  }
  function setClass(node, cls, on) {
    on = !!on;
    const key = '_c_' + cls;
    if (node[key] !== on) { node[key] = on; node.classList.toggle(cls, on); }
  }
  function setAble(btn, can) {
    setClass(btn, 'can', can);
    const v = can ? 'false' : 'true';
    if (btn._dis !== v) { btn._dis = v; btn.setAttribute('aria-disabled', v); }
  }
  function plural(n, word) { return n === 1 ? word : word + 's'; }

  let game;
  const rows = [];
  const agentRows = [];
  let upgradeRows = [];
  let weightRows = [];
  let researchRows = [];
  let activeTab = 'agents';
  let retrainArmed = false;
  let shiftArmed = false;
  let wipeArmed = false;

  /* ---------- storage ---------- */

  function readSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, game.serialize()); } catch (e) { /* storage unavailable */ }
  }

  /* ---------- building the page ---------- */

  function tokenPattern(seed) {
    let x = seed * 7919 + 13;
    const out = [];
    for (let k = 0; k < TOKENS; k++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      out.push(2 + ((x >> 8) % 5));
    }
    return out;
  }

  function buildVentures() {
    const list = $('#ventures');
    VENTURES.forEach((v, i) => {
      const li = document.createElement('li');
      li.className = 'venture';
      li.style.setProperty('--hue', v.hue);
      const tokens = tokenPattern(i).map((w) => '<i style="flex-grow:' + w + '"></i>').join('');
      li.innerHTML =
        '<button class="run" data-run="' + i + '" aria-label="Run ' + v.name + ' once">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[i] + '</svg><span class="run-tag"></span></button>' +
        '<div class="who"><h3>' + v.name + '</h3><p class="owned"></p>' +
          '<div class="mile" aria-hidden="true"><i></i></div></div>' +
        '<div class="stream"><div class="tokens" aria-hidden="true">' + tokens + '</div>' +
          '<p class="stream-meta"><span class="rev"></span><span class="time"></span></p>' +
          '<p class="blurb">' + v.blurb + '</p></div>' +
        '<button class="buy" data-buy="' + i + '"><span class="buy-n"></span><span class="buy-cost"></span></button>';
      list.appendChild(li);
      rows.push({
        li, run: $('.run', li), tag: $('.run-tag', li), owned: $('.owned', li), mile: $('.mile i', li),
        tokenBox: $('.tokens', li), tokens: Array.from(li.querySelectorAll('.tokens i')),
        rev: $('.rev', li), time: $('.time', li), buy: $('.buy', li),
        buyN: $('.buy-n', li), buyCost: $('.buy-cost', li), lit: 0,
      });
    });
  }

  function buildAgents() {
    const list = $('#agents');
    AGENTS.forEach((a, i) => {
      const li = document.createElement('li');
      li.className = 'item';
      li.style.setProperty('--hue', VENTURES[i].hue);
      li.innerHTML =
        '<div class="item-text"><h4>' + a.name + '</h4><p class="for">Runs ' + VENTURES[i].name + '</p>' +
          '<p class="line">' + a.line + '</p></div>' +
        '<button class="buy small" data-agent="' + i + '"><span class="buy-n">Hire</span>' +
          '<span class="buy-cost">' + fmt.money(a.cost) + '</span></button>' +
        '<p class="done-tag">On the job</p>';
      list.appendChild(li);
      agentRows.push({ li, btn: $('.buy', li) });
    });
  }

  function upgradeEffect(u) {
    const what = u.target === 'all' ? 'All profit' : VENTURES[u.target].name + ' profit';
    return what + ' ' + fmt.multiplier(u.mult);
  }

  function rebuildUpgrades() {
    const list = $('#upgrades');
    list.textContent = '';
    upgradeRows = [];
    const open = UPGRADES.filter((u) => !game.s.upgrades[u.id]);
    open.slice(0, 8).forEach((u) => {
      const li = document.createElement('li');
      li.className = 'item';
      if (u.target !== 'all') li.style.setProperty('--hue', VENTURES[u.target].hue);
      else li.classList.add('plain');
      li.innerHTML =
        '<div class="item-text"><h4>' + u.name + '</h4><p class="for">' + upgradeEffect(u) + '</p></div>' +
        '<button class="buy small" data-upgrade="' + u.id + '"><span class="buy-n">Buy</span>' +
          '<span class="buy-cost">' + fmt.money(u.cost) + '</span></button>';
      list.appendChild(li);
      upgradeRows.push({ btn: $('.buy', li), cost: u.cost });
    });
    const bought = UPGRADES.length - open.length;
    $('#upgrades-note').textContent = open.length === 0
      ? 'Every upgrade is bought. Retrain to buy them all again, faster.'
      : bought + ' of ' + UPGRADES.length + ' bought. ' +
        (open.length > 8 ? 'The next ' + (open.length - 8) + ' appear as you buy these.' : '');
  }

  function rebuildWeightUpgrades() {
    const list = $('#weight-upgrades');
    list.textContent = '';
    weightRows = [];
    WEIGHT_UPGRADES.forEach((u) => {
      const owned = !!game.s.weightUpgrades[u.id];
      const li = document.createElement('li');
      li.className = 'item plain' + (owned ? ' done' : '');
      const effect = u.kind === 'all'
        ? 'All profit ' + fmt.multiplier(u.mult)
        : 'Each weight gives ' + Math.round(u.add * 100) + '% more profit';
      li.innerHTML =
        '<div class="item-text"><h4>' + u.name + '</h4><p class="for">' + effect + '</p></div>' +
        '<button class="buy small rose" data-wupgrade="' + u.id + '"><span class="buy-n">Buy</span>' +
          '<span class="buy-cost">' + fmt.number(u.cost) + ' weights</span></button>' +
        '<p class="done-tag">Installed</p>';
      list.appendChild(li);
      if (!owned) weightRows.push({ btn: $('.buy', li), cost: u.cost });
    });
  }

  function rebuildResearch() {
    const list = $('#research');
    list.textContent = '';
    researchRows = [];
    RESEARCH.forEach((r) => {
      const level = game.s.research[r.id] || 0;
      const done = level > 0 && !r.growth;
      const cost = game.researchCost(r.id);
      const li = document.createElement('li');
      li.className = 'item ice' + (done ? ' done' : '');
      li.innerHTML =
        '<div class="item-text"><h4>' + r.name + '</h4><p class="for">' + r.text + '</p>' +
          (r.growth && level ? '<p class="for level">Researched ' + level + ' ' + plural(level, 'time') + '</p>' : '') + '</div>' +
        '<button class="buy small ice" data-research="' + r.id + '"><span class="buy-n">Research</span>' +
          '<span class="buy-cost">' + fmt.number(cost) + ' ' + plural(cost, 'breakthrough') + '</span></button>' +
        (r.toggle
          ? '<button class="switch" role="switch" data-auto="' + r.id + '" aria-label="' + r.name + '" aria-checked="' +
              (game.s.auto[r.id] ? 'true' : 'false') + '">' + (game.s.auto[r.id] ? 'On' : 'Off') + '</button>'
          : '<p class="done-tag">Researched</p>');
      list.appendChild(li);
      if (!done) researchRows.push({ btn: $('.buy', li), cost });
    });
  }

  /* ---------- drawing ---------- */

  function renderVenture(i) {
    const r = rows[i];
    const v = game.s.ventures[i];
    const auto = game.s.agents[i];
    const launched = v.owned > 0;
    const T = game.cycleTime(i);
    const streaming = launched && auto && T < STREAM_BELOW;
    const busy = launched && (auto || v.running);

    setClass(r.li, 'locked', !launched);
    setClass(r.li, 'auto', launched && auto);
    setClass(r.li, 'busy', busy);
    setClass(r.tokenBox, 'streaming', streaming);
    setText(r.tag, !launched ? '' : auto ? 'Auto' : v.running ? 'Running' : 'Run');
    const idle = launched && !auto && !v.running;
    setClass(r.run, 'ready', idle);
    if (r.run._idle !== idle) { r.run._idle = idle; r.run.setAttribute('aria-disabled', idle ? 'false' : 'true'); }

    if (launched) {
      const next = game.nextMilestone(i);
      let ownedText = fmt.number(v.owned) + ' owned';
      if (next) {
        ownedText += ', ' + (next.kind === 'speed' ? 'double speed' : 'profit ' + fmt.multiplier(next.mult)) +
          ' at ' + fmt.number(next.count);
        const prev = game.prevMilestoneCount(i);
        const pct = Math.round(((v.owned - prev) / (next.count - prev)) * 100);
        if (r.mile._w !== pct) { r.mile._w = pct; r.mile.style.width = pct + '%'; }
      }
      setText(r.owned, ownedText);

      const revenue = game.cycleRevenue(i) * game.boost;
      if (streaming) {
        setText(r.rev, fmt.money(revenue / T) + ' per second');
        setText(r.time, '');
      } else {
        setText(r.rev, fmt.money(revenue) + ' per run');
        setText(r.time, fmt.duration(busy ? Math.max(0, T - v.progress) : T));
      }
    } else {
      setText(r.owned, 'Not launched yet');
    }

    const lit = streaming ? TOKENS : busy ? Math.min(TOKENS, Math.floor((v.progress / T) * TOKENS)) : 0;
    if (lit !== r.lit) {
      r.lit = lit;
      for (let k = 0; k < TOKENS; k++) r.tokens[k].classList.toggle('on', k < lit);
    }

    const n = game.buyCount(i);
    const cost = game.costOf(i, n);
    setText(r.buyN, !launched && n === 1 ? 'Launch' : 'Buy ' + fmt.number(n));
    setText(r.buyCost, fmt.money(cost));
    setAble(r.buy, game.canAfford(cost));
  }

  let lastSlow = 0;

  function render(now) {
    const s = game.s;
    const cash = fmt.parts(s.cash, true);
    setText($('#cash-num'), cash.num);
    setText($('#cash-unit'), cash.unit);
    setText($('#rate'), fmt.money(game.incomePerSecond()));

    for (let i = 0; i < VENTURES.length; i++) renderVenture(i);

    let agentDot = false;
    agentRows.forEach((r, i) => {
      const hired = s.agents[i];
      const can = !hired && s.ventures[i].owned > 0 && game.canAfford(AGENTS[i].cost);
      setClass(r.li, 'done', hired);
      setClass(r.li, 'locked', !hired && s.ventures[i].owned < 1);
      setAble(r.btn, can);
      if (can) agentDot = true;
    });
    $('#tab-agents .dot').hidden = !agentDot;

    let upgradeDot = false;
    for (const r of upgradeRows) {
      const can = game.canAfford(r.cost);
      setAble(r.btn, can);
      if (can) upgradeDot = true;
    }
    $('#tab-upgrades .dot').hidden = !upgradeDot;

    for (const r of weightRows) setAble(r.btn, r.cost <= s.weights);

    const pending = game.pendingWeights();
    $('#tab-retrain .dot').hidden = !retrainWorthIt(pending);

    const breakthroughs = game.pendingBreakthroughs();
    let researchDot = shiftWorthIt(breakthroughs);
    for (const r of researchRows) {
      const can = r.cost <= s.breakthroughs;
      setAble(r.btn, can);
      if (can) researchDot = true;
    }
    $('#tab-research').hidden = !researchOpen();
    $('#tab-research .dot').hidden = !researchDot;

    renderHype();
    renderSeed();

    if (now - lastSlow > 400) {
      lastSlow = now;
      renderRetrain(pending);
      renderResearch(breakthroughs);
      renderSynergy();
      if (activeTab === 'stats') renderStats();
      document.title = 'Neural Net Worth (' + fmt.money(s.cash) + ')';
    }
  }

  function renderSynergy() {
    const g = game.nextSynergy();
    setText($('#synergy'), g
      ? 'Own ' + g.count + ' of every venture to double all profit. Your smallest holding is ' + game.d.minOwned + '.'
      : 'Every company-wide boost is unlocked.');
  }

  // A reset pays off once it at least doubles your weights, and never for a handful.
  function retrainWorthIt(pending) {
    return pending >= RETRAIN_MIN && pending >= game.s.weights + game.s.weightsSpent;
  }

  function renderRetrain(pending) {
    const s = game.s;
    const d = game.d;
    setText($('#per-weight'), Math.round(d.perWeight * 100) + '%');
    setText($('#weights-held'), fmt.number(s.weights));
    setText($('#weights-bonus'), fmt.multiplier(Math.round(d.weightMult * 100) / 100));
    setText($('#weights-pending'), fmt.number(pending));

    const btn = $('#retrain');
    let note;
    if (pending < 1) {
      const need = Math.max(0, game.lifetimeForNextWeight() - s.lifetime);
      note = 'Earn ' + fmt.money(need) + ' more to form your ' + (s.weights + s.weightsSpent > 0 ? 'next' : 'first') + ' weight.';
      retrainArmed = false;
    } else {
      const after = 1 + (s.weights + pending) * d.perWeight;
      note = 'Retraining now takes profit from weights from ' + fmt.multiplier(Math.round(d.weightMult * 100) / 100) +
        ' to ' + fmt.multiplier(Math.round(after * 100) / 100) + '. You lose cash, ventures, agents and upgrades.';
      if (!retrainWorthIt(pending)) {
        const goal = Math.max(RETRAIN_MIN, s.weights + s.weightsSpent);
        note = 'Too early. ' + note + ' Keep building until at least ' + fmt.number(goal) + ' are ready to claim.';
      }
    }
    setText($('#retrain-note'), note);
    setClass(btn, 'can', retrainWorthIt(pending));
    const blocked = pending >= 1 ? 'false' : 'true';
    if (btn._dis !== blocked) { btn._dis = blocked; btn.setAttribute('aria-disabled', blocked); }
    setText(btn, pending < 1 ? 'Nothing to claim yet'
      : retrainArmed ? 'Yes, start over with ' + fmt.number(pending) + ' new ' + plural(pending, 'weight')
      : 'Retrain and claim ' + fmt.number(pending) + ' ' + plural(pending, 'weight'));
    $('#retrain-cancel').hidden = !retrainArmed;
  }

  /* ---------- research: the reset above retraining ---------- */

  // The tab stays out of the way until the player is getting close to it.
  function researchOpen() {
    return game.totalBreakthroughs() > 0 || game.s.stats.paradigms > 0 ||
      game.totalWeightsEarned() >= PARADIGM.unlock / 10;
  }

  // Worth it once it pays a handful and one of these holds: it pays at least half
  // as many as you have ever earned, it pays enough to finish the game, or the run
  // has stopped producing new ones. Late on, each run levels off far below "half".
  const SHIFT_STALL = 300;      // seconds without a new breakthrough
  const shiftRise = { pending: -1, at: 0 };
  function shiftGoal() { return Math.max(5, Math.ceil(game.totalBreakthroughs() / 2)); }
  function shiftStalled(pending) {
    const t = game.s.stats.playtime;
    if (pending !== shiftRise.pending || t < shiftRise.at) { shiftRise.pending = pending; shiftRise.at = t; }
    return t - shiftRise.at >= SHIFT_STALL;
  }
  function shiftFinishes(pending) {
    const s = game.s;
    return !s.research.agi && s.breakthroughs < game.researchCost('agi') &&
      s.breakthroughs + pending >= game.researchCost('agi');
  }
  function shiftWorthIt(pending) {
    const stalled = shiftStalled(pending);
    if (pending < 5) return false;
    return pending >= shiftGoal() || shiftFinishes(pending) || stalled;
  }

  function renderResearch(pending) {
    const s = game.s;
    const total = game.totalBreakthroughs();
    const bonus = (n) => fmt.multiplier(1 + n * PARADIGM.perBreakthrough);
    setText($('#per-breakthrough'), Math.round(PARADIGM.perBreakthrough * 100) + '%');
    setText($('#bt-held'), fmt.number(s.breakthroughs));
    setText($('#bt-bonus'), bonus(total));
    setText($('#bt-pending'), fmt.number(pending));

    const formed = game.totalWeightsEarned();
    let note;
    if (pending < 1) {
      note = 'Form ' + fmt.number(PARADIGM.unlock) + ' weights in one paradigm to earn breakthroughs. ' +
        'You have formed ' + fmt.number(formed) + ', counting the ones ready to claim.';
      shiftArmed = false;
    } else {
      note = 'Shifting now takes profit from breakthroughs from ' + bonus(total) + ' to ' + bonus(total + pending) +
        '. You lose cash, ventures, agents, upgrades, every weight and everything bought with weights. Research stays. ' +
        'One more breakthrough takes ' + fmt.number(game.weightsForNextBreakthrough()) + ' weights formed; you have ' +
        fmt.number(formed) + '.';
      if (!shiftWorthIt(pending)) {
        note = 'Too early. ' + note + ' Keep building until at least ' + fmt.number(shiftGoal()) +
          ' are ready to claim, or until five minutes pass without a new one.';
      } else if (shiftFinishes(pending)) {
        note = 'This shift pays enough to research General intelligence. ' + note;
      } else if (pending < shiftGoal()) {
        note = 'This paradigm has slowed down: no new breakthrough in five minutes. ' + note;
      }
    }
    setText($('#shift-note'), note);
    const btn = $('#shift');
    setClass(btn, 'can', shiftWorthIt(pending));
    const blocked = pending >= 1 ? 'false' : 'true';
    if (btn._dis !== blocked) { btn._dis = blocked; btn.setAttribute('aria-disabled', blocked); }
    setText(btn, pending < 1 ? 'Nothing to claim yet'
      : shiftArmed ? 'Yes, scrap everything for ' + fmt.number(pending) + ' ' + plural(pending, 'breakthrough')
      : 'Shift paradigm and claim ' + fmt.number(pending) + ' ' + plural(pending, 'breakthrough'));
    $('#shift-cancel').hidden = !shiftArmed;
  }

  function showEnding() {
    const s = game.s;
    $('#ending-time').textContent = fmt.duration(s.stats.finishedAt);
    $('#ending-shifts').textContent = fmt.number(s.stats.paradigms) + ' paradigm ' + plural(s.stats.paradigms, 'shift');
    $('#ending-earned').textContent = fmt.money(s.stats.allTime + s.lifetime);
    const dlg = $('#ending');
    if (!dlg.open) dlg.showModal();
  }

  function renderStats() {
    const s = game.s;
    const bought = Object.keys(s.upgrades).length;
    const figures = [
      ['Earned all time', fmt.money(s.stats.allTime + s.lifetime)],
      ['Earned since last retrain', fmt.money(s.runEarned)],
      ['Income from agents', fmt.money(game.incomePerSecond()) + ' per second'],
      ['Time played', fmt.duration(s.stats.playtime)],
      ['Runs started by hand', fmt.number(s.stats.manualRuns)],
      ['Agents on the job', s.agents.filter(Boolean).length + ' of ' + AGENTS.length],
      ['Upgrades bought', bought + ' of ' + UPGRADES.length],
      ['Hype waves caught', fmt.number(s.stats.hypes)],
      ['Lucky seeds caught', fmt.number(s.stats.seeds)],
      ['Retrains', fmt.number(s.stats.retrains)],
      ['Weights held', fmt.number(s.weights)],
      ['Weights spent', fmt.number(s.weightsSpent)],
    ];
    if (researchOpen()) {
      figures.splice(1, 0, ['Earned this paradigm', fmt.money(s.lifetime)]);
      figures.push(['Paradigm shifts', fmt.number(s.stats.paradigms)]);
      figures.push(['Breakthroughs earned', fmt.number(game.totalBreakthroughs())]);
    }
    if (s.stats.finishedAt > 0) figures.push(['Reached general intelligence after', fmt.duration(s.stats.finishedAt)]);
    const dl = $('#stats');
    if (dl.children.length !== figures.length) {
      dl.innerHTML = figures.map(() => '<div><dt></dt><dd></dd></div>').join('');
    }
    figures.forEach(([label, value], k) => {
      setText(dl.children[k].children[0], label);
      setText(dl.children[k].children[1], value);
    });
  }

  /* ---------- hype: a short boost you have to catch ---------- */

  const hype = { showAt: 0, hideAt: 0, offered: false };

  function scheduleHype() {
    hype.offered = false;
    hype.showAt = game.s.stats.playtime + HYPE.minGap + Math.random() * (HYPE.maxGap - HYPE.minGap);
  }

  function renderHype() {
    const s = game.s;
    const btn = $('#hype');
    const t = s.stats.playtime;
    if (s.boostLeft > 0) {
      btn.hidden = false;
      setClass(btn, 'active', true);
      setText(btn, 'Hype wave: all revenue ' + fmt.multiplier(s.boostMult) + ' for ' + Math.ceil(s.boostLeft) + 's');
      return;
    }
    setClass(btn, 'active', false);
    if (!hype.offered && t >= hype.showAt && s.lifetime >= 1000) {
      hype.offered = true;
      hype.hideAt = t + HYPE.window;
      Sound.play('ping');
    }
    if (hype.offered && t >= hype.hideAt) scheduleHype();
    btn.hidden = !hype.offered;
    if (hype.offered) setText(btn, 'Your demo is going viral. Ride the hype');
  }

  /* ---------- lucky seed: lands somewhere on the page, pays a random bonus ---------- */

  const SEED_SIZE = { w: 180, h: 84 };   // room to leave for the button, with its glow
  const seed = { offered: false, hideAt: 0, number: 0 };

  function scheduleSeed(soon) {
    const s = game.s;
    seed.offered = false;
    $('#seed').hidden = true;
    const pace = game.seedPace();
    s.seedAt = s.stats.playtime + (soon ? 45 + Math.random() * 45
      : pace.minGap + Math.random() * (pace.maxGap - pace.minGap));
  }

  // The due time lives in the save, so reloading the page neither loses a seed nor hurries one.
  function ensureSeed() {
    const s = game.s;
    seed.offered = false;
    $('#seed').hidden = true;
    if (!(s.seedAt > 0) || s.seedAt > s.stats.playtime + game.seedPace().maxGap) scheduleSeed(true);
  }

  function offerSeed() {
    const btn = $('#seed');
    const top = Math.max(12, $('.top').getBoundingClientRect().bottom);
    const maxX = Math.max(12, window.innerWidth - SEED_SIZE.w);
    const maxY = Math.max(top, window.innerHeight - SEED_SIZE.h);
    const life = game.seedPace().window;
    seed.offered = true;
    seed.hideAt = game.s.stats.playtime + life;
    seed.number = 1 + Math.floor(Math.random() * 9999);
    btn.style.left = Math.round(12 + Math.random() * (maxX - 12)) + 'px';
    btn.style.top = Math.round(top + Math.random() * (maxY - top)) + 'px';
    btn.style.setProperty('--life', life + 's');
    $('#seed-num').textContent = seed.number;
    btn.hidden = false;
    $('#live').textContent = 'A lucky seed appeared. Press L to catch it.';
    Sound.play('seed');
  }

  function renderSeed() {
    const s = game.s;
    const t = s.stats.playtime;
    if (seed.offered) {
      if (t >= seed.hideAt) scheduleSeed();
    } else if (t >= s.seedAt && s.lifetime >= 1000 && !document.querySelector('dialog[open]')) {
      offerSeed();
    }
    const surge = $('#surge');
    surge.hidden = !(s.surgeLeft > 0);
    if (s.surgeLeft > 0) {
      setText(surge, 'Benchmark surge: all revenue ' + fmt.multiplier(s.surgeMult) + ' for ' + Math.ceil(s.surgeLeft) + 's');
    }
  }

  function catchSeed() {
    if (!seed.offered) return;
    const btn = $('#seed');
    const box = btn.getBoundingClientRect();
    const res = game.catchSeed(Math.random());
    const prize = res.amount != null
      ? '+' + fmt.money(res.amount)
      : 'all revenue ' + fmt.multiplier(res.mult) + ' for ' + res.seconds + 's';
    Sound.play(res.id);
    announce('Seed ' + seed.number + ' ' + res.line + ': ' + prize);

    const pop = document.createElement('p');
    pop.className = 'seed-pop';
    pop.textContent = prize.charAt(0).toUpperCase() + prize.slice(1);
    pop.style.left = Math.min(Math.max(box.left + box.width / 2, 150), window.innerWidth - 150) + 'px';
    pop.style.top = (box.top + box.height / 2) + 'px';
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 1700);

    scheduleSeed();
    save();
  }

  /* ---------- small pieces ---------- */

  // The line under the cash total carries news headlines, and is interrupted
  // by announcements when something happens in the company.
  const wire = { queue: [], busy: false, order: [] };

  function showWire(text, hue, isEvent) {
    const el = $('#wire');
    el.classList.add('swap');
    setTimeout(() => {
      el.textContent = text;
      el.classList.toggle('event', !!isEvent);
      el.classList.toggle('plain', !!isEvent && hue == null);
      if (hue != null) el.style.setProperty('--hue', hue);
      el.classList.remove('swap');
    }, 300);
  }

  function nextHeadline() {
    if (wire.busy) return;
    if (!wire.order.length) wire.order = WIRE.map((_, k) => k).sort(() => Math.random() - 0.5);
    showWire(WIRE[wire.order.pop()]);
  }

  function pumpWire() {
    const item = wire.queue.shift();
    if (!item) { wire.busy = false; nextHeadline(); return; }
    wire.busy = true;
    showWire(item.text, item.hue, true);
    setTimeout(pumpWire, 2800);
  }

  function announce(text, hue) {
    $('#live').textContent = text;
    wire.queue.push({ text, hue });
    if (wire.queue.length > 3) wire.queue.shift();
    if (!wire.busy) pumpWire();
  }

  function showAway(result) {
    if (!(result.earned > 0)) return;
    $('#away-time').textContent = fmt.duration(result.seconds);
    $('#away-sum').textContent = fmt.money(result.earned);
    const dlg = $('#away');
    if (!dlg.open) dlg.showModal();
  }

  function selectTab(name) {
    activeTab = name;
    retrainArmed = false;
    shiftArmed = false;
    document.querySelectorAll('#tabs [role=tab]').forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
      $('#panel-' + tab.dataset.tab).hidden = !on;
    });
    if (name === 'stats') renderStats();
  }

  function syncSound() {
    const btn = $('#sound-toggle');
    btn.textContent = Sound.enabled ? 'Sound on' : 'Sound off';
    btn.setAttribute('aria-pressed', Sound.enabled ? 'true' : 'false');
  }

  function syncBuyModes() {
    document.querySelectorAll('#buy-modes button').forEach((b) => {
      const on = b.dataset.mode === game.s.buyMode;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function refreshAll() {
    rebuildUpgrades();
    rebuildWeightUpgrades();
    rebuildResearch();
    syncBuyModes();
    scheduleHype();
    ensureSeed();
    lastSlow = 0;
  }

  /* ---------- actions ---------- */

  function buyVenture(i) {
    const firstLaunch = game.s.ventures[i].owned < 1;
    const res = game.buy(i);
    if (!res) { Sound.play('deny'); return; }
    const v = VENTURES[i];
    Sound.play(res.synergies.length ? 'synergy' : res.milestones.length ? 'milestone' : firstLaunch ? 'launch' : 'buy', i);
    if (firstLaunch) announce(v.name + ' is live. ' + v.blurb, v.hue);
    if (res.milestones.length > 2) {
      announce(v.name + ' passed ' + res.milestones.length + ' boosts at once', v.hue);
    } else {
      res.milestones.forEach((m) => {
        announce(v.name + ' reached ' + fmt.number(m.count) + ': ' +
          (m.kind === 'speed' ? 'runs twice as fast' : 'profit ' + fmt.multiplier(m.mult)), v.hue);
      });
    }
    res.synergies.forEach((g) => announce('Every venture at ' + g.count + ': all profit ' + fmt.multiplier(g.mult)));
    save();
  }

  function onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.run != null) {
      const i = Number(t.dataset.run);
      if (game.run(i)) Sound.play('run', i);
      return;
    }
    if (t.dataset.buy != null) { buyVenture(Number(t.dataset.buy)); return; }
    if (t.dataset.agent != null) {
      const i = Number(t.dataset.agent);
      if (game.hireAgent(i)) {
        Sound.play('hire', i);
        announce(AGENTS[i].name + ' now runs ' + VENTURES[i].name, VENTURES[i].hue);
        save();
      } else if (!game.s.agents[i]) Sound.play('deny');
      return;
    }
    if (t.dataset.upgrade != null) {
      if (game.buyUpgrade(t.dataset.upgrade)) { Sound.play('upgrade'); rebuildUpgrades(); save(); }
      else Sound.play('deny');
      return;
    }
    if (t.dataset.wupgrade != null) {
      if (game.buyWeightUpgrade(t.dataset.wupgrade)) { Sound.play('upgrade'); rebuildWeightUpgrades(); lastSlow = 0; save(); }
      else Sound.play('deny');
      return;
    }
    if (t.dataset.research != null) {
      const id = t.dataset.research;
      if (game.buyResearch(id)) {
        Sound.play(id === 'agi' ? 'ending' : 'upgrade');
        rebuildResearch(); lastSlow = 0; save();
        if (id === 'agi') showEnding();
        else announce(RESEARCH.find((r) => r.id === id).name + ' researched.');
      } else Sound.play('deny');
      return;
    }
    if (t.dataset.auto != null) {
      game.s.auto[t.dataset.auto] = !game.s.auto[t.dataset.auto];
      rebuildResearch(); Sound.play('tick'); save();
      return;
    }
    if (t.dataset.mode != null) { game.s.buyMode = t.dataset.mode; syncBuyModes(); Sound.play('tick'); return; }
    if (t.dataset.tab != null) { selectTab(t.dataset.tab); Sound.play('tick'); return; }

    switch (t.id) {
      case 'seed': catchSeed(); break;
      case 'hype':
        if (game.s.boostLeft <= 0 && hype.offered) {
          game.startBoost(game.hypeMult(), HYPE.seconds);
          scheduleHype();
          Sound.play('hype');
        }
        break;
      case 'retrain':
        if (game.pendingWeights() < 1) { Sound.play('deny'); break; }
        if (!retrainArmed) { retrainArmed = true; lastSlow = 0; Sound.play('tick'); break; }
        {
          const gained = game.retrain();
          Sound.play('retrain');
          retrainArmed = false;
          refreshAll();
          save();
          announce('Retrained. ' + fmt.number(gained) + ' new ' + plural(gained, 'weight') + ' now lift all profit.');
          selectTab('agents');
        }
        break;
      case 'retrain-cancel':
        retrainArmed = false; lastSlow = 0;
        break;
      case 'shift':
        if (game.pendingBreakthroughs() < 1) { Sound.play('deny'); break; }
        if (!shiftArmed) { shiftArmed = true; lastSlow = 0; Sound.play('tick'); break; }
        {
          const gained = game.shiftParadigm();
          Sound.play('paradigm');
          shiftArmed = false;
          refreshAll();
          save();
          announce('Paradigm shift. ' + fmt.number(gained) + ' ' + plural(gained, 'breakthrough') +
            ' to spend, and all profit is ' + fmt.multiplier(1 + game.totalBreakthroughs() * PARADIGM.perBreakthrough) + ' for good.');
        }
        break;
      case 'shift-cancel':
        shiftArmed = false; lastSlow = 0;
        break;
      case 'sound-toggle':
        Sound.setEnabled(!Sound.enabled);
        syncSound();
        Sound.play('tick');
        break;
      case 'open-settings':
        wipeArmed = false;
        $('#volume').value = Math.round(Sound.volume * 100);
        $('#wipe').textContent = 'Erase all progress';
        $('#save-msg').textContent = '';
        $('#save-text').value = '';
        $('#settings').showModal();
        break;
      case 'save-export': exportSave(); break;
      case 'save-import': importSave(); break;
      case 'wipe':
        if (!wipeArmed) { wipeArmed = true; t.textContent = 'Click again to erase everything'; break; }
        try { localStorage.removeItem(SAVE_KEY); } catch (err) { /* ignore */ }
        game = new Game(null);
        refreshAll();
        save();
        $('#settings').close();
        announce('Progress erased. Back to one spam filter.');
        break;
    }
  }

  function exportSave() {
    const box = $('#save-text');
    const msg = $('#save-msg');
    box.value = btoa(game.serialize());
    box.select();
    const fallback = () => {
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      msg.textContent = ok ? 'Save code copied.' : 'Select the code above and copy it.';
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(box.value).then(() => { msg.textContent = 'Save code copied.'; }, fallback);
    } else fallback();
  }

  function importSave() {
    const msg = $('#save-msg');
    const text = $('#save-text').value.trim();
    let raw = null;
    try { raw = JSON.parse(atob(text)); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ventures)) {
      msg.textContent = 'That code could not be read. Nothing was changed.';
      return;
    }
    raw.lastSeen = Date.now();
    game = new Game(raw);
    refreshAll();
    save();
    msg.textContent = 'Save loaded.';
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    if (e.key >= '0' && e.key <= '9') {
      const i = e.key === '0' ? 9 : Number(e.key) - 1;
      if (game.run(i)) Sound.play('run', i);
    } else if (e.key === 'l' || e.key === 'L') {
      catchSeed();
    } else if (e.key === 'm' || e.key === 'M') {
      Sound.setEnabled(!Sound.enabled);
      syncSound();
      Sound.play('tick');
    }
  }

  // Arrow keys move between tabs, as people expect from a tab list.
  function onTabKey(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const tabs = Array.from(document.querySelectorAll('#tabs [role=tab]')).filter((tab) => !tab.hidden);
    const at = tabs.findIndex((tab) => tab.dataset.tab === activeTab);
    const next = tabs[(at + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    selectTab(next.dataset.tab);
    next.focus();
  }

  /* ---------- the loop ---------- */

  let lastTick = Date.now();

  function step() {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!(dt > 0)) return;
    // A long gap means the tab slept or the laptop lid was shut.
    if (dt >= AWAY_AFTER) { showAway(game.offline(dt)); rebuildUpgrades(); return; }
    const byHand = [];
    game.s.ventures.forEach((v, i) => { if (v.running) byHand.push(i); });
    const upgradesBefore = Object.keys(game.s.upgrades).length;
    const retrainsBefore = game.s.stats.retrains;
    const weightsBefore = game.s.weights;
    game.tick(dt);
    // Automation from research may have bought upgrades or retrained during the tick.
    if (game.s.stats.retrains !== retrainsBefore) {
      const gained = game.s.weights - weightsBefore;
      rebuildUpgrades(); lastSlow = 0; retrainArmed = false;
      Sound.play('retrain');
      announce('Training pipeline retrained. ' + fmt.number(gained) + ' new ' + plural(gained, 'weight') + '.');
    } else if (Object.keys(game.s.upgrades).length !== upgradesBefore) {
      rebuildUpgrades();
    }
    // Only hand-started runs chime. Agents work silently, or it would never stop.
    for (const i of byHand) if (!game.s.ventures[i].running && !game.s.agents[i]) { Sound.play('payout', i); break; }
  }

  function frame(now) {
    step();
    render(now);
    requestAnimationFrame(frame);
  }

  function start() {
    const raw = readSave();
    const now = Date.now();
    game = new Game(raw, now);
    let away = null;
    if (raw) {
      const gap = (now - game.s.lastSeen) / 1000;
      if (gap > 0) away = game.offline(gap);
    }

    Sound.load();
    syncSound();
    $('#volume').addEventListener('input', (e) => {
      Sound.setVolume(Number(e.target.value) / 100);
      Sound.play('buy', 4);
    });

    buildVentures();
    buildAgents();
    refreshAll();
    selectTab('agents');

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    $('#tabs').addEventListener('keydown', onTabKey);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
    setInterval(save, 10000);
    setInterval(step, 250);   // keeps earning while the tab is in the background
    $('#wire').textContent = WIRE[Math.floor(Math.random() * WIRE.length)];
    setInterval(nextHeadline, 14000);

    if (away && away.seconds >= 60) showAway(away);
    if (!raw) announce('Press Run on the Spam Filter to earn your first dollar.', VENTURES[0].hue);
    lastTick = Date.now();
    requestAnimationFrame(frame);

    window.NNW.game = () => game;   // handy in the browser console
  }

  start();
})();
