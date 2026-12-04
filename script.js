/* =====================================================================
   COMPUTER SHOP — script.js
   ---------------------------------------------------------------------
   What this file does (top to bottom):
     1. Settings (products, customers, upgrades) + small helpers (storage, sound)
     2. Game state
     3. Rules: buying stock, prices, customers walking in and buying, the end of each day
     4. Drawing the shop scene on the <canvas>
     5. The shop screen under the scene (stock & prices tab, upgrades tab)
     6. Overlay cards, HUD, scoreboard, buttons, and start-up

   How the game works: you own a computer shop. Each MORNING you buy stock
   from the supplier and set your prices, then press "Open shop". During the
   DAY customers walk in, look for something they want, and buy it if it is
   in stock and the price is fair. Charge too much and they walk out; run out
   of stock and they leave unhappy (your star rating drops, and a lower
   rating brings fewer customers). In the EVENING the rent is paid. Use your
   profit to buy upgrades and unlock fancier products. Reach the money goal
   within 30 days to win!

   The shop scene uses a fixed "logical" size (600 x 250) that is scaled to
   fit the screen, so it looks the same on a phone and on a desktop.
   ===================================================================== */
(() => {
  'use strict';

  /* ---------------------------------------------------------------
     1. SETTINGS
     --------------------------------------------------------------- */
  const W = 600, H = 250;            // logical size of the shop scene
  const STEP = 1 / 60;               // the game advances in 1/60-second steps
  const DAYS = 30;                   // you have this many days to reach the goal
  const DAY_SECONDS = 45;            // how long a shop day lasts at 1× speed (9:00 AM to 5:00 PM)
  const SERVICE_TIME = 2.2;          // seconds for the cashier to serve one customer
  const QUEUE_MAX = 5;               // customers won't join a checkout line longer than this
  const PATIENCE = 18;               // seconds a customer waits in line before giving up
  const COST_RATIO = 0.55;           // the supplier sells to you at about 55% of the shop price

  // Difficulty: starting cash, daily rent, the money goal, and a multiplier on how many customers come / how much they will pay.
  const DIFFS = {
    easy:   { cash: 700, rent: 30, goal: 9000,  cust: 1.2,  budget: 1.0,  label: 'Easy' },
    normal: { cash: 500, rent: 40, goal: 11000,  cust: 1.0,  budget: 1.0,  label: 'Normal' },
    hard:   { cash: 450, rent: 50, goal: 13000, cust: 0.95, budget: 0.95, label: 'Hard' }
  };

  // Products. price = the normal shop price · line = which product line unlocks it (0 = you start with it).
  const PRODUCTS = [
    { id: 'mouse',    name: 'Mouse',     icon: '🖱️', price: 20,  line: 0 },
    { id: 'keyboard', name: 'Keyboard',  icon: '⌨️', price: 35,  line: 0 },
    { id: 'headset',  name: 'Headset',   icon: '🎧', price: 45,  line: 0 },
    { id: 'printer',  name: 'Printer',   icon: '🖨️', price: 90,  line: 0 },
    { id: 'monitor',  name: 'Monitor',   icon: '🖥️', price: 150, line: 1 },
    { id: 'tablet',   name: 'Tablet',    icon: '📱', price: 250, line: 1 },
    { id: 'laptop',   name: 'Laptop',    icon: '💻', price: 420, line: 2 },
    { id: 'pc',       name: 'Gaming PC', icon: '🕹️', price: 900, line: 3 }
  ];
  const PROD = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  // Product lines you can unlock (index 0 is free). name + cost.
  const LINES = [
    { name: 'Basics', cost: 0 },
    { name: 'Monitors & Tablets', cost: 300 },
    { name: 'Laptops', cost: 700 },
    { name: 'Gaming PCs', cost: 1600 }
  ];

  // Customer kinds. budget = how much they will pay compared with the normal price · want = what they like (weights).
  const CUSTOMERS = {
    kid:     { face: '🧒', color: '#f59e0b', budget: 0.85, weight: 3, want: { mouse: 3, keyboard: 2, headset: 3, tablet: 1 } },
    student: { face: '🧑‍🎓', color: '#10b981', budget: 0.97, weight: 3, want: { laptop: 3, mouse: 2, tablet: 2, headset: 1, printer: 1 } },
    gamer:   { face: '😎', color: '#8b5cf6', budget: 1.15, weight: 2, want: { pc: 3, monitor: 2, headset: 2, keyboard: 2, mouse: 2 } },
    office:  { face: '🧑‍💼', color: '#3b82f6', budget: 1.0, weight: 3, want: { monitor: 3, keyboard: 2, printer: 3, laptop: 2, mouse: 1 } },
    gran:    { face: '👵', color: '#ec4899', budget: 1.05, weight: 2, want: { tablet: 3, laptop: 2, printer: 1 } }
  };

  // Upgrades you can buy. costs = price of each level (so the number of costs is the maximum level).
  const UPS = {
    shelves:  { name: 'Bigger Shelves',  icon: '🗄️', desc: 'Each item holds 8 more',                      costs: [150, 300, 550, 900] },
    cashier:  { name: 'Extra Cashier',   icon: '🧾', desc: 'A second checkout lane, so lines move faster', costs: [400] },
    ads:      { name: 'Advertising',     icon: '📣', desc: 'About 3 more customers every day',             costs: [200, 450, 900] },
    decor:    { name: 'Shop Makeover',   icon: '🎨', desc: 'Customers will pay 4% more',                   costs: [350, 800] },
    supplier: { name: 'Supplier Deal',   icon: '🤝', desc: 'Your stock costs 5% less',                     costs: [500, 1100] }
  };

  // A surprise "news" item most mornings (about 60% of days). arr = more/fewer customers · who = a kind of customer who comes extra · supply = stock costs more.
  const EVENTS = [
    { text: 'Back to school! Students are shopping.', who: 'student' },
    { text: 'Gaming expo in town! Gamers are coming.', who: 'gamer' },
    { text: 'Office upgrade week! Office workers need gear.', who: 'office' },
    { text: 'School holidays! Kids have pocket money.', who: 'kid' },
    { text: 'Sunny day — lots of people out shopping!', arr: 1.25 },
    { text: 'Rainy day — fewer people out today.', arr: 0.75 },
    { text: 'Supply trouble: stock costs 25% more today.', supply: true }
  ];

  /* ---------------------------------------------------------------
     Tiny helpers
     --------------------------------------------------------------- */
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

  // Safe localStorage wrapper: private browsing or blocked storage must never break the game.
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  // Build a DOM element in one line: el('div','cls','text').
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ---------------------------------------------------------------
     SOUND — made with the Web Audio API (no sound files needed).
     The AudioContext is created lazily on the first tap/click, because
     browsers only allow audio after a user gesture.
     --------------------------------------------------------------- */
  let actx = null;
  let soundOn = true;
  function audio() {
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  // Play one short beep: freq (Hz), dur (s), options for wave type, volume, delay and pitch slide.
  function tone(freq, dur, o = {}) {
    if (!soundOn) return;
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + (o.delay || 0);
    const osc = a.createOscillator(), g = a.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.08, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  // Busy days make lots of sounds, so each kind is limited to a few per second.
  const lastPlay = {};
  function limited(name, gap, fn) { const now = Date.now(); if (now - (lastPlay[name] || 0) < gap) return; lastPlay[name] = now; fn(); }
  const sfx = {
    sale()    { limited('sale', 80, () => { tone(988, 0.08, { type: 'triangle', vol: 0.09 }); tone(1319, 0.16, { type: 'triangle', vol: 0.09, delay: 0.08 }); }); },
    bell()    { limited('bell', 300, () => tone(1568, 0.12, { type: 'sine', vol: 0.035 })); },
    buy()     { tone(420, 0.06, { type: 'square', vol: 0.05 }); },
    deny()    { tone(150, 0.14, { type: 'sawtooth', vol: 0.06 }); },
    grump()   { limited('grump', 200, () => tone(240, 0.18, { type: 'sawtooth', vol: 0.045, slide: 140 })); },
    upgrade() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.1, { type: 'triangle', vol: 0.09, delay: i * 0.07 })); },
    open()    { tone(523, 0.12, { type: 'triangle', vol: 0.09 }); tone(784, 0.2, { type: 'triangle', vol: 0.09, delay: 0.1 }); },
    close()   { tone(659, 0.12, { type: 'triangle', vol: 0.08 }); tone(440, 0.22, { type: 'triangle', vol: 0.08, delay: 0.1 }); },
    win()     { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.11, vol: 0.1 })); },
    lose()    { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, { type: 'triangle', delay: i * 0.18, vol: 0.09 })); }
  };
  // Unlock audio on the very first touch/click.
  document.addEventListener('pointerdown', () => audio(), { once: true });

  /* ---------------------------------------------------------------
     Saved data: your choices, the scoreboard, and an auto-save of the shop you are running
     (so closing the page doesn't lose your shop — you can "Continue" next time).
     --------------------------------------------------------------- */
  const prefs = Object.assign({ diff: 'normal', sound: true }, store.get('shop-prefs', {}));
  const data  = Object.assign({ best: {}, games: 0, wins: 0 }, store.get('shop-data', {}));
  if (!DIFFS[prefs.diff]) prefs.diff = 'normal';
  soundOn = prefs.sound !== false;
  const savePrefs = () => store.set('shop-prefs', prefs);
  const saveData  = () => store.set('shop-data', data);
  const diff = () => DIFFS[prefs.diff];
  const bestScore = () => data.best[prefs.diff] || 0;

  /* ---------------------------------------------------------------
     2. GAME STATE
     status: 'ready' (start card) → 'prep' (morning: buy stock, set prices) → 'open' (the shop day) → 'summary' (end-of-day card) → 'prep' … → 'over'. 'paused' can happen while open.
     --------------------------------------------------------------- */
  const S = {
    status: 'ready', resumeTo: 'prep',
    day: 1, cash: 0, rep: 50,
    stock: {}, basis: {},          // how many of each item you have, and what each one cost you on average
    price: {}, idx: {},            // the price YOU charge for each item, and today's market price index (1.0 = normal)
    lines: [true, false, false, false],     // which product lines are unlocked
    up: { shelves: 0, cashier: 0, ads: 0, decor: 0, supplier: 0 },
    event: null,
    dayT: 0, sched: [], schedI: 0, closeT: 0,           // the shop clock, today's customer arrival times, and time since closing
    custs: [], lanes: [], today: null,
    speed: 1, tab: 'stock', time: 0, popups: [], won: false
  };

  /* ---------------------------------------------------------------
     3. RULES
     --------------------------------------------------------------- */
  const capacity = () => 15 + 8 * S.up.shelves;
  const laneCount = () => 1 + S.up.cashier;
  const unlocked = id => S.lines[PROD[id].line];
  const market = id => Math.max(1, Math.round(PROD[id].price * S.idx[id]));                       // what the item is "worth" today
  const wholesale = id => Math.max(1, Math.round(PROD[id].price * S.idx[id] * COST_RATIO * (1 - 0.05 * S.up.supplier) * (S.event && S.event.supply ? 1.25 : 1)));
  const priceStep = id => Math.max(1, Math.round(PROD[id].price * 0.05));
  const rent = () => diff().rent + 3 * (S.day - 1);                                                // rent goes up a little every day
  const stockValue = () => PRODUCTS.reduce((s, p) => s + (S.stock[p.id] || 0) * (S.basis[p.id] || 0), 0);
  const rating = () => clamp(S.rep / 20, 0, 5);

  // ----- buying and pricing -----
  function buyStock(id, qty) {
    if (S.status !== 'prep' && S.status !== 'open') return 0;
    if (!unlocked(id)) return 0;
    const cost = wholesale(id), room = capacity() - (S.stock[id] || 0);
    const n = Math.max(0, Math.min(qty, room, Math.floor(S.cash / cost)));
    if (n <= 0) { sfx.deny(); return 0; }
    const have = S.stock[id] || 0;
    S.basis[id] = ((S.basis[id] || 0) * have + cost * n) / (have + n);        // average cost per item
    S.stock[id] = have + n; S.cash -= cost * n;
    sfx.buy(); save(); refreshAll();
    return n;
  }
  function adjustPrice(id, dir) {
    const base = PROD[id].price, step = priceStep(id);
    S.price[id] = clamp(S.price[id] + dir * step, Math.max(1, Math.round(base * 0.5)), Math.round(base * 2.5));
    save(); refreshRows();
  }
  function buyUpgrade(key) {
    const u = UPS[key], lvl = S.up[key];
    if (lvl >= u.costs.length) return false;
    if (S.cash < u.costs[lvl]) { sfx.deny(); return false; }
    S.cash -= u.costs[lvl]; S.up[key]++; sfx.upgrade(); save(); refreshAll();
    return true;
  }
  function unlockLine(i) {
    if (S.lines[i] || !S.lines[i - 1]) return false;
    if (S.cash < LINES[i].cost) { sfx.deny(); return false; }
    S.cash -= LINES[i].cost; S.lines[i] = true;
    PRODUCTS.filter(p => p.line === i).forEach(p => { S.stock[p.id] = 0; S.basis[p.id] = 0; S.price[p.id] = Math.round(market(p.id) * 1.2); });
    sfx.upgrade(); save(); refreshAll();
    return true;
  }

  // ----- a new day -----
  // The market price of every item drifts a little each day, and there may be a news event.
  function newMarket() {
    PRODUCTS.forEach(p => { S.idx[p.id] = clamp((S.idx[p.id] || 1) * rnd(0.94, 1.07) + (1 - (S.idx[p.id] || 1)) * 0.15, 0.85, 1.2); });
    S.event = Math.random() < 0.6 ? EVENTS[Math.floor(Math.random() * EVENTS.length)] : null;
  }
  function beginPrep() {
    S.status = 'prep'; S.dayT = 0; S.custs = []; S.lanes = []; S.popups = [];
    for (let i = 0; i < laneCount(); i++) S.lanes.push({ queue: [], busy: null, t: 0 });
    S.today = { served: 0, pricey: 0, noStock: 0, queue: 0, revenue: 0, profit: 0 };
    hideOverlay(); save();
    refreshAll(); updateButtons(); draw();
  }
  // How many customers will visit today, and when they arrive.
  function planDay() {
    let n = (10 + 0.9 * S.day + 3 * S.up.ads) * diff().cust * (0.6 + S.rep / 125);
    if (S.event && S.event.arr) n *= S.event.arr;
    if (S.event && S.event.who) n += 3;                   // a themed event brings a few extra people
    n = Math.max(3, Math.round(n));
    S.sched = []; for (let i = 0; i < n; i++) S.sched.push(rnd(0.5, DAY_SECONDS * 0.86));
    S.sched.sort((a, b) => a - b); S.schedI = 0; S.closeT = 0;
  }
  function openShop() {
    if (S.status !== 'prep') return;
    planDay(); S.status = 'open'; sfx.open();
    popup('Shop open!', W / 2, 40, '#16a34a', 1.4);
    refreshAll(); updateButtons(); startLoop();
  }

  // ----- customers -----
  function pickCustomerKind() {
    const w = Object.keys(CUSTOMERS).map(k => [k, CUSTOMERS[k].weight * (S.event && S.event.who === k ? 3 : 1)]);
    let r = Math.random() * w.reduce((s, x) => s + x[1], 0);
    for (const [k, x] of w) { if ((r -= x) <= 0) return k; }
    return 'kid';
  }
  function spawnCustomer() {
    const kind = pickCustomerKind(), def = CUSTOMERS[kind];
    const wants = Object.keys(def.want).filter(unlocked);
    if (!wants.length) return;
    let r = Math.random() * wants.reduce((s, id) => s + def.want[id], 0), want = wants[0];
    for (const id of wants) { if ((r -= def.want[id]) <= 0) { want = id; break; } }
    // The most this customer will pay: the market price × their budget × some randomness (a bit more with a nicer shop).
    const pay = market(want) * def.budget * diff().budget * rnd(0.95, 1.75) * (1 + 0.04 * S.up.decor);
    S.custs.push({ kind, face: def.face, color: def.color, want, pay, x: -20, y: 205 + rnd(-6, 6), state: 'toShelf', tx: shelfX(want), ty: 118 + rnd(-4, 10), wait: 0, bubble: null, lane: -1, bob: rnd(0, 6), sold: 0 });
    sfx.bell();
  }
  const shelfX = id => 37 + PRODUCTS.findIndex(p => p.id === id) * 75;
  const laneY = i => 150 + i * 52;                       // vertical position of checkout lane i
  const queueX = k => 492 - k * 30;                      // horizontal position of the k-th customer in line

  function say(c, text, t) { c.bubble = { text, t: t || 1.5 }; }
  function leave(c, why) {
    c.state = 'leave'; c.tx = -40; c.ty = 205 + rnd(-6, 6);
    if (why === 'pricey') { S.rep -= 0.5; S.today.pricey++; say(c, '💸 Too pricey!'); sfx.grump(); }
    else if (why === 'nostock') { S.rep -= 0.7; S.today.noStock++; say(c, '😠 Out of stock!'); sfx.grump(); }
    else if (why === 'queue') { S.rep -= 0.4; S.today.queue++; say(c, '😤 Too slow!'); sfx.grump(); }
    S.rep = clamp(S.rep, 0, 100);
  }

  // One customer moves a little and reacts when they arrive somewhere.
  function stepCustomer(c, dt) {
    if (c.bubble && (c.bubble.t -= dt) <= 0) c.bubble = null;
    // Queue slot: followers shuffle forward as the line moves.
    if (c.state === 'queue') { const lane = S.lanes[c.lane], k = lane.queue.indexOf(c); c.tx = queueX(k); c.ty = laneY(c.lane) + 20; c.wait += dt; if (c.wait > PATIENCE) { removeFromLane(c); S.stock[c.want] += c.qty; leave(c, 'queue'); } }
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy), sp = 75 * dt;
    const arrived = d <= sp + 0.5;
    if (!arrived) { c.x += dx / d * sp; c.y += dy / d * sp; c.bob += dt * 10; return; }
    c.x = c.tx; c.y = c.ty;
    if (c.state === 'toShelf') {
      // They found the shelf. Is there stock, and is the price OK?
      if ((S.stock[c.want] || 0) <= 0) { leave(c, 'nostock'); return; }
      if (S.price[c.want] > c.pay) { leave(c, 'pricey'); return; }
      // Cheap things are often bought in twos and threes; big things are bought one at a time.
      const base = PROD[c.want].price, r = Math.random();
      const wantQty = base < 100 ? 1 + (r < 0.5 ? 1 : 0) + (r < 0.2 ? 1 : 0) : base <= 250 ? 1 + (r < 0.2 ? 1 : 0) : 1;
      c.qty = Math.min(wantQty, S.stock[c.want]);
      S.stock[c.want] -= c.qty; c.sold = S.price[c.want] * c.qty; c.cost = (S.basis[c.want] || 0) * c.qty;
      // Join the shortest checkout line (or give up if every line is too long).
      let best = 0; S.lanes.forEach((l, i) => { if (l.queue.length < S.lanes[best].queue.length) best = i; });
      if (S.lanes[best].queue.length >= QUEUE_MAX) { S.stock[c.want] += c.qty; leave(c, 'queue'); return; }
      c.lane = best; S.lanes[best].queue.push(c); c.state = 'queue'; c.wait = 0; say(c, PROD[c.want].icon + (c.qty > 1 ? ' ×' + c.qty : ''), 1.2);
      refreshRows();
    } else if (c.state === 'leave') c.gone = true;
  }
  function removeFromLane(c) {
    const lane = S.lanes[c.lane]; if (!lane) return;
    const k = lane.queue.indexOf(c); if (k >= 0) lane.queue.splice(k, 1);
    if (lane.busy === c) lane.busy = null;
  }
  // The cashiers: the customer at the front of a line is served, then pays.
  function stepLanes(dt) {
    S.lanes.forEach((lane, i) => {
      if (!lane.busy) {
        const front = lane.queue[0];
        if (front && Math.abs(front.x - queueX(0)) < 2 && Math.abs(front.y - (laneY(i) + 20)) < 2) { lane.busy = front; lane.t = SERVICE_TIME; }
      } else if ((lane.t -= dt) <= 0) {
        const c = lane.busy; removeFromLane(c);
        S.cash += c.sold; S.today.served++; S.today.revenue += c.sold; S.today.profit += c.sold - c.cost;
        S.rep = clamp(S.rep + 0.8, 0, 100);
        popup('+' + money(c.sold), 540, laneY(i) - 8, '#16a34a', 1.1); say(c, '😊', 1.3); sfx.sale();
        c.state = 'leave'; c.tx = -40; c.ty = 205 + rnd(-6, 6);
        updateHud();
      }
    });
  }

  function popup(text, x, y, color, life) { S.popups.push({ text, x, y, color: color || '#14213d', life: life || 1, max: life || 1 }); }

  // One step of the game (dt = seconds).
  function step(dt) {
    S.time += dt;
    if (S.status !== 'open') return;
    if (S.dayT < DAY_SECONDS) S.dayT += dt; else S.closeT += dt;
    while (S.schedI < S.sched.length && S.sched[S.schedI] <= S.dayT) { spawnCustomer(); S.schedI++; }
    stepLanes(dt);
    S.custs.forEach(c => stepCustomer(c, dt));
    S.custs = S.custs.filter(c => !c.gone);
    // After closing time, anyone still in the shop gets a short while to finish, then is shown out.
    if (S.dayT >= DAY_SECONDS && S.closeT > 15) S.custs.forEach(c => { if (c.state !== 'leave') { if (c.state === 'queue') { removeFromLane(c); S.stock[c.want] += c.qty; } c.state = 'leave'; c.tx = -40; c.ty = 205; } });
    if (S.dayT >= DAY_SECONDS && S.schedI >= S.sched.length && S.custs.length === 0) endDay();
  }
  // Visual effects age (runs every frame so popups finish nicely).
  function stepFx(dt) {
    for (const p of S.popups) { p.y -= 22 * dt; p.life -= dt; }
    S.popups = S.popups.filter(p => p.life > 0);
  }

  // ----- the end of a day -----
  function endDay() {
    sfx.close();
    const t = S.today, due = rent();
    S.cash -= due;
    const net = Math.round(t.profit - due);
    updateHud();
    // Did you win, go broke, or run out of days?
    if (S.cash >= diff().goal) { finish('win'); return; }
    if (S.cash < 0) { finish('broke'); return; }
    if (S.day >= DAYS) { finish('time'); return; }
    S.status = 'summary';
    refreshAll(); updateButtons();
    const lost = t.pricey + t.noStock + t.queue;
    const lines = [
      'Customers served: ' + t.served + (lost ? ' · lost: ' + lost : ''),
      'Sales ' + money(t.revenue) + ' · profit on items ' + money(t.profit) + ' · rent −' + money(due),
      'Today you ' + (net >= 0 ? 'made ' : 'lost ') + money(Math.abs(net)) + ' · Cash ' + money(S.cash)
    ];
    const tips = [];
    if (t.pricey >= 2) tips.push('💡 Several customers said "too pricey" — try lowering some prices.');
    if (t.noStock >= 2) tips.push('💡 You ran out of stock — buy more tomorrow morning!');
    if (t.queue >= 2) tips.push('💡 Lines were too long — an Extra Cashier would help.');
    if (!tips.length && t.served > 0 && t.pricey === 0 && t.noStock === 0) tips.push('💡 Nobody left unhappy! Maybe your prices could go up a little.');
    showOverlay('Day ' + S.day + ' complete', lines.concat(tips), [{ label: 'Next day ▶', fn: nextDay }]);
  }
  function nextDay() {
    if (S.status !== 'summary') return;
    S.day++; newMarket(); beginPrep();
  }
  function finish(how) {
    S.status = 'over'; S.won = how === 'win';
    const score = Math.round(S.cash + stockValue() + (S.won ? (DAYS - S.day) * 100 : 0));
    data.games++; if (S.won) data.wins++;
    const isBest = score > bestScore();
    if (isBest) data.best[prefs.diff] = score;
    saveData(); store.del('shop-save');
    S.won ? sfx.win() : sfx.lose();
    updateHud(); updateStats(); updateButtons(); refreshAll();
    const titles = { win: 'You reached the goal! 🏆', broke: 'You can\'t pay the rent! 😟', time: 'Time\'s up!' };
    const msg = {
      win: 'Your shop made ' + money(diff().goal) + ' on day ' + S.day + '. You are a shop-keeping star!',
      broke: 'The rent was due and you didn\'t have enough cash. Try keeping some cash back for rent next time.',
      time: 'You didn\'t quite reach ' + money(diff().goal) + ' in ' + DAYS + ' days.'
    };
    showOverlay(titles[how], [msg[how], 'Final score ' + money(score) + (isBest ? ' · new best! 🎉' : ''), 'Best (' + diff().label + '): ' + money(bestScore())], [
      { label: 'Play again', fn: () => newGame(true) }, { label: 'Back to start', fn: () => newGame(false), alt: true }
    ]);
  }

  // ----- auto-save -----
  function save() {
    if (S.status === 'ready' || S.status === 'over') return;
    store.set('shop-save', { diff: prefs.diff, day: S.day, cash: S.cash, rep: S.rep, stock: S.stock, basis: S.basis, price: S.price, idx: S.idx, lines: S.lines, up: S.up, event: S.event });
  }
  function loadSave(sv) {
    prefs.diff = DIFFS[sv.diff] ? sv.diff : 'normal'; savePrefs();
    Object.assign(S, { day: sv.day, cash: sv.cash, rep: sv.rep, stock: sv.stock, basis: sv.basis, price: sv.price, idx: sv.idx, lines: sv.lines, up: Object.assign({ shelves: 0, cashier: 0, ads: 0, decor: 0, supplier: 0 }, sv.up), event: sv.event || null, won: false });
    setTab('stock'); beginPrep();
  }

  /* ---------------------------------------------------------------
     4. DRAWING THE SHOP SCENE
     The canvas is resized to fit its wrapper, and scaled by devicePixelRatio so lines stay crisp on retina/phone screens.
     In tests (no canvas support) ctx is null and we skip drawing. The room itself never changes, so it is painted once onto a hidden layer.
     --------------------------------------------------------------- */
  const canvas = $('board');
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  const roomLayer = document.createElement('canvas');
  let scale = 1;

  function resize() {
    const wrap = $('boardWrap');
    const cssW = wrap.clientWidth || 400;
    const cssH = Math.round(cssW * H / W);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = canvas.width / W;
    buildRoom();
    draw();
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // The room: back wall, floor, door, and the checkout counters.
  function buildRoom() {
    roomLayer.width = canvas.width; roomLayer.height = canvas.height;
    const g = roomLayer.getContext && roomLayer.getContext('2d');
    if (!g) return;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.fillStyle = '#dfe9f7'; g.fillRect(0, 0, W, 100);                                          // back wall
    g.fillStyle = '#c4d3ea'; g.fillRect(0, 96, W, 6);
    for (let y = 102, r = 0; y < H; y += 28, r++) for (let x = (r % 2) * 30 - 30; x < W; x += 60) { g.fillStyle = (x / 60 + r) % 2 ? '#f4f7fc' : '#e8eef8'; g.fillRect(x, y, 60, 28); }   // floor tiles
    // Door on the left.
    g.fillStyle = '#7a8aa6'; g.fillRect(0, 168, 12, 70);
    g.fillStyle = '#b9e3ff'; g.fillRect(0, 172, 8, 62);
    // Checkout counters (one per possible lane).
    for (let i = 0; i < 2; i++) {
      const y = laneY(i);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(522, y + 6, 74, 36);
      g.fillStyle = '#4b5d80'; roundRect(g, 520, y - 6, 76, 40, 6); g.fill();
      g.fillStyle = '#6f84ad'; roundRect(g, 520, y - 6, 76, 14, 6); g.fill();
    }
  }

  function drawShelves() {
    PRODUCTS.forEach((p, i) => {
      const x = 4 + i * 75, open = unlocked(p.id);
      ctx.fillStyle = open ? '#b98b5a' : '#a3acbb'; roundRect(ctx, x, 40, 66, 52, 6); ctx.fill();
      ctx.fillStyle = open ? '#d4a672' : '#bcc4d1'; roundRect(ctx, x + 3, 43, 60, 46, 4); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (!open) { ctx.font = '24px system-ui, sans-serif'; ctx.fillText('🔒', x + 33, 66); return; }
      const n = S.stock[p.id] || 0, shown = Math.min(n, 3);
      ctx.font = '19px system-ui, sans-serif';
      if (n === 0) { ctx.globalAlpha = 0.25; ctx.fillText(p.icon, x + 33, 66); ctx.globalAlpha = 1; }
      for (let k = 0; k < shown; k++) ctx.fillText(p.icon, x + 16 + k * 17, 66);
      ctx.fillStyle = n === 0 ? '#dc2626' : n <= 2 ? '#d97706' : '#14213d'; ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(n === 0 ? 'EMPTY' : 'x' + n, x + 33, 83);
    });
  }

  function drawCustomer(c) {
    const bob = Math.sin(c.bob) * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(c.x, c.y + 14, 11, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = c.color; roundRect(ctx, c.x - 8, c.y - 2 + bob, 16, 16, 5); ctx.fill();
    ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
    ctx.fillText(c.face, c.x, c.y - 8 + bob);
    if (c.state === 'queue' && c.wait > PATIENCE * 0.6) { ctx.font = '13px system-ui, sans-serif'; ctx.fillText('💢', c.x + 12, c.y - 18); }
    if (c.bubble) {
      const w = Math.max(30, c.bubble.text.length * 7 + 14), bx = clamp(c.x - w / 2, 2, W - w - 2), by = c.y - 46;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#9fb0cc'; ctx.lineWidth = 1.5; roundRect(ctx, bx, by, w, 22, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#14213d'; ctx.font = '700 11px system-ui, sans-serif'; ctx.fillText(c.bubble.text, bx + w / 2, by + 11.5);
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (roomLayer.width) ctx.drawImage(roomLayer, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawShelves();
    // Cashiers behind the counters (you, plus the extra cashier if you hired one).
    for (let i = 0; i < 2; i++) {
      const y = laneY(i), has = i < laneCount();
      if (!has) { ctx.globalAlpha = 0.35; }
      ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(i === 0 ? '🧑‍💻' : '👩‍💼', 574, y - 12);
      ctx.fillText('🧾', 540, y + 3);
      ctx.globalAlpha = 1;
      if (!has) { ctx.fillStyle = 'rgba(20,33,61,.55)'; ctx.font = '700 9px system-ui, sans-serif'; ctx.fillText('closed', 558, y + 20); }
    }
    S.custs.slice().sort((a, b) => a.y - b.y).forEach(drawCustomer);
    // Sign + clock along the top.
    const open = S.status === 'open' || S.status === 'paused';
    ctx.fillStyle = open ? '#16a34a' : '#dc2626'; roundRect(ctx, 8, 8, 70, 24, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(open ? 'OPEN' : 'CLOSED', 43, 20.5);
    const hours = 9 + 8 * clamp(S.dayT / DAY_SECONDS, 0, 1), hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60 / 10) * 10;
    const label = (hh > 12 ? hh - 12 : hh) + ':' + (mm < 10 ? '0' : '') + mm + (hh >= 12 ? ' PM' : ' AM');
    ctx.fillStyle = '#14213d'; ctx.font = '800 14px system-ui, sans-serif'; ctx.fillText(open || S.dayT > 0 ? label : '9:00 AM', 120, 20.5);
    if (open) { ctx.fillStyle = 'rgba(20,33,61,.2)'; roundRect(ctx, 160, 14, 200, 12, 6); ctx.fill(); ctx.fillStyle = '#2563eb'; roundRect(ctx, 160, 14, Math.max(8, 200 * clamp(S.dayT / DAY_SECONDS, 0, 1)), 12, 6); ctx.fill(); }
    ctx.fillStyle = '#14213d'; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Day ' + S.day, W - 10, 20.5);
    // Floating "+$" popups.
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of S.popups) {
      ctx.globalAlpha = clamp(p.life / (p.max * 0.5), 0, 1);
      ctx.font = '900 ' + (p.text.length > 7 ? 26 : 15) + 'px system-ui, sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineJoin = 'round'; ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------
     Animation loop. Game steps are always 1/60 s (the speed button runs several per frame). It only runs while the shop is open
     (or popups are fading), so the page uses no battery while you are planning.
     --------------------------------------------------------------- */
  let raf = 0, lastT = 0, acc = 0;
  function frame(t) {
    raf = 0;
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);    // cap dt so a lag spike can't skip ahead
    lastT = t;
    acc += dt * S.speed;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    stepFx(dt);
    draw();
    if (S.status === 'open' || S.popups.length) raf = requestAnimationFrame(frame);
  }
  function startLoop() {
    if (raf || !window.requestAnimationFrame) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------
     5. THE SHOP SCREEN (under the scene): tabs, stock & price rows, upgrade rows
     The rows are built once and then updated in place (so a button you are pressing never gets replaced under your finger).
     --------------------------------------------------------------- */
  const tabBody = $('tabBody');
  const rowEls = {};     // product id -> { row, stock, cost, price, trend, buttons… }
  const upEls = {};      // upgrade key -> { row, lvl, btn }
  const lineEls = [];    // product-line unlock rows

  function buildStockRows() {
    tabBody.textContent = ''; Object.keys(rowEls).forEach(k => delete rowEls[k]);
    PRODUCTS.filter(p => unlocked(p.id)).forEach(p => {
      const row = el('div', 'prow'); row.dataset.id = p.id;
      const head = el('div', 'ph'); head.appendChild(el('span', 'pi', p.icon));
      const nm = el('div', 'pn'); nm.appendChild(el('b', '', p.name)); const mk = el('small', ''); nm.appendChild(mk); head.appendChild(nm);
      const st = el('div', 'ps'); head.appendChild(st);
      const price = el('div', 'pp');
      const minus = el('button', 'sq', '−'); minus.setAttribute('aria-label', 'Lower the price of ' + p.name);
      const val = el('b', 'pv'); const plus = el('button', 'sq', '+'); plus.setAttribute('aria-label', 'Raise the price of ' + p.name);
      minus.addEventListener('click', () => adjustPrice(p.id, -1)); plus.addEventListener('click', () => adjustPrice(p.id, 1));
      price.appendChild(el('small', '', 'Your price')); price.appendChild(minus); price.appendChild(val); price.appendChild(plus);
      const buy = el('div', 'pb');
      const b1 = el('button', 'btn small', ''), b5 = el('button', 'btn small', ''), bf = el('button', 'btn small alt', 'Fill');
      b1.addEventListener('click', () => buyStock(p.id, 1)); b5.addEventListener('click', () => buyStock(p.id, 5)); bf.addEventListener('click', () => buyStock(p.id, 999));
      bf.setAttribute('aria-label', 'Fill the shelf with ' + p.name);
      buy.appendChild(b1); buy.appendChild(b5); buy.appendChild(bf);
      row.appendChild(head); row.appendChild(price); row.appendChild(buy);
      tabBody.appendChild(row);
      rowEls[p.id] = { row, mk, st, val, b1, b5, bf };
    });
  }
  function buildUpgradeRows() {
    Object.keys(upEls).forEach(k => delete upEls[k]); lineEls.length = 0;
    tabBody.textContent = '';
    tabBody.appendChild(el('h4', 'sec', 'New product lines'));
    LINES.forEach((ln, i) => {
      if (i === 0) return;
      const row = el('div', 'urow'); row.appendChild(el('span', 'pi', ['', '🖥️', '💻', '🕹️'][i]));
      const t = el('div', 'ut'); t.appendChild(el('b', '', ln.name)); const d = el('small', '', PRODUCTS.filter(p => p.line === i).map(p => p.name).join(' & ')); t.appendChild(d); row.appendChild(t);
      const btn = el('button', 'btn small', ''); btn.addEventListener('click', () => unlockLine(i)); row.appendChild(btn);
      tabBody.appendChild(row); lineEls[i] = { row, btn };
    });
    tabBody.appendChild(el('h4', 'sec', 'Shop upgrades'));
    Object.keys(UPS).forEach(key => {
      const u = UPS[key], row = el('div', 'urow'); row.appendChild(el('span', 'pi', u.icon));
      const t = el('div', 'ut'); const nm = el('b', ''); t.appendChild(nm); t.appendChild(el('small', '', u.desc)); row.appendChild(t);
      const btn = el('button', 'btn small', ''); btn.addEventListener('click', () => buyUpgrade(key)); row.appendChild(btn);
      tabBody.appendChild(row); upEls[key] = { row, nm, btn };
    });
  }
  // Update the numbers/buttons in the stock rows.
  function refreshRows() {
    PRODUCTS.forEach(p => {
      const r = rowEls[p.id]; if (!r) return;
      const m = market(p.id), n = S.stock[p.id] || 0, cost = wholesale(p.id), cap = capacity(), pr = S.price[p.id];
      const trend = S.idx[p.id] > 1.04 ? ' ▲' : S.idx[p.id] < 0.96 ? ' ▼' : '';
      r.mk.textContent = 'Market ' + money(m) + trend + ' · Cost ' + money(cost);
      r.st.textContent = n + '/' + cap; r.st.className = 'ps' + (n === 0 ? ' empty' : n <= 2 ? ' low' : '');
      r.val.textContent = money(pr);
      r.val.className = 'pv' + (pr > m * 1.6 ? ' hot' : pr < cost ? ' loss' : '');
      r.b1.textContent = '+1 ' + money(cost); r.b5.textContent = '+5 ' + money(cost * 5);
      const open = S.status === 'prep' || S.status === 'open', room = cap - n;
      r.b1.disabled = !open || room < 1 || S.cash < cost; r.b5.disabled = !open || room < 5 || S.cash < cost * 5; r.bf.disabled = !open || room < 1 || S.cash < cost;
    });
  }
  function refreshUpgrades() {
    Object.keys(UPS).forEach(key => {
      const u = UPS[key], r = upEls[key]; if (!r) return;
      const lvl = S.up[key], max = u.costs.length;
      r.nm.textContent = u.name + (max > 1 ? '  (' + lvl + '/' + max + ')' : lvl ? '  ✓' : '');
      r.btn.textContent = lvl >= max ? 'Maxed' : money(u.costs[lvl]);
      r.btn.disabled = lvl >= max || S.cash < u.costs[lvl] || S.status === 'over';
    });
    LINES.forEach((ln, i) => {
      const r = lineEls[i]; if (!r) return;
      r.btn.textContent = S.lines[i] ? 'Unlocked ✓' : S.lines[i - 1] ? money(ln.cost) : '🔒 Unlock the one before';
      r.btn.disabled = S.lines[i] || !S.lines[i - 1] || S.cash < ln.cost || S.status === 'over';
    });
  }
  function refreshAll() { updateHud(); updateBanner(); if (S.tab === 'stock') refreshRows(); else refreshUpgrades(); }

  function setTab(tab) {
    S.tab = tab;
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    if (tab === 'stock') buildStockRows(); else buildUpgradeRows();
    refreshAll();
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // The banner above the tabs: tells you what to do now, plus today's news and the rent.
  function updateBanner() {
    const b = $('banner');
    let text;
    if (S.status === 'prep') text = '☀️ Morning — buy stock and set prices, then Open shop. Rent tonight: ' + money(rent()) + '.' + (S.event ? '  📰 ' + S.event.text : '');
    else if (S.status === 'open' || S.status === 'paused') text = '🛒 Shop is open! ' + (S.event ? '📰 ' + S.event.text : 'You can still restock and change prices.');
    else if (S.status === 'summary') text = '🌙 Day over — read the summary.';
    else text = 'Goal: reach ' + money(diff().goal) + ' within ' + DAYS + ' days.';
    b.textContent = text;
  }

  /* ---------------------------------------------------------------
     6. OVERLAY, HUD, SCOREBOARD, BUTTONS
     --------------------------------------------------------------- */
  const overlay = $('overlay');
  function hideOverlay() { overlay.hidden = true; overlay.textContent = ''; }
  // Show a card over the play area. buttons: [{label, fn, alt}]
  function showOverlay(title, lines, buttons) {
    overlay.textContent = '';
    overlay.appendChild(el('h3', '', title));
    lines.forEach(l => overlay.appendChild(el('p', '', l)));
    const row = el('div', 'row');
    buttons.forEach(b => {
      const btn = el('button', 'btn' + (b.alt ? ' alt' : ''), b.label);
      btn.addEventListener('click', b.fn);
      row.appendChild(btn);
    });
    overlay.appendChild(row);
    overlay.hidden = false;
  }
  function showReady() {
    const sv = store.get('shop-save', null), btns = [];
    if (sv && sv.day) btns.push({ label: 'Continue (day ' + sv.day + ')', fn: () => { audio(); loadSave(sv); } });
    btns.push({ label: sv && sv.day ? 'New shop' : 'Start the shop', fn: () => startNew(), alt: !!(sv && sv.day) });
    showOverlay('Welcome to your shop!', [
      'Each morning buy stock and set your prices. Then open the shop and customers will buy things.',
      'Charge too much and they leave; run out of stock and they get upset. Make ' + money(diff().goal) + ' within ' + DAYS + ' days to win!'
    ], btns);
  }
  function showPaused() {
    showOverlay('Paused', ['The shop is on hold — take a breath.'], [
      { label: 'Resume', fn: resumeGame },
      { label: 'New game', fn: () => newGame(false), alt: true }
    ]);
  }

  function updateHud() {
    $('cash').textContent = money(S.cash);
    $('day').textContent = Math.min(S.day, DAYS) + '/' + DAYS;
    $('rating').textContent = '★ ' + rating().toFixed(1);
  }
  // Saved scoreboard tiles.
  function updateStats() {
    const box = $('stats'); box.textContent = '';
    [['Best (' + diff().label + ')', money(bestScore())], ['Games', data.games], ['Wins', data.wins]].forEach(([label, val]) => {
      const t = el('div', 'stat'); t.appendChild(el('span', '', label)); t.appendChild(el('b', '', String(val))); box.appendChild(t);
    });
  }
  // Button labels and the pressed state of the pickers.
  function updateButtons() {
    const labels = { ready: 'Start', prep: 'Open shop', open: 'Pause', paused: 'Resume', summary: 'Next day', over: 'Start' };
    $('startBtn').textContent = labels[S.status] || 'Start';
    $('hintText').textContent = 'Buy stock, set prices (the market price shows under each item), then press Open shop. Too pricey = customers leave; empty shelves = unhappy customers. Space = open shop / pause · P = pause.';
    $('soundBtn').setAttribute('aria-pressed', String(soundOn));
    $('soundBtn').textContent = soundOn ? '🔊' : '🔇';
    $('speedBtn').textContent = S.speed + '×';
    document.querySelectorAll('#diffSeg button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.diff === prefs.diff)));
  }

  /* ---------------------------------------------------------------
     Game flow
     --------------------------------------------------------------- */
  // Reset everything. If autoStart is true, begin a brand new shop right away; otherwise show the start card.
  function newGame(autoStart) {
    S.status = 'ready'; S.day = 1; S.cash = diff().cash; S.rep = 50; S.won = false;
    S.stock = {}; S.basis = {}; S.price = {}; S.idx = {};
    S.lines = [true, false, false, false]; S.up = { shelves: 0, cashier: 0, ads: 0, decor: 0, supplier: 0 };
    S.custs = []; S.lanes = []; S.popups = []; S.dayT = 0; S.event = null; S.today = { served: 0, pricey: 0, noStock: 0, queue: 0, revenue: 0, profit: 0 };
    PRODUCTS.forEach(p => { S.idx[p.id] = 1; });
    PRODUCTS.filter(p => unlocked(p.id)).forEach(p => { S.stock[p.id] = 0; S.basis[p.id] = 0; S.price[p.id] = Math.round(p.price * 1.2); });
    hideOverlay(); setTab('stock'); updateStats(); updateButtons(); updateBanner(); draw();
    if (autoStart) startNew(); else showReady();
  }
  // Begin a fresh shop on day 1.
  function startNew() {
    audio(); store.del('shop-save');
    S.day = 1; S.cash = diff().cash; S.rep = 50;
    newMarketFirstDay(); setTab('stock'); beginPrep();
  }
  function newMarketFirstDay() { S.event = null; PRODUCTS.forEach(p => { S.idx[p.id] = 1; }); }
  function pauseGame() {
    if (S.status !== 'open') return;
    S.resumeTo = 'open'; S.status = 'paused';
    updateButtons(); refreshAll(); showPaused(); draw();
  }
  function resumeGame() {
    if (S.status !== 'paused') return;
    S.status = 'open'; hideOverlay(); updateButtons(); refreshAll(); startLoop();
  }
  function togglePause() { if (S.status === 'paused') resumeGame(); else pauseGame(); }

  /* ---------------------------------------------------------------
     Button wiring
     --------------------------------------------------------------- */
  $('startBtn').addEventListener('click', () => {
    if (S.status === 'ready') startNew();
    else if (S.status === 'prep') openShop();
    else if (S.status === 'summary') nextDay();
    else if (S.status === 'over') newGame(true);
    else togglePause();
  });
  $('newBtn').addEventListener('click', () => newGame(false));
  $('speedBtn').addEventListener('click', () => { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 3 : 1; updateButtons(); });
  $('soundBtn').addEventListener('click', () => { soundOn = !soundOn; prefs.sound = soundOn; savePrefs(); updateButtons(); if (soundOn) sfx.buy(); });
  // Difficulty picker: changing it starts a fresh shop (starting cash, rent and goal change).
  $('diffSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    prefs.diff = b.dataset.diff; savePrefs(); newGame(false);
  });
  // Reset scoreboard (asks first so a stray tap can't wipe your record).
  $('resetScores').addEventListener('click', () => {
    if (!window.confirm('Reset your best scores, games played and wins?')) return;
    data.best = {}; data.games = data.wins = 0; saveData(); updateStats();
  });
  // Keyboard: Space opens the shop / pauses / goes to the next day · P pauses.
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'enter')) return;      // a focused button handles its own press
    if (k === 'p') { e.preventDefault(); if (!e.repeat) togglePause(); }
    else if (k === ' ') {
      e.preventDefault();
      if (S.status === 'prep') openShop(); else if (S.status === 'summary') nextDay(); else if (S.status === 'open' || S.status === 'paused') togglePause();
    }
  });
  // Pause automatically if the tab is hidden.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  window.addEventListener('resize', resize);

  /* ---------------------------------------------------------------
     START-UP
     --------------------------------------------------------------- */
  newGame(false);
  resize();
})();
