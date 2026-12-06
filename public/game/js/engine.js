/* Game rules. No DOM in here, so it runs under Node for tests and balance sims. */
(function (root) {
  'use strict';
  const NNW = (root.NNW = root.NNW || {});
  const { VENTURES, AGENTS, MILESTONES, SYNERGIES, UPGRADES, WEIGHT_UPGRADES, PRESTIGE, PARADIGM, RESEARCH, HYPE, LUCKY } = NNW.Data;

  const N = VENTURES.length;
  const CASH_CAP = 1e300;
  const MAX_OFFLINE = 30 * 86400;
  const BUY_MODES = ['1', '10', '100', 'next', 'max'];

  const upgradeById = new Map(UPGRADES.map((u) => [u.id, u]));
  const weightUpgradeById = new Map(WEIGHT_UPGRADES.map((u) => [u.id, u]));
  const researchById = new Map(RESEARCH.map((r) => [r.id, r]));

  function freshVentures() {
    return VENTURES.map((_, i) => ({ owned: i === 0 ? 1 : 0, progress: 0, running: false }));
  }

  function freshState(now) {
    return {
      version: 1,
      cash: 0,
      lifetime: 0,
      runEarned: 0,
      weights: 0,
      weightsSpent: 0,
      ventures: freshVentures(),
      agents: VENTURES.map(() => false),
      upgrades: {},
      weightUpgrades: {},
      breakthroughs: 0,
      breakthroughsSpent: 0,
      research: {},           // research id -> how many times it has been bought
      auto: { growth: true, autotrain: true },   // on/off switches for automation the player owns
      buyMode: '1',
      boostLeft: 0,
      boostMult: 1,
      surgeLeft: 0,
      surgeMult: 1,
      seedAt: 0,              // play time at which the next lucky seed is due
      stats: { started: now, playtime: 0, retrains: 0, manualRuns: 0, hypes: 0, seeds: 0,
        paradigms: 0, allTime: 0, finishedAt: 0 },
      lastSeen: now,
    };
  }

  const num = (x, fallback) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : fallback);

  // Rebuilds a state from untrusted saved data, keeping only what is valid.
  function sanitize(raw, now) {
    const s = freshState(now);
    if (!raw || typeof raw !== 'object') return s;
    s.cash = Math.min(num(raw.cash, 0), CASH_CAP);
    s.lifetime = Math.min(num(raw.lifetime, 0), CASH_CAP);
    s.runEarned = Math.min(num(raw.runEarned, 0), CASH_CAP);
    s.weights = Math.floor(num(raw.weights, 0));
    s.weightsSpent = Math.floor(num(raw.weightsSpent, 0));
    if (Array.isArray(raw.ventures)) {
      raw.ventures.slice(0, N).forEach((v, i) => {
        if (!v || typeof v !== 'object') return;
        s.ventures[i].owned = Math.floor(num(v.owned, s.ventures[i].owned));
        s.ventures[i].progress = num(v.progress, 0);
        s.ventures[i].running = v.running === true;
      });
    }
    if (s.ventures[0].owned < 1) s.ventures[0].owned = 1;
    s.breakthroughs = Math.floor(num(raw.breakthroughs, 0));
    s.breakthroughsSpent = Math.floor(num(raw.breakthroughsSpent, 0));
    if (raw.research && typeof raw.research === 'object') {
      for (const r of RESEARCH) {
        const level = Math.floor(num(raw.research[r.id], 0));
        if (level > 0) s.research[r.id] = r.growth ? Math.min(level, 200) : 1;
      }
    }
    if (raw.auto && typeof raw.auto === 'object') {
      for (const k of Object.keys(s.auto)) if (raw.auto[k] === false) s.auto[k] = false;
    }
    if (Array.isArray(raw.agents)) {
      raw.agents.slice(0, N).forEach((a, i) => { s.agents[i] = a === true && s.ventures[i].owned > 0; });
    }
    if (s.research.tenure) s.agents = VENTURES.map(() => true);
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      for (const id of Object.keys(raw.upgrades)) if (upgradeById.has(id) && raw.upgrades[id]) s.upgrades[id] = true;
    }
    if (raw.weightUpgrades && typeof raw.weightUpgrades === 'object') {
      for (const id of Object.keys(raw.weightUpgrades)) {
        if (weightUpgradeById.has(id) && raw.weightUpgrades[id]) s.weightUpgrades[id] = true;
      }
    }
    if (BUY_MODES.includes(raw.buyMode)) s.buyMode = raw.buyMode;
    s.boostLeft = Math.min(num(raw.boostLeft, 0), 600);
    s.boostMult = Math.min(Math.max(num(raw.boostMult, 1), 1), 100);
    s.surgeLeft = Math.min(num(raw.surgeLeft, 0), 600);
    s.surgeMult = Math.min(Math.max(num(raw.surgeMult, 1), 1), 100);
    s.seedAt = num(raw.seedAt, 0);
    if (raw.stats && typeof raw.stats === 'object') {
      for (const k of Object.keys(s.stats)) s.stats[k] = num(raw.stats[k], s.stats[k]);
    }
    s.lastSeen = num(raw.lastSeen, now);
    return s;
  }

  class Game {
    constructor(saved, now) {
      now = now == null ? Date.now() : now;
      this.s = saved ? sanitize(saved, now) : freshState(now);
      this.recalc();
    }

    // Recomputes every multiplier from what the player owns.
    recalc() {
      const s = this.s;
      const per = VENTURES.map(() => ({ profit: 1, speed: 1 }));
      let minOwned = Infinity;
      for (let i = 0; i < N; i++) {
        const owned = s.ventures[i].owned;
        minOwned = Math.min(minOwned, owned);
        for (const m of MILESTONES) {
          if (m.count > owned) break;
          per[i][m.kind] *= m.mult;
        }
      }
      let all = 1;
      for (const g of SYNERGIES) if (g.count <= minOwned) all *= g.mult;
      for (const u of UPGRADES) {
        if (!s.upgrades[u.id]) continue;
        if (u.target === 'all') all *= u.mult; else per[u.target].profit *= u.mult;
      }
      let perWeight = PRESTIGE.perWeight;
      for (const u of WEIGHT_UPGRADES) {
        if (!s.weightUpgrades[u.id]) continue;
        if (u.kind === 'all') all *= u.mult; else perWeight += u.add;
      }
      const level = (id) => s.research[id] || 0;
      all *= 1 + (s.breakthroughs + s.breakthroughsSpent) * PARADIGM.perBreakthrough;
      all *= Math.pow(researchById.get('scaling').mult, level('scaling'));
      const weightGain = Math.pow(researchById.get('optimizer').mult, level('optimizer'));
      this.d = { per, all, perWeight, weightMult: 1 + s.weights * perWeight, minOwned, weightGain };
    }

    // Hype waves and lucky-seed surges are separate timers that multiply together.
    get boost() {
      const s = this.s;
      return (s.boostLeft > 0 ? s.boostMult : 1) * (s.surgeLeft > 0 ? s.surgeMult : 1);
    }

    cycleTime(i) { return VENTURES[i].time / this.d.per[i].speed; }

    // Dollars for one finished run, before any temporary boost.
    cycleRevenue(i) {
      const d = this.d;
      return VENTURES[i].revenue * this.s.ventures[i].owned * d.per[i].profit * d.all * d.weightMult;
    }

    // Steady income from ventures that have an agent.
    incomePerSecond() {
      let total = 0;
      for (let i = 0; i < N; i++) {
        if (this.s.agents[i] && this.s.ventures[i].owned > 0) total += this.cycleRevenue(i) / this.cycleTime(i);
      }
      return total * this.boost;
    }

    // Income if every launched venture ran nonstop, agent or not, before any
    // temporary boost. Lucky seeds pay out in minutes of this.
    potentialIncome() {
      let total = 0;
      for (let i = 0; i < N; i++) {
        if (this.s.ventures[i].owned > 0) total += this.cycleRevenue(i) / this.cycleTime(i);
      }
      return total;
    }

    costOf(i, n) {
      const v = VENTURES[i];
      const first = v.cost * Math.pow(v.growth, this.s.ventures[i].owned);
      return first * (Math.pow(v.growth, n) - 1) / (v.growth - 1);
    }

    maxAffordable(i) {
      const v = VENTURES[i];
      const first = v.cost * Math.pow(v.growth, this.s.ventures[i].owned);
      if (!(first <= this.s.cash)) return 0;
      let n = Math.floor(Math.log(this.s.cash * (v.growth - 1) / first + 1) / Math.log(v.growth));
      while (n > 0 && this.costOf(i, n) > this.s.cash) n--;
      return n;
    }

    nextMilestone(i) {
      const owned = this.s.ventures[i].owned;
      for (const m of MILESTONES) if (m.count > owned) return m;
      return null;
    }

    prevMilestoneCount(i) {
      const owned = this.s.ventures[i].owned;
      let prev = 0;
      for (const m of MILESTONES) { if (m.count > owned) break; prev = m.count; }
      return prev;
    }

    nextSynergy() {
      for (const g of SYNERGIES) if (g.count > this.d.minOwned) return g;
      return null;
    }

    // How many units a click on Buy would purchase in the given mode.
    buyCount(i, mode) {
      mode = mode || this.s.buyMode;
      if (mode === 'max') return Math.max(1, this.maxAffordable(i));
      if (mode === 'next') {
        const m = this.nextMilestone(i);
        return m ? m.count - this.s.ventures[i].owned : 1;
      }
      return Number(mode) || 1;
    }

    canAfford(cost) { return Number.isFinite(cost) && cost <= this.s.cash; }

    // Returns null if the purchase failed, otherwise what was bought and unlocked.
    buy(i, mode) {
      const n = this.buyCount(i, mode);
      const cost = this.costOf(i, n);
      if (n < 1 || !this.canAfford(cost)) return null;
      const before = this.s.ventures[i].owned;
      const synergyBefore = this.d.minOwned;
      this.s.cash -= cost;
      this.s.ventures[i].owned = before + n;
      this.recalc();
      // A faster run time must not leave progress past the end of the bar.
      const v = this.s.ventures[i];
      v.progress = Math.min(v.progress, this.cycleTime(i));
      return {
        count: n,
        cost,
        milestones: MILESTONES.filter((m) => m.count > before && m.count <= before + n),
        synergies: SYNERGIES.filter((g) => g.count > synergyBefore && g.count <= this.d.minOwned),
      };
    }

    run(i) {
      const v = this.s.ventures[i];
      if (v.owned < 1 || this.s.agents[i] || v.running) return false;
      v.running = true;
      v.progress = 0;
      this.s.stats.manualRuns += 1;
      return true;
    }

    hireAgent(i) {
      const cost = AGENTS[i].cost;
      if (this.s.agents[i] || this.s.ventures[i].owned < 1 || !this.canAfford(cost)) return false;
      this.s.cash -= cost;
      this.s.agents[i] = true;
      return true;
    }

    buyUpgrade(id) {
      const u = upgradeById.get(id);
      if (!u || this.s.upgrades[id] || !this.canAfford(u.cost)) return false;
      this.s.cash -= u.cost;
      this.s.upgrades[id] = true;
      this.recalc();
      return true;
    }

    buyWeightUpgrade(id) {
      const u = weightUpgradeById.get(id);
      if (!u || this.s.weightUpgrades[id] || u.cost > this.s.weights) return false;
      this.s.weights -= u.cost;
      this.s.weightsSpent += u.cost;
      this.s.weightUpgrades[id] = true;
      this.recalc();
      return true;
    }

    totalWeightsEarned() {
      return Math.floor(PRESTIGE.scale * this.d.weightGain * Math.pow(this.s.lifetime / PRESTIGE.per, PRESTIGE.power) + 1e-9);
    }

    pendingWeights() {
      return Math.max(0, this.totalWeightsEarned() - this.s.weights - this.s.weightsSpent);
    }

    // Lifetime earnings needed before one more weight becomes claimable.
    lifetimeForNextWeight() {
      const target = this.s.weights + this.s.weightsSpent + this.pendingWeights() + 1;
      return Math.pow(target / (PRESTIGE.scale * this.d.weightGain), 1 / PRESTIGE.power) * PRESTIGE.per;
    }

    _wipeCompany() {
      const s = this.s;
      s.cash = 0;
      s.runEarned = 0;
      s.ventures = freshVentures();
      s.agents = VENTURES.map(() => !!s.research.tenure);
      s.upgrades = {};
      s.boostLeft = 0;
      s.surgeLeft = 0;
    }

    // Prestige: wipe the company, keep the weights.
    retrain() {
      const gained = this.pendingWeights();
      if (gained < 1) return 0;
      this.s.weights += gained;
      this._wipeCompany();
      this.s.stats.retrains += 1;
      this.recalc();
      return gained;
    }

    totalBreakthroughs() { return this.s.breakthroughs + this.s.breakthroughsSpent; }

    // Breakthroughs a paradigm shift would pay right now. Unclaimed weights count.
    pendingBreakthroughs() {
      const formed = this.totalWeightsEarned();
      if (formed < PARADIGM.unlock) return 0;
      return Math.floor(PARADIGM.scale * Math.pow(Math.log10(formed) - PARADIGM.offset, PARADIGM.power) + 1e-9);
    }

    // Weights that have to be formed before one more breakthrough is on offer.
    weightsForNextBreakthrough() {
      const target = this.pendingBreakthroughs() + 1;
      return Math.pow(10, PARADIGM.offset + Math.pow(target / PARADIGM.scale, 1 / PARADIGM.power));
    }

    // The deeper reset: wipe the company and the weights, keep breakthroughs and research.
    shiftParadigm() {
      const gained = this.pendingBreakthroughs();
      if (gained < 1) return 0;
      const s = this.s;
      s.breakthroughs += gained;
      s.stats.allTime = Math.min(s.stats.allTime + s.lifetime, CASH_CAP);
      s.lifetime = 0;
      s.weights = 0;
      s.weightsSpent = 0;
      s.weightUpgrades = {};
      this._wipeCompany();
      s.stats.paradigms += 1;
      this.recalc();
      return gained;
    }

    researchCost(id) {
      const r = researchById.get(id);
      return Math.round(r.cost * Math.pow(r.growth || 1, this.s.research[id] || 0));
    }

    buyResearch(id) {
      const r = researchById.get(id);
      const s = this.s;
      if (!r || (s.research[id] && !r.growth)) return false;
      const cost = this.researchCost(id);
      if (cost > s.breakthroughs) return false;
      s.breakthroughs -= cost;
      s.breakthroughsSpent += cost;
      s.research[id] = (s.research[id] || 0) + 1;
      if (id === 'tenure') s.agents = VENTURES.map(() => true);
      if (id === 'agi') s.stats.finishedAt = s.stats.playtime;
      this.recalc();
      return true;
    }

    hypeMult() { return HYPE.mult * (this.s.research.press ? researchById.get('press').mult : 1); }

    // How often lucky seeds land and how long they stay, in seconds.
    seedPace() {
      const k = this.s.research.seedbank ? 2 : 1;
      return { minGap: LUCKY.minGap / k, maxGap: LUCKY.maxGap / k, window: LUCKY.window * k };
    }

    // Automation bought with research. Returns true if it bought anything.
    automate() {
      const s = this.s;
      let bought = false;
      if (s.research.autotrain && s.auto.autotrain) {
        const pending = this.pendingWeights();
        if (pending >= PRESTIGE.autoMin && pending >= s.weights + s.weightsSpent) { this.retrain(); bought = true; }
      }
      if (s.research.procure) {
        for (const u of UPGRADES) {
          if (u.cost > s.cash) break;       // the list is sorted by cost
          if (!s.upgrades[u.id] && this.buyUpgrade(u.id)) bought = true;
        }
      }
      if (s.research.growth && s.auto.growth) {
        for (let guard = 0; guard < 100; guard++) {
          let best = -1;
          let bestCost = Infinity;
          for (let i = 0; i < N; i++) {
            const cost = this.costOf(i, s.ventures[i].owned < 1 ? 1 : this.buyCount(i, 'next'));
            if (cost <= s.cash && cost < bestCost) { best = i; bestCost = cost; }
          }
          if (best < 0) break;
          this.buy(best, s.ventures[best].owned < 1 ? '1' : 'next');
          bought = true;
        }
      }
      return bought;
    }

    startBoost(mult, seconds) {
      this.s.boostMult = mult;
      this.s.boostLeft = seconds;
      this.s.stats.hypes += 1;
    }

    startSurge(mult, seconds) {
      this.s.surgeMult = mult;
      this.s.surgeLeft = seconds;
    }

    // The player caught a lucky seed. roll is a random number from 0 up to 1,
    // passed in so tests can pick the outcome. Returns what the seed did.
    catchSeed(roll) {
      let pick = LUCKY.outcomes[LUCKY.outcomes.length - 1];
      let edge = 0;
      for (const o of LUCKY.outcomes) {
        edge += o.chance;
        if (roll < edge) { pick = o; break; }
      }
      this.s.stats.seeds += 1;
      if (pick.minutes) {
        const luck = this.s.research.luck ? researchById.get('luck').mult : 1;
        const amount = this.potentialIncome() * this.boost * pick.minutes * 60 * luck;
        this.earn(amount);
        return { id: pick.id, line: pick.line, amount };
      }
      this.startSurge(pick.mult, pick.seconds);
      return { id: pick.id, line: pick.line, mult: pick.mult, seconds: pick.seconds };
    }

    earn(amount) {
      if (!(amount > 0)) return;
      const s = this.s;
      s.cash = Math.min(s.cash + amount, CASH_CAP);
      s.lifetime = Math.min(s.lifetime + amount, CASH_CAP);
      s.runEarned = Math.min(s.runEarned + amount, CASH_CAP);
    }

    _advance(dt, boost) {
      const s = this.s;
      let earned = 0;
      for (let i = 0; i < N; i++) {
        const v = s.ventures[i];
        if (v.owned < 1) continue;
        const auto = s.agents[i];
        if (!auto && !v.running) continue;
        v.progress += dt;
        const T = this.cycleTime(i);
        if (v.progress < T) continue;
        if (auto) {
          const cycles = Math.floor(v.progress / T);
          v.progress -= cycles * T;
          if (!(v.progress >= 0 && v.progress < T)) v.progress = 0;
          earned += cycles * this.cycleRevenue(i) * boost;
        } else {
          v.progress = 0;
          v.running = false;
          earned += this.cycleRevenue(i) * boost;
        }
      }
      this.earn(earned);
      return earned;
    }

    // Live play. dt is seconds since the last tick.
    tick(dt) {
      if (!(dt > 0)) return 0;
      const s = this.s;
      let earned = 0;
      let left = dt;
      while (left > 0) {
        // Stop where the next boost runs out, so each one pays for exactly its own time.
        let slice = left;
        if (s.boostLeft > 0) slice = Math.min(slice, s.boostLeft);
        if (s.surgeLeft > 0) slice = Math.min(slice, s.surgeLeft);
        earned += this._advance(slice, this.boost);
        s.boostLeft = Math.max(0, s.boostLeft - slice);
        s.surgeLeft = Math.max(0, s.surgeLeft - slice);
        left -= slice;
      }
      this.automate();
      s.stats.playtime += dt;
      return earned;
    }

    // Time that passed while the game was closed. Boosts do not carry over.
    offline(seconds) {
      seconds = Math.min(Math.max(seconds, 0), MAX_OFFLINE);
      this.s.boostLeft = 0;
      this.s.surgeLeft = 0;
      const earned = this._advance(seconds, 1);
      this.automate();
      return { seconds, earned };
    }

    serialize(now) {
      this.s.lastSeen = now == null ? Date.now() : now;
      return JSON.stringify(this.s);
    }
  }

  Game.BUY_MODES = BUY_MODES;
  NNW.Game = Game;
})(typeof globalThis !== 'undefined' ? globalThis : this);
