// Candy MoDster: two kids, one screen. Three jars, each with a secret number of candies.
// On your turn pick a jar, then either bag it (bag sizes 2-10: the leftovers, count mod size,
// roll out as a clue) or guess its exact count. Crack jars to earn stars; first to 6 wins.
(() => {
const $ = id => document.getElementById(id);
const GOAL = 6, LOCKS = 2;
const JARS = [
  {name: 'Small jar', max: 20, stars: 1, lid: '#80ed99'},
  {name: 'Medium jar', max: 50, stars: 2, lid: '#ffd23f'},
  {name: 'Big jar', max: 100, stars: 3, lid: '#ff4d6d'},
];
const COLORS = ['#ff4d6d', '#ffd23f', '#3ad1c8', '#7b5cff', '#ff8a3d', '#4cc9f0', '#80ed99'];
let names, stars, locks, stats, jars, turn, starter = 0, sel = 0, typed = '', busy = false, playing = false;
let lockMode = false, race = null, turnNo = 0, sound = false, audio = null, helperOn = false;

/* fit the 1280x960 stage to any window (site frame or popup) */
const stage = $('stage');
function fit() { stage.style.transform = `scale(${Math.min(innerWidth/1280, innerHeight/960)})`; }
addEventListener('resize', fit); fit();

/* sound, only after a player turns it on */
$('soundBtn').onclick = () => {
  sound = !sound;
  if (sound && !audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  $('soundBtn').textContent = 'Sound: ' + (sound ? 'on' : 'off');
  $('soundBtn').setAttribute('aria-pressed', sound); beep(660, .1);
};
function beep(f, d = .12, type = 'triangle', v = .18, delay = 0) {
  if (!sound || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d);
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rival = p => 1 - p;
const candy = (i, delay) => `<i class="candy" style="background:${COLORS[i % COLORS.length]}${delay != null ? `;animation-delay:${delay}ms` : ''}"></i>`;
const say = s => { $('bubble').innerHTML = `<span>${s}</span>`; };
const mood = m => { $('monster').setAttribute('class', 'monster ' + (m || '')); };
const nm = p => esc(names[p]);

/* ---------- build the jars, buttons and keypad ---------- */
const jarsEl = $('jars');
JARS.forEach((J, j) => {
  const col = document.createElement('div'); col.className = 'jarcol'; col.id = 'jar' + j; col.tabIndex = 0;
  let dots = ''; const n = [10, 18, 28][j];
  for (let i = 0; i < n; i++) dots += `<circle cx="${30 + Math.random()*140}" cy="${130 + Math.random()*95}" r="10" fill="${COLORS[i % COLORS.length]}" stroke="#2a1b5a" stroke-width="3"/>`;
  col.innerHTML = `<div class="jarbox"><svg viewBox="0 0 200 240" aria-hidden="true">
      <rect class="lid" x="38" y="10" width="124" height="30" rx="10" fill="${J.lid}" stroke="#2a1b5a" stroke-width="7"/>
      <path d="M48 44 h104 v18 q36 20 36 70 v70 q0 30 -30 30 h-116 q-30 0 -30 -30 v-70 q0 -50 36 -70 z" fill="#e8f7ff" stroke="#2a1b5a" stroke-width="7"/>${dots}</svg>
      <div class="qmark" id="q${j}">?</div><div class="lolli"></div></div>
    <div class="jname">${J.name}</div><div class="jinfo">1 to ${J.max} candies, ${'★'.repeat(J.stars)}</div>
    <div class="lockedtag">Locked!</div><ol class="jclues" id="clues${j}"></ol>`;
  col.onclick = () => pickJar(j);
  col.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickJar(j); } };
  jarsEl.appendChild(col);
});
for (let g = 2; g <= 10; g++) {
  const b = document.createElement('button'); b.id = 'bag' + g;
  b.innerHTML = `<span class="n">${g}</span><span class="bd">${Array.from({length: g}, (_, i) => `<i style="background:${COLORS[i % COLORS.length]}"></i>`).join('')}</span>`;
  b.setAttribute('aria-label', g + ' candies in each bag'); b.onclick = () => bag(g); $('bagbtns').appendChild(b);
}
['1','2','3','4','5','6','7','8','9','0','⌫','C'].forEach(k => {
  const b = document.createElement('button'); b.textContent = k;
  b.setAttribute('aria-label', k === '⌫' ? 'Delete' : k === 'C' ? 'Clear' : k);
  b.onclick = () => typeKey(k); $('keys').appendChild(b);
});
$('guessBtn').onclick = () => guess();
$('rulesBtn').onclick = () => {
  if (!playing || busy || race) return;
  slide(1, true);
};
function confirmCard(title, text, yesLabel, onYes) {
  if (!playing || busy || race) return;
  showCard(`<h2>${title}</h2><p>${text}</p>
    <div style="display:flex;gap:14px;justify-content:center"><button class="big" id="yesBtn">${yesLabel}</button>
    <button class="big" id="noNew" style="background:#fff">Keep playing</button></div>`);
  $('yesBtn').onclick = () => { $('overlay').classList.add('hide'); onYes(); };
  $('noNew').onclick = () => $('overlay').classList.add('hide'); $('noNew').focus();
}
$('restartBtn').onclick = () => confirmCard('Restart the game?', 'Same players, brand-new jars. The stars so far will be lost.', 'Restart', () => { starter = 0; newGame(); });
$('menuBtn').onclick = () => confirmCard('Go back to the menu?', 'This game will end, and you can enter new names.', 'Menu', () => title());
$('helpBtn').onclick = () => { helperOn = !helperOn; render(); };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && $('startBtn')) $('startBtn').click(); return; }
  if (!$('overlay').classList.contains('hide')) { if (e.key === 'Escape' && $('backBtn')) $('backBtn').click(); else if (e.key === 'Escape' && $('noNew')) $('noNew').click(); return; }
  if (!playing) return;
  if (/^[0-9]$/.test(e.key)) typeKey(e.key);
  else if (e.key === 'Backspace') typeKey('⌫');
  else if (e.key === 'Enter') guess();
});

/* ---------- jars ---------- */
function freshJar(j) {
  const J = JARS[j];
  return {N: 1 + Math.floor(Math.random()*J.max), possible: Array.from({length: J.max + 1}, (_, n) => n >= 1),
          used: new Set(), clues: [], lockedFor: null, lockedAt: -9, bags: 0};
}
function canUse(j, p) { return jars[j].lockedFor !== p; }

function pickJar(j) {
  if (!playing || busy || race) return;
  if (!canUse(j, turn)) { err('That jar is locked this turn!'); beep(150, .15, 'square', .08); return; }
  sel = j; err(''); render();
}

/* ---------- packing animation (short): fill ONE bag so kids see what "bags of g" means ---------- */
async function packAnim(j, g, N) {
  const pk = $('pack'), slots = $('pkSlots'), bagEl = $('pkBag'), fly = $('pkFly'), cap = $('pkCap');
  $('pkLid').setAttribute('fill', JARS[j].lid);
  bagEl.className = 'pk-bag'; fly.innerHTML = '';
  slots.innerHTML = '<i></i>'.repeat(g);
  $('pkTag').textContent = `${g}`;
  cap.innerHTML = `Putting <b>${g}</b> candies in every bag...`;
  pk.classList.remove('hide');
  const fill = Math.min(g, N), step = Math.max(55, Math.min(110, 700/g));
  for (let i = 0; i < fill; i++) {
    const c = document.createElement('i'); c.className = 'candy';
    c.style.background = COLORS[i % COLORS.length]; c.style.left = '74px'; c.style.top = '66px';
    fly.appendChild(c); c.getBoundingClientRect();
    c.style.left = (209 + (i % 5)*42) + 'px'; c.style.top = (53 + Math.floor(i/5)*42) + 'px';
    beep(500 + i*45, .05, 'sine', .08);
    await wait(step);
  }
  await wait(300);
  if (N < g) {
    bagEl.classList.add('short');
    cap.innerHTML = `Only <b>${N}</b>! Not enough to fill the bag.`;
    beep(180, .3, 'sawtooth', .08);
  } else {
    bagEl.classList.add('full');
    beep(880, .12, 'triangle', .12);
  }
  await wait(1200);
  pk.classList.add('hide'); fly.innerHTML = '';
}

/* ---------- bag it ---------- */
async function bag(g) {
  if (!playing || busy || race) return;
  const J = jars[sel], j = sel, p = turn;
  if (J.used.has(g)) return;
  busy = true; J.used.add(g); render();
  say(`${nm(p)} picks <b>${g} in every bag</b> for the ${JARS[j].name.toLowerCase()}.`);
  mood('chomp'); table(0, '', '');
  await packAnim(j, g, J.N);
  mood('');

  if (g > J.N) return spill(j, p, g);

  const r = J.N % g, perfect = r === 0; J.bags++;
  for (let n = 1; n <= JARS[j].max; n++) if (n < g || n % g !== r) J.possible[n] = false;
  J.clues.unshift({html: `${g} per bag`, r, cls: perfect ? 'perfect' : '', tag: perfect ? 'perfect!' : `${r} left`});
  table(r);
  if (perfect) {
    stats[p].perfect++; mood('shock');
    say(`${g} in every bag... <b>no leftovers!</b> Perfect bags! ${nm(p)}, go again!`);
    note(p, `Perfect bags of ${g}!`);
    [660, 880, 1100].forEach((f, i) => beep(f, .12, 'triangle', .15, i*.1));
  } else {
    mood('');
    say(`${g} in every bag... <b>${r} left over!</b>`);
    for (let i = 0; i < r; i++) beep(700 + i*40, .06, 'sine', .1, i*.06);
  }
  render(true);
  await wait(1500);
  busy = false;
  perfect ? render() : passTurn();
}

/* ---------- too big: the monster can't fill one bag and dumps the jar; only the rival may count ---------- */
async function spill(j, p, g) {
  const J = jars[j], o = rival(p);
  mood('laugh'); beep(200, .5, 'sawtooth', .1);
  say(`${g} in every bag? I can't even fill <b>one</b> bag! Fine, here's everything! ${nm(o)}, count them!`);
  table(J.N, 'spill');
  for (let n = g; n <= JARS[j].max; n++) J.possible[n] = false; // too big means fewer than g candies
  J.clues.unshift({html: `${g} per bag`, r: 0, cls: 'nope', tag: `too big! (under ${g})`});
  render(true);
  await wait(700);
  race = {p: o, j, spiller: p};
  busy = false; sel = j; typed = ''; render();
  $('prompt').textContent = `${names[o]}, count all the candies!`;
}
function raceMiss(why) {
  const {j, spiller, p} = race; race = null;
  const J = jars[j];
  for (let n = 1; n <= JARS[j].max; n++) J.possible[n] = n === J.N; // everyone saw the dumped candies
  mood(''); say(`${nm(p)} ${why}! The candies go back in the jar. ${nm(spiller)}, your turn.`);
  beep(150, .25, 'square', .08); table(0, '', 'Leftover candies land here');
  clearLocksFor(p); turn = spiller; turnNo++; render();
}

/* ---------- guess the exact number ---------- */
function typeKey(k) {
  if (!playing || busy) return;
  err('');
  if (k === '⌫') typed = typed.slice(0, -1);
  else if (k === 'C') typed = '';
  else if (typed.length < 3) typed = (typed + k).replace(/^0+/, '');
  $('display').textContent = typed;
}
async function guess() {
  if (!playing || busy) return;
  if (!typed) return err('Type a number first.');
  const n = Number(typed), j = race ? race.j : sel, J = jars[j];
  if (n < 1 || n > JARS[j].max) return err(`This jar has 1 to ${JARS[j].max} candies.`);
  typed = ''; $('display').textContent = '';
  if (race) { if (n === J.N) { const p = race.p; race = null; stats[p].counter = true; return crack(j, p); } return raceMiss(`counted ${n}, not right`); }
  if (n === J.N) return crack(j, turn);
  busy = true; mood('laugh');
  say(`${n}? <b>Nope!</b> Not ${n} candies.`); beep(160, .2, 'square', .08);
  J.possible[n] = false;
  J.clues.unshift({html: `Guessed ${n}`, r: 0, cls: 'nope', tag: 'nope'});
  render(true);
  await wait(1200); busy = false; passTurn();
}

async function crack(j, p) {
  busy = true; const J = jars[j], col = $('jar' + j);
  stars[p] += JARS[j].stars;
  if (j === 2) stats[p].boss = true;
  if (J.bags <= 2 && j > 0) stats[p].mind = true;
  col.classList.add('open'); $('q' + j).textContent = J.N;
  mood('shock'); say(`Nooo! ${nm(p)} cracked the ${JARS[j].name.toLowerCase()}! It had <b>${J.N}</b> candies. +${JARS[j].stars} ${JARS[j].stars > 1 ? 'stars' : 'star'}!`);
  note(p, `Cracked the ${JARS[j].name.toLowerCase()} (${J.N})!`);
  table(Math.min(J.N, 40)); confetti(p);
  [523, 659, 784, 1046].forEach((f, i) => beep(f, .18, 'triangle', .15, i*.12));
  render(); await wait(2200);
  col.classList.remove('open'); $('q' + j).textContent = '?';
  if (stars[p] >= GOAL) return finish(p);
  jars[j] = freshJar(j); busy = false;
  say(`Here's a new ${JARS[j].name.toLowerCase()}!`); table(0, '', 'Leftover candies land here');
  clearLocksFor(p); turn = rival(p); turnNo++; autoSelect(); render();
}

/* ---------- turns ---------- */
function clearLocksFor(p) { for (const J of jars) if (J.lockedFor === p) J.lockedFor = null; }
function passTurn() {
  clearLocksFor(turn); turn = rival(turn); turnNo++; lockMode = false;
  autoSelect(); mood(''); render();
}
function autoSelect() { if (!canUse(sel, turn)) sel = [0, 1, 2].find(j => canUse(j, turn)); }

/* ---------- drawing ---------- */
function table(count, cls = '', text = 'no candies left over') {
  const t = $('table'); t.className = 'table' + (cls ? ' ' + cls : '');
  t.innerHTML = count ? Array.from({length: count}, (_, i) => candy(i, Math.round(i*Math.min(70, 900/count)))).join('')
                      : `<span class="empty">${text}</span>`;
}
function note(p, s) { $('note' + p).textContent = s; }
function err(s) { $('err').textContent = s; }
function render(freshClue) {
  for (const p of [0, 1]) {
    $('name' + p).textContent = names[p]; $('st' + p).textContent = stars[p];
    $('pl' + p).classList.toggle('active', playing && (race ? race.p === p : turn === p));
  }
  jars.forEach((J, j) => {
    const col = $('jar' + j);
    col.classList.toggle('sel', j === sel && playing);
    col.classList.toggle('locked', J.lockedFor !== null);
    $('clues' + j).innerHTML = J.clues.slice(0, 5).map((c, i) =>
      `<li class="${c.cls} ${freshClue && j === sel && i === 0 ? 'new' : ''}"><span>${c.html}</span><span class="dots">${c.r ? Array.from({length: c.r}, (_, k) => candy(k)).join('') : ''}<b>${c.tag}</b></span></li>`).join('');
  });
  const J = jars[sel];
  for (let g = 2; g <= 10; g++) {
    const b = $('bag' + g); b.classList.toggle('bit', J.used.has(g));
    b.disabled = !playing || busy || !!race || lockMode || J.used.has(g);
  }
  const off = !playing || busy;
  $('rulesBtn').disabled = $('restartBtn').disabled = $('menuBtn').disabled = !playing || busy || !!race;
  document.querySelectorAll('#keys button').forEach(b => b.disabled = off);
  $('guessBtn').disabled = off; $('guessBtn').textContent = race ? 'Count!' : 'Guess!';
  $('guessLbl').textContent = race ? 'How many candies?' : `Or guess the ${JARS[sel].name.toLowerCase()}`;
  // helper grid
  const hg = $('hgrid'), max = JARS[sel].max;
  if (hg.children.length !== max) hg.innerHTML = Array.from({length: max}, (_, i) => `<span>${i + 1}</span>`).join('');
  hg.className = 'hgrid ' + (max === 20 ? 'small' : max === 50 ? 'mid' : '');
  [...hg.children].forEach((s, i) => s.classList.toggle('out', !J.possible[i + 1]));
  $('helpLbl').textContent = 'Still possible';
  $('helper').classList.toggle('on', helperOn);
  $('helpBtn').textContent = helperOn ? 'Hide' : 'Show'; $('helpBtn').setAttribute('aria-pressed', helperOn);
  const pr = $('prompt'); pr.classList.toggle('race', !!race);
  if (!race) {
    pr.textContent = !playing ? '' : `${names[turn]}'s turn: pick a jar, then bag it or guess`;
    pr.style.color = turn ? 'var(--p1)' : 'var(--p0)';
  }
}
function confetti(p) {
  const box = $('confetti'); box.innerHTML = '';
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random()*100 + '%'; c.style.background = [...COLORS, p ? '#10b5a6' : '#ff6b35'][i % 8];
    c.style.animationDelay = Math.random()*.6 + 's'; c.style.animationDuration = (1.6 + Math.random()) + 's';
    box.appendChild(c);
  }
  setTimeout(() => box.innerHTML = '', 3200);
}
function showCard(html) { $('overlay').innerHTML = `<div class="card">${html}</div>`; $('overlay').classList.remove('hide'); }

/* ---------- start and finish ---------- */
const RULES = `<ol class="how">
      <li><b>Pick a jar.</b> Small is worth ★, medium ★★, big ★★★.</li>
      <li><b>Bag it:</b> choose how many candies go in each bag (2 to 10). The <b>leftover</b> candies roll out as your clue. No leftovers? <b>Go again!</b></li>
      <li>Bag too big? The MoDster can't fill even one bag, so it <b>dumps the whole jar out</b>, and only your friend gets to count it!</li>
      <li><b>Guess</b> a jar's exact number to crack it. First to <b>6 stars</b> wins.</li>
    </ol>`;
function newGame() {
  stars = [0, 0]; locks = [LOCKS, LOCKS]; jars = [0, 1, 2].map(freshJar);
  stats = [0, 1].map(() => ({perfect: 0, counter: false, boss: false, mind: false, sneaky: false}));
  turn = starter; starter = rival(starter); sel = 0; typed = ''; busy = false; lockMode = false; race = null; turnNo = 0;
  playing = true; note(0, ''); note(1, ''); err(''); $('display').textContent = '';
  mood(''); say(`I have three jars of candy! Pick a jar, then bag it or guess how many are inside.`);
  table(0, '', 'Leftover candies land here');
  $('overlay').classList.add('hide'); render();
}
function finish(p) {
  playing = false; busy = false; render();
  showCard(`<h2 style="color:var(--p${p})">${nm(p)} is the Candy Champion!</h2>
    <p>${nm(0)}: ${stars[0]} stars. ${nm(1)}: ${stars[1]} stars.</p>
    <button class="big" id="againBtn">Play again</button>`);
  $('againBtn').onclick = newGame; $('againBtn').focus();
}
/* ---------- worked example for the intro (shows the secret on purpose: it's a demo jar) ---------- */
function exBags(N, g) {
  const full = Math.floor(N/g), r = N % g; let k = 0;
  const dot = () => `<i class="candy" style="background:${COLORS[k++ % COLORS.length]}"></i>`;
  let bags = '';
  for (let b = 0; b < full; b++) bags += `<span class="exbag">${Array.from({length: g}, dot).join('')}</span>`;
  const left = r ? `<span class="exleft">${Array.from({length: r}, dot).join('')}</span>` : '';
  return `<div class="exrow"><div class="exlbl">${g} in<br>every bag</div><div class="exart">${bags}${left}</div>
    <div class="exres">${full} full bags,<br><b>${r} left over</b></div></div>`;
}
const EXAMPLE = `<p class="exintro">Say the small jar secretly has <b>17</b> candies. In the real game nobody knows the number, and you only get to see the <b>leftovers</b>!</p>
  ${exBags(17, 5)}
  ${exBags(17, 6)}
  <div class="exrow exfinal"><div class="exlbl">Think!</div>
    <div class="exthink">Which number from 1 to 20 leaves <b>2</b> over with 5 in every bag, and <b>5</b> over with 6 in every bag? Only <b>17</b>!</div>
    <div class="exres">Guess <b>17</b>:<br>jar cracked! ★</div></div>`;
const STORY = `<div class="story">
      <p>Deep in Candy Valley lives the <b>MoDster</b>, a hungry monster who loves candy and <b>hates sharing</b>.
      It has hidden its candies in <b>three jars</b>, and it won't tell anyone how many are inside.</p>
      <p>But the MoDster has one silly habit: it <b>can't resist packing candy into bags</b>.
      Tell it how many candies go in each bag, and it packs them up... but the <b>leftover</b> candies that can't fill a bag roll right out!</p>
      <p>Use the leftovers as clues. Figure out <b>exactly</b> how many candies are in a jar, and the jar is yours!</p>
    </div>`;
const jarPic = (lid, n) => `<svg viewBox="0 0 200 240" class="tjar" aria-hidden="true"><rect x="38" y="10" width="124" height="30" rx="10" fill="${lid}" stroke="#2a1b5a" stroke-width="9"/><path d="M48 44 h104 v18 q36 20 36 70 v70 q0 30 -30 30 h-116 q-30 0 -30 -30 v-70 q0 -50 36 -70 z" fill="#e8f7ff" stroke="#2a1b5a" stroke-width="9"/>${Array.from({length: n}, (_, i) => `<circle cx="${45 + (i*37) % 110}" cy="${215 - Math.floor(i/4)*22}" r="11" fill="${COLORS[i % COLORS.length]}" stroke="#2a1b5a" stroke-width="3"/>`).join('')}</svg>`;
const SLIDES = [
  {title: 'Candy MoDster', body: () => STORY},
  {title: 'Meet the three jars', body: () => `<div class="tjars">
      <div class="tcard"><div class="tbadge">Easy</div>${jarPic('#80ed99', 4)}<b>Small jar</b><span>1 to 20 candies</span><span class="tstars">★</span></div>
      <div class="tcard"><div class="tbadge">Medium</div>${jarPic('#ffd23f', 8)}<b>Medium jar</b><span>1 to 50 candies</span><span class="tstars">★★</span></div>
      <div class="tcard"><div class="tbadge">Hard</div>${jarPic('#ff4d6d', 12)}<b>Big jar</b><span>1 to 100 candies</span><span class="tstars">★★★</span></div>
    </div><p class="tsay">Bigger jars are harder, but they give you <b>more stars</b>!<br>First to <b>6 stars</b> wins.</p>`},
  {title: 'On your turn', body: () => `<p class="tsay"><b>1.</b> Tap a jar. <b>2.</b> Then do <b>one</b> thing:</p>
    <div class="tchoices">
      <div class="tchoice"><div class="tbag">7<span>${Array.from({length: 7}, (_, i) => `<i style="background:${COLORS[i % COLORS.length]}"></i>`).join('')}</span></div>
        <h3>Bag it</h3><p>Tap a number from 2 to 10. The MoDster puts that many candies in <b>every bag</b>.</p>
        <p>The candies that <b>don't fit</b> in a bag roll out. That's your <b>clue</b>!</p></div>
      <div class="tchoice"><div class="tguess">23?</div>
        <h3>Guess it</h3><p>Type how many candies you think are in the jar.</p>
        <p><b>Right?</b> The jar is yours! <b>Wrong?</b> Your turn is over.</p></div>
    </div>`},
  {title: "Here's an example", body: () => EXAMPLE},
  {title: 'Good to know', body: () => `<ul class="tlist">
      <li><b class="tg">No leftovers?</b> Perfect bags! You get <b>another turn</b>.</li>
      <li><b class="tr">Bag too big?</b> If your number is bigger than the candies in the jar, the MoDster can't fill even one bag. It dumps out <b>all</b> the candies, and <b>your friend</b> gets to count them!</li>
      <li><b>Each number works once per jar.</b> After that, the MoDster takes a bite out of the button!</li>
      <li><b>Stuck?</b> Tap <b>Show</b> to see which numbers could still be in the jar.</li>
      <li>Everyone sees every clue, so think: will my clue help my friend?</li>
    </ul>`},
];
function slide(i, inGame) {
  const last = SLIDES.length - 1, sl = SLIDES[i];
  const dots = SLIDES.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
  const nextLabel = i === last ? (inGame ? 'Back to the game' : 'Next: your names') : i === 0 ? 'How do we play?' : 'Next';
  showCard(`<div class="tdots">${dots}</div><h2>${sl.title}</h2>${sl.body()}
    <div class="tnav">${i > 0 ? '<button class="big" id="slBack" style="background:#fff">Back</button>' : ''}
      ${inGame ? '<button class="big" id="slClose" style="background:#fff">Close</button>' : (i < last ? '<button class="big" id="slSkip" style="background:#fff">Skip</button>' : '')}
      <button class="big" id="slNext">${nextLabel}</button></div>`);
  if ($('slBack')) $('slBack').onclick = () => slide(i - 1, inGame);
  if ($('slSkip')) $('slSkip').onclick = setup;
  const close = () => $('overlay').classList.add('hide');
  if ($('slClose')) $('slClose').onclick = close;
  $('slNext').onclick = () => i < last ? slide(i + 1, inGame) : inGame ? close() : setup();
  $('slNext').focus();
}
function title() {
  names = ['Player 1', 'Player 2']; stars = [0, 0]; locks = [LOCKS, LOCKS]; jars = [0, 1, 2].map(freshJar);
  stats = []; turn = 0; render();
  slide(0, false);
}
function setup() {
  showCard(`<h2>Who's playing?</h2>
    <p class="tsay">Type your names. Take turns on the same screen.<br>First to <b>6 stars</b> wins!</p>
    <div class="names">
      <label>Player 1<input id="n0" maxlength="12" placeholder="Mia"></label>
      <label>Player 2<input id="n1" maxlength="12" placeholder="Leo"></label>
    </div>
    <div class="tnav"><button class="big" id="backStory" style="background:#fff">Back</button>
      <button class="big" id="startBtn">Let's play!</button></div>`);
  $('backStory').onclick = () => slide(SLIDES.length - 1, false);
  $('startBtn').onclick = () => {
    names = [$('n0').value.trim() || 'Player 1', $('n1').value.trim() || 'Player 2'];
    helperOn = false; starter = 0; newGame();
  };
  $('n0').focus();
}
title();
})();
