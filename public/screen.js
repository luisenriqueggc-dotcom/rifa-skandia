import { $, node, watch } from './common.js';

const canvas = $('names');
const ctx = canvas.getContext('2d');
const disk = $('disk');
const marker = $('winner-marker');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let state;
let clockOffset = 0;
let lastStateKey = '';
let lastNames = '';
let lastTicker = '';
let lastCelebration = '';
let stale = false;
let alignment;
let winningWheel;
let highlightedWinner;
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

function drawNames(names, winnerId) {
  const fingerprint = JSON.stringify([names, winnerId]);
  if (lastNames === fingerprint) return;
  lastNames = fingerprint;
  positions.clear();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!names.length) return;

  const center = canvas.width / 2;
  const innerRadius = 421;
  const outerRadius = 524;
  const radius = (innerRadius + outerRadius) / 2;
  const labelWidth = outerRadius - innerRadius - 12;
  const step = 2 * Math.PI / names.length;
  const spacing = 2 * innerRadius * Math.sin(step / 2);
  const fontSize = names.length === 1 ? 26 : Math.max(1, Math.min(26, Math.floor(spacing * 0.76)));
  const highlightHeight = Math.min(fontSize + 6, names.length === 1 ? 32 : spacing * 0.9);
  marker.style.setProperty('--marker-width', `${Math.min(1.5, 2 * Math.PI * 48 / names.length * 0.66)}%`);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `750 ${fontSize}px system-ui`;
  ctx.strokeStyle = '#08060c';
  ctx.lineWidth = Math.min(2.4, fontSize * 0.18);
  ctx.lineJoin = 'round';

  names.forEach(({ id, name }, index) => {
    const angle = index * step;
    const selected = id === winnerId;
    const label = fitName(name, labelWidth);
    positions.set(id, angle * 180 / Math.PI);
    ctx.save();
    ctx.translate(center + Math.sin(angle) * radius, center - Math.cos(angle) * radius);
    ctx.rotate(angle - Math.PI / 2 + (angle > Math.PI ? Math.PI : 0));
    ctx.globalAlpha = winnerId && !selected ? 0.45 : 1;
    if (selected) {
      ctx.fillStyle = '#a7ff52';
      ctx.fillRect(-labelWidth / 2 - 4, -highlightHeight / 2, labelWidth + 8, highlightHeight);
    } else {
      ctx.strokeText(label, 0, 0, labelWidth);
    }
    ctx.fillStyle = selected ? '#132009' : '#f8f7ff';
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
    const target = positions.get(round?.winner?.id);
    if (round?.startAt) {
      const progress = Math.max(0, Math.min(1, (now - round.startAt) / (round.revealAt - round.startAt)));
      const eased = 1 - (1 - progress) ** 3.4 * (1 + 2.7 * progress);
      degrees = slow(round.startAt) + eased * 2520;
      if (now < round.startAt) degrees = slow(now);
      if (round.winner && !motion.matches) {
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
    const winnerId = phase === 'winner' && target !== undefined ? round.winner.id : undefined;
    if (winnerId !== highlightedWinner) {
      highlightedWinner = winnerId;
      drawNames(winningWheel?.names ?? state.names, highlightedWinner);
    }
    marker.hidden = !winnerId;
    if (state.complete && round?.winner?.delivered) {
      $('stage-note').textContent = 'Gracias por participar en Electric Night';
    }
    disk.style.transform = `rotate(${motion.matches ? -(target ?? 0) : degrees % 360}deg)`;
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
    if (winningWheel?.roundId !== next.round?.id) winningWheel = undefined;
    const winnerId = next.round?.winner?.id;
    if (!winningWheel && winnerId && next.names.some(person => person.id === winnerId)) {
      winningWheel = { roundId: next.round.id, names: next.names };
    }
    drawNames(winningWheel?.names ?? next.names, winningWheel ? highlightedWinner : undefined);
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
