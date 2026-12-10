import { $, api, node, watch } from './common.js';

let state;
let busy = false;
let canOperate = true;
let previousRender = '';
let optionsKey = '';
let setupKey;
let rosterKey;
const select = $('next-prize');

for (let index = 1; index <= 16; index++) {
  const label = node('label', `Premio ${index}`);
  const input = node('input');
  input.setAttribute('placeholder', 'Nombre del premio');
  input.required = true;
  input.maxLength = 90;
  label.append(input);
  $('prizes').append(label);
  $('special-prize').add(new Option(`Premio ${index}`, index));
}
$('special-prize').value = '16';

async function action(payload) {
  if (busy || !canOperate) return;
  busy = true;
  $('feedback').textContent = 'Guardando…';
  $('feedback').className = '';
  renderLive();
  try {
    const next = await api('action', payload);
    render(next);
    $('feedback').textContent = 'Listo.';
  } catch (error) {
    $('feedback').textContent = error.status ? error.message : 'Revisa tu conexión. El panel se actualizará al reconectar.';
    $('feedback').className = 'error';
  } finally {
    busy = false;
    renderLive();
  }
}

function command(label, run, primary = true, disabled = false) {
  const button = node('button', label, primary ? 'primary' : 'outline');
  button.type = 'button';
  button.disabled = busy || !canOperate || disabled;
  button.onclick = run;
  $('commands').append(button);
}

function renderLive() {
  if (!state) return;
  const round = state.round;
  const waiting = !round || round.winner?.delivered;
  const current = round && state.prizes.find(prize => prize.id === round.prizeId);
  const options = state.prizes.filter(prize => !prize.done);
  const key = JSON.stringify(options.map(prize => [prize.id, prize.title, prize.special, prize.eligible]));
  if (key !== optionsKey) {
    optionsKey = key;
    const selected = select.value;
    select.replaceChildren(...options.map(prize => new Option(
      `${prize.title}${prize.special ? ' · grupo invitado' : ''} (${prize.eligible} elegibles)`, prize.id
    )));
    if (options.some(prize => String(prize.id) === selected)) select.value = selected;
  }
  $('prize-select').hidden = !waiting || !options.length;
  $('none-label').hidden = !waiting || !options.length || state.special.length > 0;
  $('commands').replaceChildren();
  $('live-title').textContent = round?.title || (state.complete ? 'Rifa terminada' : 'La rifa de la noche');
  if (waiting) {
    $('live-detail').textContent = round?.winner
      ? `Entregado a ${round.winner.name} · pulsera ${state.pickedWrist}`
      : state.complete ? 'Los 16 premios se entregaron.' : 'Selecciona el siguiente premio cuando estés listo.';
    if (options.length) {
      const prize = options.find(item => item.id === Number(select.value));
      command('Anunciar premio', () => action({
        action: 'announce', prize: Number(select.value), previous: round?.id ?? null,
        noSpecialAttendees: $('none-special').checked
      }), true, !prize?.eligible);
    }
  } else if (round.winner) {
    $('live-detail').textContent = `${round.winner.name} · pulsera ${state.pickedWrist}`;
    command('Confirmar entrega', () => action({ action: 'award', round: round.id }));
    command('Está ausente · nueva vuelta', () => {
      if (confirm(`¿Marcar a ${round.winner.name} como ausente y preparar otra vuelta por este premio?`)) {
        action({ action: 'absent', round: round.id });
      }
    }, false);
  } else if (round.startAt) {
    $('live-detail').textContent = 'El vinilo está girando…';
  } else {
    $('live-detail').textContent = `Vuelta ${round.attempt} · ${current?.eligible ?? 0} elegibles`;
    command('Girar vinilo', () => action({ action: 'spin', round: round.id }), true, !current?.eligible);
    command('Pausar premio', () => action({ action: 'postpone', round: round.id }), false);
  }
  $('toggle').disabled = busy || !canOperate;
}

function render(next) {
  if (state && next.serverNow < state.serverNow) return;
  state = next;
  canOperate = true;
  $('control').hidden = false;
  $('network').textContent = '';
  const renderKey = JSON.stringify({ ...next, serverNow: 0 });
  if (previousRender !== renderKey) {
    previousRender = renderKey;
    const titles = JSON.stringify(next.prizes.map(prize => [prize.title, prize.special]));
    if (setupKey !== titles) {
      setupKey = titles;
      next.prizes.forEach((prize, index) => {
        $('prizes').querySelectorAll('input')[index].value = prize.title;
        if (prize.special) $('special-prize').value = index + 1;
      });
    }
    const bands = next.special.join('\n');
    if (rosterKey !== bands) {
      rosterKey = bands;
      $('roster-bands').value = bands;
    }
    const started = Boolean(next.round || next.history.length);
    $('setup').hidden = started;
    $('roster').hidden = started;
    $('toggle').textContent = next.closed ? 'Reabrir registro' : 'Cerrar registro';
    $('people-count').textContent = `${next.registered} ${next.registered === 1 ? 'persona' : 'personas'}`;
    $('reg-state').textContent = `Registro ${next.closed ? 'cerrado' : 'abierto'} · ${next.special.length} pulseras del grupo invitado`;
    $('people').replaceChildren(...next.people.map(person =>
      node('li', `#${person.wrist} · ${person.name}${person.status === 'won' ? ' · ganó' : person.status === 'absent' ? ' · ausente' : ''}`)
    ));
    $('award-count').textContent = `${next.prizes.filter(prize => prize.done).length} de 16 entregados`;
    $('history').replaceChildren(...next.history.slice().reverse().map(result =>
      node('li', `${result.prize} · ${result.name} (#${result.wrist}) · ${result.outcome}`)
    ));
  }
  if (!busy && (previousUiState !== renderKey || offline)) {
    renderLive();
    previousUiState = renderKey;
    offline = false;
  }
}
let previousUiState = '';
let offline = false;

select.onchange = renderLive;
$('toggle').onclick = () => action({ action: 'registration', open: state.closed });
$('prize-form').onsubmit = event => {
  event.preventDefault();
  action({
    action: 'prizes', prizes: [...$('prizes').querySelectorAll('input')].map(input => input.value),
    special: Number($('special-prize').value)
  });
};
$('roster-form').onsubmit = event => {
  event.preventDefault();
  action({ action: 'roster', bands: $('roster-bands').value.split(/[\s,;]+/).filter(Boolean) });
};

watch({
  role: 'admin',
  endpoint: 'admin',
  interval: 1500,
  render,
  unavailable(error, active) {
    canOperate = false;
    offline = true;
    if (active) {
      $('network').textContent = 'Reconectando al sorteo…';
      renderLive();
    } else {
      $('control').hidden = true;
      if (error.status !== 401) $('login-status').textContent = error.message;
    }
  }
});
