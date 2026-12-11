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

function fitName(name, width) {
  if (ctx.measureText(name).width <= width) return name;
  const parts = name.split(' ');
  const first = parts[0];
  const abbreviated = parts.length > 1 ? `${first} ${Array.from(parts.at(-1))[0]}.` : first;
  if (ctx.measureText(abbreviated).width <= width) return abbreviated;
  const letters = Array.from(first);
  while (letters.length > 1 && ctx.measureText(`${letters.join('')}…`).width > width) {
    letters.pop();
  }
  return `${letters.join('')}…`;
}

function drawNames(names) {
  const fingerprint = JSON.stringify(names);
  if (lastNames === fingerprint) return;
  lastNames = fingerprint;
  positions.clear();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!names.length) return;

  const center = canvas.width / 2;
  const innerRadius = 320;
  const outerRadius = 509;
  const tracks = names.length <= 36 ? 1 : names.length <= 112 ? 2 : 3;
  const spokes = Math.ceil(names.length / tracks);
  const trackWidth = (outerRadius - innerRadius) / tracks;
  const gap = 8;
  const labelWidth = trackWidth - gap;
  const fontSize = Math.min(26, Math.floor(2 * Math.PI * innerRadius / spokes * 0.68));
  const trackColors = ['#f8f7ff', '#b5ffd1', '#f3d1ff'];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `750 ${Math.max(1, fontSize)}px system-ui`;
  ctx.strokeStyle = '#08060c';
  ctx.lineWidth = Math.min(3, fontSize * 0.18);
  ctx.lineJoin = 'round';

  names.forEach(({ id, name }, index) => {
    const track = Math.floor(index / spokes);
    const count = Math.min(spokes, names.length - track * spokes);
    const spoke = Math.floor((index % spokes) * spokes / count);
    const angle = (spoke / spokes) * 2 * Math.PI;
    const radius = outerRadius - (track + 0.5) * trackWidth;
    const label = fitName(name, labelWidth);
    const flip = angle > Math.PI;
    positions.set(id, angle * 180 / Math.PI);
    ctx.save();
    ctx.translate(center + Math.sin(angle) * radius, center - Math.cos(angle) * radius);
    ctx.rotate(angle - Math.PI / 2 + (flip ? Math.PI : 0));
    ctx.fillStyle = trackColors[track];
    ctx.strokeText(label, 0, 0, labelWidth);
    ctx.fillText(label, 0, 0, labelWidth);
    ctx.restore();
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
  const entries = {
    idle: ['La rifa de la noche', 'Que gire|la suerte', '', 'Conserva tu pulsera para reclamar tu premio.'],
    ready: [round?.attempt > 1 ? 'Nueva vuelta · mismo premio' : 'El siguiente premio', round?.title, '', ''],
    spin: ['Girando el vinilo', round?.title, '', ''],
    winner: ['¡Felicidades!', round?.winner?.name || '', round?.title, ''],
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
      $('stage-note').textContent = 'Gracias por participar en Electric Night';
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
