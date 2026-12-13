// BELLGRAVE engine: a 15-floor roguelike deckbuilder built on one mechanic —
// burying cards. Discard effects, exhausts and unplayed cards all count as
// burials; every third burial rings the grave bell, which swaps the enemy's
// intent for a weaker one, deals damage, and grants Block. Cold-play: the run
// starts in combat on load, keys 1-5 play cards, E ends turn, A autopilots.
'use strict';
const C = {}; for (const c of BG.cards) C[c[0]] = { id: c[0], name: c[1], cost: c[2], type: c[3], art: c[4], text: c[5], bury: c[6] };
// Deterministic RNG so every screenshot and replay is reproducible.
let seed = 20261213;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const S = {
  floor: 1, hp: 72, maxhp: 72, gold: 99, relics: ['Cracked Bell'], deck: [], map: [],
  draw: [], hand: [], discard: [], exhaust: [], enemy: null, energy: 3, block: 0,
  strength: 0, thorns: 0, burials: 0, bells: 0, bellProgress: 0, turn: 1,
  powers: {}, log: [], screen: 'combat', reward: [], shop: [], event: null, auto: false,
  buriedThisTurn: 0, rangThisTurn: false, firstCardFree: false, over: false,
};
const has = name => S.relics.includes(name);
const bellNeed = () => has('Cracked Bell') ? 2 : 3;

function starterDeck() {
  return ['strike','strike','strike','strike','guard','guard','guard','shovel','dirt','eulogy','candle','ghost'];
}
function buildMap() {
  const kinds = ['battle','battle','event','battle','elite','rest','battle','shop','battle','event','elite','rest','battle','treasure','boss'];
  S.map = kinds.map((k, i) => ({ kind: k, floor: i + 1, done: false }));
}
const nodeIcon = k => ({ battle: '⚔️', elite: '💀', rest: '🔥', shop: '🛒', event: '❓', treasure: '🎁', boss: '👑' })[k];

function log(msg) { S.log.unshift(msg); S.log = S.log.slice(0, 9); }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.style.opacity = 1; setTimeout(() => t.style.opacity = 0, 1600); }
let AC = null;
function tone(f, d = 0.18, type = 'sine', g = 0.08) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), v = AC.createGain(); o.type = type; o.frequency.value = f;
    v.gain.setValueAtTime(g, AC.currentTime); v.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + d);
    o.connect(v).connect(AC.destination); o.start(); o.stop(AC.currentTime + d); } catch (e) {}
}
const bellSound = () => { tone(660, 1.1, 'sine', 0.14); tone(990, 0.9, 'sine', 0.07); tone(1320, 0.6, 'sine', 0.04); };

function newEnemy(floor) {
  const boss = floor === 15, elite = S.map[floor - 1].kind === 'elite';
  const pool = boss ? [BG.enemies[13]] : BG.enemies.slice(0, Math.min(13, 4 + floor));
  const e = pick(pool);
  const hp = Math.round(e[2] * (elite ? 1.45 : 1) * (1 + floor * 0.045));
  return { art: e[0], name: e[1], hp, maxhp: hp, style: e[3], poison: 0, weak: 0, vuln: 0, intent: null, boss, elite };
}
function rollIntent() {
  const e = S.enemy, f = S.floor;
  const table = {
    bite: [['attack', 8 + f], ['attack', 11 + f], ['buff', 0]],
    flurry: [['multi', 4 + Math.floor(f / 2)], ['attack', 9 + f], ['multi', 5 + Math.floor(f / 2)]],
    poison: [['poison', 3], ['attack', 8 + f], ['poison', 4]],
    steal: [['steal', 7 + f], ['attack', 10 + f], ['buff', 0]],
    hex: [['hex', 0], ['attack', 9 + f], ['hex', 0]],
    drain: [['drain', 9 + f], ['attack', 12 + f], ['buff', 0]],
    smash: [['attack', 15 + f], ['attack', 10 + f], ['buff', 0]],
    king: [['attack', 18], ['multi', 7], ['hex', 0], ['attack', 24]],
  }[e.style];
  const [kind, amt] = pick(table);
  e.intent = { kind, amt };
}
function intentText() {
  const i = S.enemy.intent; if (!i) return '…';
  const weak = S.enemy.weak > 0 ? 0.75 : 1;
  const feather = has('Raven Feather') ? 2 : 0;
  const dmg = a => Math.max(1, Math.round(a * weak) - feather);
  return { attack: `⚔️ Attacks for ${dmg(i.amt)}`, multi: `⚔️⚔️⚔️ Hits 3×${dmg(i.amt)}`,
    poison: `☣️ Poisons you (${i.amt})`, steal: `💰 Steals gold, hits ${dmg(i.amt)}`,
    hex: '🔮 Hexes: your cards cost +1 next turn', drain: `🩸 Drains ${dmg(i.amt)} HP`,
    buff: '💪 Gathers strength (+3)' }[i.kind];
}

function startFight() {
  S.enemy = newEnemy(S.floor);
  S.draw = shuffle([...S.deck]); S.hand = []; S.discard = []; S.exhaust = [];
  S.block = has('Crypt Keyring') ? 8 : 0; S.strength = has('Moon Charm') ? 1 : 0;
  S.thorns = has('Iron Chain') ? 2 : 0; S.powers = {}; S.turn = 1;
  S.burials = 0; S.bells = 0; S.bellProgress = 0; S.screen = 'combat'; S.over = false;
  S.firstCardFree = has('Undertaker Hat');
  rollIntent(); startTurn(true);
  log(`${S.enemy.art} ${S.enemy.name} rises on floor ${S.floor}. Bury cards to ring the bell!`);
}
function startTurn(first = false) {
  S.energy = 3 + (first && has('Eternal Candle') ? 1 : 0);
  S.block = first ? S.block : 0; S.buriedThisTurn = 0; S.rangThisTurn = false;
  if (S.powers.midnight) heal(2);
  drawCards(5 + (S.powers.lantern ? 1 : 0) + (first && has('Lucky Femur') ? 1 : 0));
}
function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (!S.draw.length) { S.draw = shuffle(S.discard); S.discard = []; }
    if (S.draw.length && S.hand.length < 10) S.hand.push(S.draw.pop());
  }
}
function heal(n) { S.hp = Math.min(S.maxhp, S.hp + n); }
function gainBlock(n) { S.block += n; }

function damageEnemy(n, label = '') {
  const e = S.enemy; if (!e || e.hp <= 0) return;
  let d = Math.round(n * (e.vuln > 0 ? 1.5 : 1) * (e.boss && has('Paper Crown') ? 1.25 : 1));
  e.hp -= d; log(`${label || 'Hit'} ${e.name} for ${d}.`);
  if (e.hp <= 0) winFight();
}
function hurtPlayer(n) {
  const blocked = Math.min(S.block, n); S.block -= blocked;
  const through = n - blocked; S.hp -= through;
  if (through > 0) log(`You take ${through} damage${blocked ? ` (${blocked} blocked)` : ''}.`);
  else log(`Block absorbs all ${n}.`);
  if (S.thorns && S.enemy) damageEnemy(S.thorns, 'Thorns sting');
  if (S.hp <= 0) { S.hp = 0; S.screen = 'dead'; S.over = true; }
}

// THE MECHANIC: burying a card fires its Burial line and charges the bell.
function buryCard(id, fromHandIndex = -1) {
  if (fromHandIndex >= 0) S.hand.splice(fromHandIndex, 1);
  S.discard.push(id); S.burials++; S.buriedThisTurn++; S.bellProgress++;
  log(`🪦 Buried ${C[id].name}. (${S.bellProgress}/${bellNeed()} to the bell)`);
  if (has('Gravedigger Gloves')) gainBlock(1);
  if (S.powers.gravedigger) gainBlock(2);
  burialEffect(id);
  if (S.buriedThisTurn === 3 && has('Embalming Fluid')) heal(3);
  if (S.bellProgress >= bellNeed()) ringBell();
}
function ringBell() {
  S.bellProgress = 0; S.bells++; S.rangThisTurn = true; bellSound();
  toast('🔔 THE GRAVE BELL RINGS!');
  const bell = document.querySelector('.bell'); if (bell) { bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring'); }
  // The dead swap the enemy's intent for a weaker one.
  const old = intentText();
  S.enemy.intent = { kind: 'attack', amt: Math.max(3, Math.floor((S.enemy.intent.amt || 8) / 2)) };
  log(`🔔 Bell! Intent swapped: “${old}” → “${intentText()}”.`);
  gainBlock(6);
  if (S.powers.organ) damageEnemy(6, 'Funeral Organ tolls');
  if (has('Soul Lantern Oil')) drawCards(1);
}
function burialEffect(id) {
  const e = S.enemy;
  switch (id) {
    case 'strike': case 'ghost': case 'bone': damageEnemy(id === 'strike' ? 2 : 3, 'Burial strike'); break;
    case 'guard': case 'seed': gainBlock(id === 'guard' ? 2 : 3); break;
    case 'shovel': case 'procession': case 'crypt': case 'chorus': drawCards(1); break;
    case 'dirt': case 'plot': S.energy += 1; break;
    case 'eulogy': heal(1); break;
    case 'candle': gainBlock(4); break;
    case 'scythe': damageEnemy(5, 'Buried scythe sweeps'); break;
    case 'coffin': gainBlock(5); break;
    case 'worm': e.poison += 2 + (has('Bone Rosary') ? 1 : 0); break;
    case 'plague': e.poison += 3; break;
    case 'bellrope': S.bellProgress += 1; break;
    case 'widow': case 'fog': e.weak += id === 'widow' ? 1 : 2; break;
    case 'headstone': case 'mausoleum': gainBlock(id === 'headstone' ? 8 : 10); break;
    case 'flowers': heal(2); break;
    case 'organ': case 'ashes': damageEnemy(4, 'Burial toll'); break;
    case 'gravedigger': case 'iron': case 'mirror': gainBlock(6); break;
    case 'moon': S.strength += 1; break;
    case 'will': S.gold += 10; break;
    case 'raven': e.vuln += 1; break;
    case 'spade': S.gold += 8; break;
    case 'undertaker': case 'saint': heal(3); break;
    case 'chain': damageEnemy(2, 'Chain'); damageEnemy(2, 'Chain'); break;
    case 'lantern': drawCards(2); break;
    case 'toll': S.bellProgress = bellNeed(); break;
    case 'heirloom': heal(4); break;
    case 'skeleton': damageEnemy(5, 'Skeleton'); break;
    case 'wreath': S.thorns += 2; break;
    case 'midnight': heal(5); break;
    case 'judgment': damageEnemy(10, 'Judgment'); break;
  }
}
function buryFromHand(n, label) {
  for (let i = 0; i < n && S.hand.length; i++) {
    // Bury the least useful card: highest cost first, attacks last.
    let idx = 0, best = -1;
    S.hand.forEach((id, j) => { const score = C[id].cost * 2 + (C[id].type === 'skill' ? 3 : 0); if (score > best) { best = score; idx = j; } });
    buryCard(S.hand[idx], idx);
  }
  if (label) log(label);
}

function playCard(index) {
  if (S.screen !== 'combat' || S.over) return;
  const id = S.hand[index]; if (!id) return;
  const card = C[id];
  const cost = S.firstCardFree ? 0 : card.cost + (S.hexed ? 1 : 0);
  if (cost > S.energy) { toast('Not enough energy ⚡'); return; }
  S.energy -= cost; S.firstCardFree = false;
  S.hand.splice(index, 1); S.discard.push(id);
  tone(card.type === 'attack' ? 220 : 440, 0.12, 'triangle', 0.06);
  const e = S.enemy, str = S.strength;
  switch (id) {
    case 'strike': damageEnemy(7 + str); break;
    case 'guard': gainBlock(6); break;
    case 'shovel': damageEnemy(5 + str); buryFromHand(1); break;
    case 'dirt': buryFromHand(1); gainBlock(3); break;
    case 'eulogy': drawCards(2); buryFromHand(1); break;
    case 'candle': S.energy += 1; break;
    case 'scythe': damageEnemy(14 + str); break;
    case 'coffin': gainBlock(9); break;
    case 'worm': damageEnemy(4 + str); e.poison += 3; break;
    case 'bellrope': S.bellProgress += 2; if (S.bellProgress >= bellNeed()) ringBell(); break;
    case 'widow': e.weak += 2; drawCards(1); break;
    case 'procession': { const h = [...S.hand]; S.hand = []; h.forEach(c => buryCard(c)); drawCards(4); break; }
    case 'headstone': damageEnemy(10 + str); gainBlock(6); break;
    case 'ghost': damageEnemy(6 + str + (S.rangThisTurn ? 6 : 0), 'Ghost Friend'); break;
    case 'flowers': heal(3); break;
    case 'organ': case 'gravedigger': case 'lantern': case 'midnight': S.powers[id] = 1; log(`${card.art} ${card.name} is in play.`); break;
    case 'moon': S.strength += 2; S.powers.moon = 1; break;
    case 'iron': gainBlock(14); break;
    case 'bone': damageEnemy(ri(3, 9) + str, 'Bone Dice'); break;
    case 'ashes': damageEnemy(8 + str); if (S.hand.length) { const x = S.hand.pop(); S.exhaust.push(x); S.burials++; S.bellProgress++; burialEffect(x); if (S.bellProgress >= bellNeed()) ringBell(); } break;
    case 'will': S.gold += 25; drawCards(1); break;
    case 'mausoleum': gainBlock(22); heal(4); break;
    case 'raven': damageEnemy(5 + str); e.vuln += 2; break;
    case 'chorus': e.weak += 2; drawCards(2); break;
    case 'spade': damageEnemy(6 + str); S.gold += S.burials; break;
    case 'crypt': drawCards(3); buryFromHand(2); break;
    case 'undertaker': { const before = e.hp; damageEnemy(9 + str); heal(Math.floor((before - Math.max(0, e.hp)) / 2)); break; }
    case 'plague': e.poison += 6; break;
    case 'saint': gainBlock(5); heal(2); break;
    case 'fog': e.weak += 3; break;
    case 'chain': damageEnemy(4 + str); damageEnemy(4 + str); break;
    case 'toll': damageEnemy(12 + 4 * S.bells + str, 'FINAL TOLL'); break;
    case 'plot': buryFromHand(2); S.energy += 2; break;
    case 'heirloom': heal(6); break;
    case 'skeleton': damageEnemy(5 + str); damageEnemy(5 + str); damageEnemy(5 + str); break;
    case 'wreath': gainBlock(7); S.thorns += 3; break;
    case 'judgment': damageEnemy(24 + str, 'JUDGMENT'); break;
    case 'seed': gainBlock(2); drawCards(1); break;
    case 'mirror': gainBlock(Math.max(4, S.enemy.intent.amt || 6)); break;
  }
  render();
}
function endTurn() {
  if (S.screen !== 'combat' || S.over) return;
  // Unplayed cards are buried — the bell feeds on what you could not use.
  const left = [...S.hand]; S.hand = [];
  left.forEach(id => buryCard(id));
  if (S.screen !== 'combat') { render(); return; } // bell may have killed
  const e = S.enemy;
  if (e.poison > 0) { damageEnemy(e.poison, '☣️ Poison'); e.poison = Math.max(0, e.poison - 1); if (S.screen !== 'combat') { render(); return; } }
  const i = e.intent, weak = e.weak > 0 ? 0.75 : 1, feather = has('Raven Feather') ? 2 : 0;
  const dmg = a => Math.max(1, Math.round(a * weak) - feather);
  S.hexed = false;
  if (i.kind === 'attack') hurtPlayer(dmg(i.amt));
  else if (i.kind === 'multi') { hurtPlayer(dmg(i.amt)); hurtPlayer(dmg(i.amt)); hurtPlayer(dmg(i.amt)); }
  else if (i.kind === 'poison') { S.hp -= i.amt; log(`☣️ Poison seeps in: -${i.amt} HP.`); }
  else if (i.kind === 'steal') { const g = Math.min(S.gold, 15); S.gold -= g; hurtPlayer(dmg(i.amt)); log(`💰 It steals ${g} gold.`); }
  else if (i.kind === 'hex') { S.hexed = true; log('🔮 Hexed: cards cost +1 next turn.'); }
  else if (i.kind === 'drain') { hurtPlayer(dmg(i.amt)); e.hp = Math.min(e.maxhp, e.hp + 6); }
  else if (i.kind === 'buff') { e.intent = { kind: 'attack', amt: 14 + S.floor }; log('💪 It gathers strength…'); render(); S.turn++; startTurn(); render(); return; }
  if (e.weak > 0) e.weak--; if (e.vuln > 0) e.vuln--;
  if (S.hp <= 0) { S.hp = 0; S.screen = 'dead'; S.over = true; render(); return; }
  rollIntent(); S.turn++; startTurn(); render();
}
function winFight() {
  const e = S.enemy;
  let gold = ri(18, 34) + S.floor * 2 + (e.elite ? 35 : 0);
  if (has('Widow’s Purse')) gold = Math.round(gold * 1.4);
  S.gold += gold;
  if (has('Velvet Coffin')) heal(6);
  log(`🏆 ${e.name} is buried for good. +${gold} gold, ${S.bells} bell(s) rung.`);
  tone(523, 0.3); tone(784, 0.4);
  if (e.boss) { S.screen = 'victory'; S.over = true; render(); return; }
  const pool = BG.cards.map(c => c[0]).filter(id => !['strike', 'guard'].includes(id));
  S.reward = shuffle(pool).slice(0, 3);
  S.screen = 'reward'; render();
}
function advance() {
  S.map[S.floor - 1].done = true;
  if (S.floor >= 15) { S.screen = 'victory'; render(); return; }
  S.floor++;
  const kind = S.map[S.floor - 1].kind;
  if (kind === 'battle' || kind === 'elite' || kind === 'boss') startFight();
  else if (kind === 'rest') S.screen = 'rest';
  else if (kind === 'shop') { S.shop = shuffle(BG.cards.map(c => c[0])).slice(0, 5).map(id => ({ id, price: Math.round((45 + C[id].cost * 35) * (has('Grave Diamond') ? 0.75 : 1)) })); S.screen = 'shop'; }
  else if (kind === 'treasure') { const r = pick(BG.relics.filter(r => !S.relics.includes(r[1]))); if (r) { S.relics.push(r[1]); if (r[1] === 'Named Headstone') { S.maxhp += 12; heal(12); } toast(`${r[0]} Relic: ${r[1]}`); } S.screen = 'treasure'; }
  else { S.event = pick(BG.events); S.screen = 'event'; }
  render();
}
function gainRelic() { const r = pick(BG.relics.filter(r => !S.relics.includes(r[1]))); if (r) { S.relics.push(r[1]); if (r[1] === 'Named Headstone') { S.maxhp += 12; heal(12); } return r; } S.gold += 60; return null; }

// Autopilot: proves cold-play — a full run with zero human clicks.
function autopilotStep() {
  if (S.over) return false;
  if (S.screen === 'combat') {
    let best = -1, bestScore = -1;
    S.hand.forEach((id, i) => { const c = C[id]; const cost = S.firstCardFree ? 0 : c.cost + (S.hexed ? 1 : 0);
      if (cost <= S.energy) { const s = (c.type === 'attack' ? 10 : 6) + c.cost * 3; if (s > bestScore) { bestScore = s; best = i; } } });
    if (best >= 0) playCard(best); else endTurn();
  } else if (S.screen === 'reward') { S.deck.push(S.reward[0]); advance(); }
  else if (S.screen === 'rest') { heal(Math.round(S.maxhp * (has('Pressed Flowers') ? 0.45 : 0.3))); advance(); }
  else if (S.screen === 'shop') { const it = S.shop.find(x => x.price <= S.gold); if (it) { S.gold -= it.price; S.deck.push(it.id); } advance(); }
  else if (S.screen === 'event') { heal(8); advance(); }
  else advance();
  return true;
}
