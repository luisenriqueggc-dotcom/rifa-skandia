import { $, node, watch } from './common.js';

const canvas = $('names');
const ctx = canvas.getContext('2d');
const disk = $('disk');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let state;
let clockOffset = 0;
let lastStateKey = '';
let lastNames = '';
let lastTicker = '';
let lastCelebration = '';
let stale = false;
let alignment;
const positions = new Map();
const origin = Date.now();

function drawNames(names) {
  const fingerprint = JSON.stringify(names);
  if (lastNames === fingerprint) return;
  lastNames = fingerprint;
  positions.clear();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const radii = [470, 419, 368, 318];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sliceSize = Math.ceil(names.length / radii.length);
  radii.forEach((radius, ring) => {
    if (!sliceSize) return;
    const group = names.slice(ring * sliceSize, (ring + 1) * sliceSize);
    const spacing = 2 * Math.PI * radius / group.length;
    ctx.font = `700 ${Math.min(28, Math.max(13, spacing / 3))}px system-ui`;
    ctx.fillStyle = ['#f8f7ff', '#b5ffd1', '#f3d1ff', '#f4f4f6'][ring];
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 8;
    group.forEach(({ id, name }, index) => {
      const angle = (index / group.length + ring / 19) * 2 * Math.PI;
      positions.set(id, angle * 180 / Math.PI);
      const [first, ...rest] = name.split(' ');
      const label = spacing < 95 && rest.length ? `${first} ${rest.at(-1)[0]}.` : name;
      ctx.save();
      ctx.translate(550 + Math.sin(angle) * radius, 550 - Math.cos(angle) * radius);
      ctx.rotate(angle);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeText(label, 0, 0, spacing * 0.82);
      ctx.fillText(label, 0, 0, spacing * 0.82);
      ctx.restore();
    });
  });
}

function celebrate(id) {
  if (lastCelebration === id) return;
  lastCelebration = id;
  if (motion.matches) return;
  const pieces = Array.from({ length: 62 }, (_, index) => {
    const piece = node('i');
    piece.style.setProperty('--x', `${(Math.random() - 0.5) * 125}vw`);
    piece.style.setProperty('--y', `${Math.random() * 75 + 25}vh`);
    piece.style.setProperty('--turn', `${240 + Math.random() * 800}deg`);
    piece.style.setProperty('--delay', `${Math.random() * 360}ms`);
    piece.style.background = ['#a6ff45', '#e29cff', '#fff'][index % 3];
    return piece;
  });
  $('confetti').replaceChildren(...pieces);
}

function copy(phase, round) {
  const key = `${phase}:${round?.id ?? ''}:${round?.winner?.id ?? ''}`;
  if (key === lastStateKey) return;
  lastStateKey = key;
  const special = round?.special ? 'Sorteo entre el grupo invitado' : '';
  const entries = {
    idle: ['La rifa de la noche', 'Que gire|la suerte', '', 'Conserva tu pulsera para reclamar tu premio.'],
    ready: [round?.attempt > 1 ? 'Nueva vuelta · mismo premio' : 'El siguiente premio', round?.title, '', special],
    spin: ['Girando el vinilo', round?.title, '', special],
    winner: ['¡Felicidades!', round?.winner?.name || '', round?.title, special],
    done: ['Electric Night', 'Gracias por|participar', '', 'Skandia']
  };
  const [tag, title, prize, note] = entries[phase];
  $('stage-tag').textContent = tag;
  const [headline, accent] = phase === 'idle' || phase === 'done' ? title.split('|') : [title];
  $('stage-title').replaceChildren(document.createTextNode(headline), ...(accent ? [node('em', accent)] : []));
  $('stage-prize').textContent = prize;
  $('stage-note').textContent = note;
  $('stage').dataset.phase = phase;
  if (phase === 'winner') celebrate(round.id);
}

const slow = time => (time - origin) * 0.009;
function frame() {
  if (state && !$('stage').hidden) {
    const now = Date.now() + clockOffset;
    const round = state.round;
    let degrees = slow(now);
    let settling = false;
    if (round?.startAt) {
      const progress = Math.max(0, Math.min(1, (now - round.startAt) / (round.revealAt - round.startAt)));
      const eased = 1 - (1 - progress) ** 3.4 * (1 + 2.7 * progress);
      degrees = slow(round.startAt) + eased * 2520;
      if (now < round.startAt) degrees = slow(now);
      if (round.winner && !motion.matches) {
        const target = positions.get(round.winner.id);
        if (alignment?.id !== round.id && target !== undefined) {
          const shift = ((-target - degrees) % 360 + 360) % 360;
          alignment = { id: round.id, shift: shift > 180 ? shift - 360 : shift, time: performance.now() };
        }
        if (alignment?.id === round.id) {
          const remaining = Math.max(0, 1 - (performance.now() - alignment.time) / 580);
          degrees += alignment.shift * (1 - remaining ** 3);
          settling = remaining > 0;
        }
      }
    }
    const phase = round?.winner && !settling ? 'winner' : round?.startAt ? 'spin' : round ? 'ready' : state.complete ? 'done' : 'idle';
    copy(phase, round);
    $('winner-marker').hidden = phase !== 'winner' || round.winner.delivered || motion.matches;
    if (state.complete && round?.winner?.delivered) {
      $('stage-note').textContent = round.special ? 'Sorteo entre el grupo invitado · Gracias por participar' : 'Gracias por participar en Electric Night';
    }
    disk.style.transform = `rotate(${motion.matches ? 0 : degrees % 360}deg)`;
    const names = state.names;
    const batchSize = 3;
    const page = Math.floor(now / 2600) % Math.max(1, Math.ceil(names.length / batchSize));
    const preview = names.slice(page * batchSize, (page + 1) * batchSize).map(person => person.name).join('  /  ');
    if (preview !== lastTicker) {
      $('ticker').textContent = preview;
      lastTicker = preview;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

watch({
  role: 'screen',
  endpoint: 'screen',
  interval: 1000,
  render(next, mid) {
    state = next;
    clockOffset = next.serverNow - mid;
    $('stage').hidden = false;
    $('count').textContent = `${next.registered} registros`;
    if (stale) $('signal').textContent = '';
    stale = false;
    drawNames(next.names);
  },
  unavailable(error, active) {
    if (!active) {
      $('stage').hidden = true;
      if (error.status !== 401) $('login-status').textContent = error.message;
    } else {
      stale = true;
      $('signal').textContent = 'Reconectando…';
    }
  }
});

$('fullscreen').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen?.();
};
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa';
});
