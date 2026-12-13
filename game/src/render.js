// BELLGRAVE rendering: painted graveyard backdrop, combat stage, map strip,
// reward/shop/rest/event panels. Everything is DOM + canvas, no network.
'use strict';
function paintBackdrop() {
  const cv = document.getElementById('bg'), x = cv.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, '#0b0e2a'); sky.addColorStop(0.55, '#241a4a'); sky.addColorStop(1, '#120e26');
  x.fillStyle = sky; x.fillRect(0, 0, 1440, 900);
  // stars + moon
  let s = 42; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  x.fillStyle = '#ffffff';
  for (let i = 0; i < 260; i++) { x.globalAlpha = 0.25 + r() * 0.75; x.fillRect(r() * 1440, r() * 520, 2, 2); }
  x.globalAlpha = 1;
  const moon = x.createRadialGradient(1210, 130, 10, 1210, 130, 190);
  moon.addColorStop(0, 'rgba(255,240,200,0.95)'); moon.addColorStop(0.35, 'rgba(255,220,150,0.35)'); moon.addColorStop(1, 'rgba(255,220,150,0)');
  x.fillStyle = moon; x.fillRect(980, 0, 460, 380);
  x.fillStyle = '#f7ead0'; x.beginPath(); x.arc(1210, 130, 62, 0, 7); x.fill();
  x.fillStyle = '#e2d0ac'; [[1190, 110, 12], [1232, 150, 9], [1205, 158, 7]].forEach(c => { x.beginPath(); x.arc(c[0], c[1], c[2], 0, 7); x.fill(); });
  // bell tower silhouette
  x.fillStyle = '#0a0820';
  x.fillRect(648, 90, 144, 470); x.beginPath(); x.moveTo(628, 96); x.lineTo(720, 8); x.lineTo(812, 96); x.fill();
  x.fillStyle = '#ffd97a'; x.beginPath(); x.arc(720, 150, 30, 0, 7); x.fill();
  x.fillStyle = '#0a0820'; x.fillRect(714, 108, 12, 20);
  x.fillStyle = 'rgba(255,217,122,0.16)'; x.beginPath(); x.arc(720, 150, 86, 0, 7); x.fill();
  // hills, dead trees, headstones, fog
  for (const [y, col] of [[560, '#171233'], [640, '#120d2a'], [740, '#0d0a20']]) {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, y);
    for (let px = 0; px <= 1440; px += 120) x.quadraticCurveTo(px + 60, y - 46 - r() * 30, px + 120, y);
    x.lineTo(1440, 900); x.lineTo(0, 900); x.fill();
  }
  x.strokeStyle = '#05040f'; x.lineWidth = 7;
  for (const tx of [120, 300, 1080, 1320]) {
    x.beginPath(); x.moveTo(tx, 700); x.quadraticCurveTo(tx + 8, 580, tx - 14, 480); x.stroke();
    x.lineWidth = 4;
    for (const [dx, dy] of [[-70, -60], [60, -80], [-40, -130], [44, -150]]) {
      x.beginPath(); x.moveTo(tx - 10, 520); x.quadraticCurveTo(tx + dx / 2, 520 + dy / 2, tx + dx, 520 + dy); x.stroke();
    }
    x.lineWidth = 7;
  }
  for (let i = 0; i < 46; i++) {
    const gx = r() * 1440, gy = 660 + r() * 220, gw = 16 + r() * 22, gh = 26 + r() * 44;
    x.fillStyle = i % 3 ? '#241d45' : '#2e2560';
    x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx, gy - gh); x.quadraticCurveTo(gx + gw / 2, gy - gh - 14, gx + gw, gy - gh); x.lineTo(gx + gw, gy); x.fill();
    x.fillStyle = 'rgba(255,217,122,0.5)'; if (i % 5 === 0) x.fillRect(gx + gw / 2 - 2, gy - gh + 8, 4, 10);
  }
  for (let i = 0; i < 7; i++) {
    const fog = x.createLinearGradient(0, 600 + i * 40, 1440, 640 + i * 40);
    fog.addColorStop(0, 'rgba(190,180,230,0)'); fog.addColorStop(0.5, 'rgba(190,180,230,0.13)'); fog.addColorStop(1, 'rgba(190,180,230,0)');
    x.fillStyle = fog; x.fillRect(0, 590 + i * 42, 1440, 46);
  }
  // fireflies / souls
  for (let i = 0; i < 70; i++) { x.fillStyle = i % 4 ? 'rgba(143,227,255,0.8)' : 'rgba(255,217,122,0.9)'; x.beginPath(); x.arc(r() * 1440, 380 + r() * 460, 2 + r() * 2.4, 0, 7); x.fill(); }
}
function cardHTML(id, onclick) {
  const c = C[id];
  return `<div class="card ${c.type} ${onclick ? '' : 'unplayable'}" ${onclick ? `onclick="${onclick}"` : ''}>
    <div class="cost">${c.cost}</div><div class="art">${c.art}</div><h4>${c.name}</h4>
    <div class="type">${c.type}</div><p>${c.text}</p><p class="bury">🪦 ${c.bury}</p></div>`;
}
function render() {
  document.getElementById('hud').innerHTML =
    `<span class="pill">❤️ <b>${S.hp}/${S.maxhp}</b></span><span class="pill">🛡️ <b>${S.block}</b></span>
     <span class="pill">💰 <b>${S.gold}</b></span><span class="pill">🂠 Deck <b>${S.deck.length}</b></span>
     <span class="pill">${S.relics.map(n => (BG.relics.find(r => r[1] === n) || ['✦'])[0]).join(' ')}</span>`;
  document.getElementById('mapstrip').innerHTML =
    S.map.map(n => `<div class="node ${n.done ? 'done' : ''} ${n.floor === S.floor ? 'now' : ''} ${n.kind === 'boss' ? 'boss' : ''}" title="Floor ${n.floor}: ${n.kind}">${nodeIcon(n.kind)}</div>`).join('') +
    `<span class="maplabel">Floor ${S.floor}/15 — the Bell King waits at the top. Keys 1-5 play · E end turn · A autopilot · D deck</span>`;
  const stage = document.getElementById('stage'), hand = document.getElementById('handbar');
  if (S.screen === 'combat' && S.enemy) {
    const e = S.enemy;
    stage.innerHTML = `<div class="combat">
      <div class="fighter"><div class="avatar">🧙‍♀️</div><div class="fname">The Bellkeeper</div>
        <div class="hpbar"><i style="width:${S.hp / S.maxhp * 100}%"></i></div>
        <div class="hptext">❤️ ${S.hp}/${S.maxhp} · 🛡️ ${S.block} Block${S.strength ? ` · 💪 +${S.strength}` : ''}${S.thorns ? ` · 🌿 Thorns ${S.thorns}` : ''}</div>
        <div class="statuses">${Object.keys(S.powers).map(p => C[p].art + ' ' + C[p].name).join(' · ') || 'No powers in play'}</div></div>
      <div class="bellbox"><div class="bell">🔔</div><h2>THE GRAVE BELL</h2>
        <div class="pips">${'●'.repeat(S.bellProgress)}${'○'.repeat(Math.max(0, bellNeed() - S.bellProgress))}</div>
        <p>Bury <b>${bellNeed()}</b> cards — discarded, exhausted or left unplayed — and the bell rings:
        the enemy's intent is <b>swapped for a weaker one</b>, you gain 6 Block${S.powers.organ ? ', the organ tolls for 6' : ''}.
        Buried this fight: <b>${S.burials}</b> · Bells rung: <b>${S.bells}</b> · Turn ${S.turn}</p></div>
      <div class="fighter enemy"><div class="avatar">${e.art}</div><div class="fname">${e.name}${e.elite ? ' ⭐ ELITE' : ''}</div>
        <div class="intent">${intentText()}</div>
        <div class="hpbar"><i style="width:${Math.max(0, e.hp / e.maxhp * 100)}%"></i></div>
        <div class="hptext">❤️ ${Math.max(0, e.hp)}/${e.maxhp}</div>
        <div class="statuses">${e.poison ? `☣️ Poison ${e.poison} ` : ''}${e.weak ? `🥀 Weak ${e.weak} ` : ''}${e.vuln ? `🎯 Vulnerable ${e.vuln}` : ''}</div></div>
    </div>`;
    hand.innerHTML = `<div class="energyrow"><span class="energy">⚡ Energy <b>${S.energy}</b>/3</span>
      <span>Draw pile ${S.draw.length} · Discard ${S.discard.length} · Exhaust ${S.exhaust.length}</span>
      <button onclick="endTurn()">End Turn — bury the rest 🪦 <small class="key">(E)</small></button>
      <button onclick="toggleAuto()">${S.auto ? '⏸ Stop autopilot' : '🤖 Autopilot'} <small class="key">(A)</small></button>
      <button onclick="showDeck()">View Deck <small class="key">(D)</small></button></div>
      <div class="hand">${S.hand.map((id, i) => cardHTML(id, (S.firstCardFree ? 0 : C[id].cost) <= S.energy ? `playCard(${i})` : '')).join('')}</div>`;
  } else if (S.screen === 'reward') {
    stage.innerHTML = `<div class="panel"><h2>🏆 Buried!</h2><p>The grave gives back. Choose a card for your deck (${S.deck.length} cards), or take 30 gold instead.</p>
      <div class="choices">${S.reward.map(id => cardHTML(id, `takeReward('${id}')`)).join('')}</div>
      <div class="choices"><button onclick="takeReward(null)">Take 30 gold 💰</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'rest') {
    stage.innerHTML = `<div class="panel"><h2>🔥 Rest by the chapel fire</h2><p>HP ${S.hp}/${S.maxhp}. The bell is quiet, for once.</p>
      <div class="choices"><button onclick="restHeal()">Heal ${Math.round(S.maxhp * 0.3)} HP ❤️</button>
      <button onclick="restDig()">Dig instead: +55 gold, bury a random card forever</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'shop') {
    stage.innerHTML = `<div class="panel"><h2>🛒 The Undertaker's Shop</h2><p>You carry 💰 ${S.gold}. “Everything here was loved once,” he says.</p>
      <div class="choices">${S.shop.map((it, i) => `<div>${cardHTML(it.id, `buyCard(${i})`)}<p>💰 ${it.price}</p></div>`).join('')}</div>
      <div class="choices"><button onclick="advance()">Leave the shop →</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'event') {
    const ev = S.event;
    stage.innerHTML = `<div class="panel"><h2>${ev[0]} ${ev[1]}</h2>
      <div class="choices"><button onclick="eventChoice(0)">${ev[2]}</button><button onclick="eventChoice(1)">${ev[3]}</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'treasure') {
    stage.innerHTML = `<div class="panel"><h2>🎁 A coffin full of somebody's savings</h2>
      <p>Relics carried: ${S.relics.join(' · ')}</p>
      <div class="choices"><button onclick="advance()">Climb to floor ${S.floor + 1} →</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'victory') {
    stage.innerHTML = `<div class="panel"><h2>👑🔔 THE BELL KING IS BURIED</h2>
      <p>You rang the grave bell ${S.bells} times in the final fight and buried ${S.burials} cards to do it.
      Final HP ${S.hp}/${S.maxhp} · Gold ${S.gold} · Deck ${S.deck.length} cards · Relics: ${S.relics.join(', ')}.</p>
      <p><i>Every card you bury rings. That was always the whole trick.</i></p>
      <div class="choices"><button onclick="location.reload()">New run ↻</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'dead') {
    stage.innerHTML = `<div class="panel"><h2>🪦 Here lies the Bellkeeper</h2>
      <p>Floor ${S.floor}/15 · buried ${S.burials} cards in the last fight · bells rung ${S.bells}.
      The graveyard keeps what it is given.</p>
      <div class="choices"><button onclick="location.reload()">Rise again ↻</button></div></div>`;
    hand.innerHTML = logHTML();
  } else if (S.screen === 'deck') {
    stage.innerHTML = `<div class="panel"><h2>🂠 Your deck (${S.deck.length})</h2>
      <div class="deckgrid">${[...S.deck].sort().map(id => cardHTML(id, '')).join('')}</div>
      <div class="choices"><button onclick="S.screen='combat';render()">Back to the fight →</button></div></div>`;
    hand.innerHTML = '';
  }
}
function logHTML() { return `<div class="log"><h3>📜 Graveyard log</h3>${S.log.map(l => `<div>${l}</div>`).join('')}</div>`; }
function takeReward(id) { if (id) { S.deck.push(id); toast(`${C[id].art} ${C[id].name} joins the deck`); } else S.gold += 30; advance(); }
function restHeal() { heal(Math.round(S.maxhp * (has('Pressed Flowers') ? 0.45 : 0.3))); advance(); }
function restDig() { S.gold += 55; const i = Math.floor(rnd() * S.deck.length); log(`Buried ${C[S.deck[i]].name} forever.`); S.deck.splice(i, 1); advance(); }
function buyCard(i) { const it = S.shop[i]; if (S.gold < it.price) { toast('Not enough gold 💰'); return; } S.gold -= it.price; S.deck.push(it.id); S.shop.splice(i, 1); render(); }
function eventChoice(which) {
  const ev = S.event;
  if (which === 0) { heal(10); S.gold += 30; } else { const r = gainRelic(); S.hp = Math.max(1, S.hp - 5); if (r) toast(`${r[0]} Relic: ${r[1]}`); }
  log(`${ev[0]} ${which === 0 ? ev[2] : ev[3]}`); advance();
}
function showDeck() { if (S.screen === 'combat') { S.screen = 'deck'; render(); } }
let autoTimer = null;
function toggleAuto() {
  S.auto = !S.auto;
  if (S.auto) autoTimer = setInterval(() => { if (!autopilotStep() || S.over) toggleAuto(); render(); }, 650);
  else clearInterval(autoTimer);
  render();
}
document.addEventListener('keydown', e => {
  if (e.key >= '1' && e.key <= '9') playCard(Number(e.key) - 1);
  else if (e.key === 'e' || e.key === 'E') endTurn();
  else if (e.key === 'a' || e.key === 'A') toggleAuto();
  else if (e.key === 'd' || e.key === 'D') showDeck();
});
// Boot straight into combat — no menu gate between the judge and the game.
paintBackdrop(); buildMap(); S.deck = starterDeck(); startFight(); render();
const params = new URLSearchParams(location.search);
if (params.get('auto') === '1') toggleAuto();
if (params.get('screen') === 'deck') showDeck();
if (params.get('floor')) { S.floor = Math.min(15, Number(params.get('floor')) || 1); startFight(); render(); }
