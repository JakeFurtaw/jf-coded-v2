/* All the game's content and tuning numbers live here. */
(function (root) {
  'use strict';
  const NNW = (root.NNW = root.NNW || {});

  // cost: price of the first unit. growth: price multiplier per unit owned.
  // revenue: dollars per run, per unit owned. time: seconds per run.
  const VENTURES = [
    { id: 'spam', name: 'Spam Filter', blurb: 'Sorts the princes from the newsletters.',
      hue: 190, cost: 4, growth: 1.08, revenue: 1, time: 1 },
    { id: 'chat', name: 'Support Chatbot', blurb: 'Answers every question with a link to the FAQ.',
      hue: 225, cost: 75, growth: 1.14, revenue: 55, time: 3 },
    { id: 'auto', name: 'Autocomplete Keyboard', blurb: 'Knows what you meant. Types something else.',
      hue: 268, cost: 1000, growth: 1.135, revenue: 650, time: 8 },
    { id: 'recs', name: 'Recommendation Feed', blurb: 'One more video. One more. One more.',
      hue: 305, cost: 13000, growth: 1.13, revenue: 7000, time: 20 },
    { id: 'image', name: 'Image Generator', blurb: 'A thousand pictures for every word.',
      hue: 345, cost: 180000, growth: 1.125, revenue: 85000, time: 45 },
    { id: 'code', name: 'Code Assistant', blurb: 'Writes the code, the bugs, and the fixes.',
      hue: 22, cost: 2.5e6, growth: 1.12, revenue: 1.1e6, time: 110 },
    { id: 'taxi', name: 'Robotaxi Fleet', blurb: 'No driver, no small talk, no tip.',
      hue: 52, cost: 3.6e7, growth: 1.115, revenue: 1.5e7, time: 280 },
    { id: 'robot', name: 'Humanoid Robot Works', blurb: 'Two arms, two legs, zero complaints.',
      hue: 125, cost: 5.4e8, growth: 1.11, revenue: 2.1e8, time: 720 },
    { id: 'dc', name: 'Gigawatt Datacenter', blurb: 'A small city that only does math.',
      hue: 160, cost: 8.5e9, growth: 1.105, revenue: 3.2e9, time: 1800 },
    { id: 'asi', name: 'Superintelligence Lab', blurb: 'Smarter than everyone. Mostly agrees with you.',
      hue: 88, cost: 1.4e11, growth: 1.10, revenue: 6e10, time: 5400 },
  ];

  // Agents run a venture for you, forever, including while the game is closed.
  const AGENTS = [
    { name: 'Bouncer', line: 'Reads every email so nobody has to. Holds a grudge against princes.', cost: 600 },
    { name: 'Patience', line: 'Never tired, never off script, always sorry for the inconvenience.', cost: 9000 },
    { name: 'Ducky', line: 'Finishes your sentences. Occasionally starts them.', cost: 90000 },
    { name: 'The Curator', line: 'Knows what you want before you regret wanting it.', cost: 650000 },
    { name: 'Fresco', line: 'Paints all night. Still counting the fingers.', cost: 5e6 },
    { name: 'Rubber Duck Prime', line: 'Explains your code back to you, then rewrites it.', cost: 4e7 },
    { name: 'Dispatch', line: 'Routes every car. Has never once asked for directions.', cost: 3.5e8 },
    { name: 'Foreman Seven', line: 'Runs the line. Takes no breaks, gives no speeches.', cost: 3e9 },
    { name: 'Thermostat', line: 'Balances forty thousand racks and one very loud fan.', cost: 3e10 },
    { name: 'The Quorum', line: 'A committee of instances that always agrees with itself.', cost: 4e11 },
  ];

  // Owning enough of one venture boosts it. Speed boosts halve the run time.
  const SPEED_AT = new Set([10, 25, 50, 100, 200, 300, 400]);
  const MILESTONES = [];
  (function buildMilestones() {
    const counts = [10, 25, 50, 75];
    for (let c = 100; c <= 2000; c += 100) counts.push(c);
    for (let c = 2250; c <= 6000; c += 250) counts.push(c);
    for (const count of counts) {
      if (SPEED_AT.has(count)) MILESTONES.push({ count, kind: 'speed', mult: 2 });
      else MILESTONES.push({ count, kind: 'profit', mult: count <= 500 ? 2 : 3 });
    }
  })();

  // Owning this many of every venture multiplies all profit.
  const SYNERGIES = [25, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]
    .map((count) => ({ count, mult: 2 }));

  function nice(x) {
    const mag = Math.pow(10, Math.floor(Math.log10(x)) - 1);
    return Math.round(x / mag) * mag;
  }

  const UPGRADE_NAMES = [
    ['Regex of last resort', 'Honeypot inbox', 'Phishing tournament', 'Zero-inbox doctrine'],
    ['Canned empathy', 'Escalation maze', 'Personality transplant', 'Refund-proof prompts'],
    ['The ducking fix', 'Emoji forecasting', 'Finish-my-sentence mode', 'Thought completion'],
    ['Because you watched', 'Bottomless scroll', 'Doom calibration', 'Taste futures'],
    ['Six-finger patch', 'Legible text update', 'House style library', 'Infinite canvas'],
    ['Tab to accept', 'Self-reviewing pull requests', 'Legacy code whisperer', 'Ships on Fridays'],
    ['Left-turn confidence', 'Traffic cone diplomacy', 'Surge pricing brain', 'No-steering-wheel permit'],
    ['Stairs module', 'Laundry folding', 'Firm handshake calibration', 'Robot union dues'],
    ['Liquid cooling', 'Private substation', 'Fusion pilot plant', 'Dyson swarm deposit'],
    ['Alignment offsite', 'Recursive self-review', 'Benevolence benchmark', 'Friendly takeover'],
  ];

  const UPGRADES = [];
  UPGRADE_NAMES.forEach((names, i) => {
    names.forEach((name, r) => {
      UPGRADES.push({
        id: 'u' + i + '_' + r, name, target: i, mult: 3,
        cost: nice(50000 * Math.pow(7, i) * Math.pow(2000, r)),
      });
    });
  });
  [
    ['Keynote demo', 2e9], ['Benchmark victory lap', 5e12], ['Regulatory moat', 2e16],
    ['Compute cartel', 1e20], ['Post-scarcity press tour', 5e23],
  ].forEach(([name, cost], k) => {
    UPGRADES.push({ id: 'g' + k, name, target: 'all', mult: 2, cost });
  });
  UPGRADES.sort((a, b) => a.cost - b.cost);

  // Bought with weights. These survive a retrain.
  const WEIGHT_UPGRADES = [
    { id: 'w0', name: 'Fine-tuning', kind: 'all', mult: 3, cost: 100 },
    { id: 'w1', name: 'Quantization', kind: 'pct', add: 0.01, cost: 1500 },
    { id: 'w2', name: 'Distillation', kind: 'all', mult: 3, cost: 20000 },
    { id: 'w3', name: 'Mixture of experts', kind: 'all', mult: 5, cost: 500000 },
    { id: 'w4', name: 'Sparse attention', kind: 'pct', add: 0.01, cost: 1e7 },
    { id: 'w5', name: 'Synthetic data flywheel', kind: 'all', mult: 7, cost: 5e8 },
    { id: 'w6', name: 'World model', kind: 'all', mult: 9, cost: 1e11 },
  ];

  const PRESTIGE = {
    perWeight: 0.02,        // each weight adds this much profit
    scale: 60,              // weights = scale * (lifetime / per) ^ power
    per: 1e12,
    power: 0.4,
    autoMin: 100,           // the training pipeline never retrains for fewer weights than this
  };

  // The second, deeper reset. It wipes weights as well and pays breakthroughs:
  // breakthroughs = scale * (log10(weights formed) - offset) ^ power, from "unlock" weights up.
  const PARADIGM = {
    unlock: 1e6,
    offset: 5,
    scale: 3,
    power: 1,
    perBreakthrough: 1,     // each breakthrough ever earned adds this much profit
  };

  // Bought with breakthroughs and kept forever. Research with "growth" can be bought
  // again and again, each time costing that many times more.
  const RESEARCH = [
    { id: 'tenure', name: 'Tenure', cost: 1,
      text: 'Every agent is on the job from the first second of every run, free.' },
    { id: 'procure', name: 'Procurement bot', cost: 2,
      text: 'Buys each upgrade the moment you can afford it.' },
    { id: 'growth', name: 'Growth team', cost: 4, toggle: true,
      text: 'Launches ventures and buys their next boost as soon as you can afford it.' },
    { id: 'scaling', name: 'Scaling laws', cost: 1, growth: 1.6, mult: 4,
      text: 'All profit ×4. Can be researched again and again.' },
    { id: 'optimizer', name: 'Better optimizer', cost: 2, growth: 1.8, mult: 2,
      text: 'Retraining forms twice as many weights. Can be researched again and again.' },
    { id: 'seedbank', name: 'Seed bank', cost: 3,
      text: 'Lucky seeds land twice as often and stay twice as long.' },
    { id: 'press', name: 'Press office', cost: 3, mult: 3,
      text: 'Hype waves multiply revenue by 9 instead of 3.' },
    { id: 'luck', name: 'Cherry-picked results', cost: 6, mult: 2,
      text: 'Lucky seeds pay twice as much cash.' },
    { id: 'autotrain', name: 'Training pipeline', cost: 10, toggle: true,
      text: 'Retrains by itself whenever that would at least double your weights.' },
    { id: 'agi', name: 'General intelligence', cost: 150,
      text: 'The thing you told every investor you were building. Finishes the game.' },
  ];

  const HYPE = { mult: 3, seconds: 30, minGap: 150, maxGap: 300, window: 25 };

  // A lucky seed lands somewhere on the screen now and then. Catching it rolls
  // one of these outcomes; "minutes" pays that much income at once.
  const LUCKY = {
    minGap: 240,            // seconds of play between seeds
    maxGap: 480,
    window: 14,             // seconds a seed stays on screen
    outcomes: [
      { id: 'windfall', chance: 0.6, minutes: 4, line: 'converged on the first try' },
      { id: 'surge', chance: 0.3, mult: 7, seconds: 40, line: 'topped every benchmark' },
      { id: 'jackpot', chance: 0.1, minutes: 15, line: 'was a breakthrough' },
    ],
  };

  const WIRE = [
    'Chatbot apologizes for the confusion, then apologizes for apologizing.',
    'Startup pivots to AI. Was already an AI startup. Pivots harder.',
    'Analysts confirm the bubble is not a bubble, cite vibes.',
    'Model scores 99% on a benchmark it wrote itself.',
    'Intern asks what the product does. Board schedules a follow-up.',
    'Local GPU sells for more than the house it was in.',
    'New model has twice the parameters and half the humility.',
    'Autocomplete finishes founder’s resignation letter. He hadn’t started one.',
    'Recommendation feed recommends going outside. Engagement plummets.',
    'Robotaxi yields to a plastic bag for eleven minutes.',
    'Image generator finally draws hands. Feet remain classified.',
    'Datacenter requests its own zip code, receives it.',
    'Humanoid robot folds one shirt. Investors weep.',
    'Researchers align model. Model aligns researchers back.',
    'Prompt engineer promoted to prompt architect, still types “please”.',
    'Spam filter flags the company all-hands as phishing. Accuracy disputed.',
    'Seed round closes before founders finish the sentence.',
    'Code assistant fixes one bug, introduces two interns’ worth of new ones.',
    'Superintelligence asked for the meaning of life, requests more compute.',
    'Venture capitalist describes a spreadsheet as “agentic”.',
    'Power grid sends a strongly worded letter.',
    'Model card lists known limitations: Mondays.',
    'Chatbot declines to speculate, speculates anyway.',
    'Support wait time now zero. Resolution time unchanged.',
    'Thought leaders agree the future is here, pending a waitlist.',
    'Robot hired to supervise robots. Morale reportedly nominal.',
  ];

  NNW.Data = { VENTURES, AGENTS, MILESTONES, SYNERGIES, UPGRADES, WEIGHT_UPGRADES, PRESTIGE, PARADIGM, RESEARCH, HYPE, LUCKY, WIRE };
})(typeof globalThis !== 'undefined' ? globalThis : this);
