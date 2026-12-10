import { randomInt, randomUUID } from 'node:crypto';

const SPIN_MS = 6600;
export function init(state) {
  state.people ??= {};
  state.prizes ??= [];
  state.round ??= null;
  state.history ??= [];
  state.special ??= [];
  state.open ??= true;
  return state;
}

export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function band(value) {
  const text = String(value ?? '').trim();
  check(/^\d{1,5}$/.test(text) && Number(text) > 0, 'Escribe un número de pulsera entre 1 y 99999.');
  return String(Number(text));
}

function clean(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ');
}

export function register(state, data) {
  check(state.open, 'El registro está cerrado.', 409);
  const wrist = band(data.wrist);
  const name = clean(data.name);
  check(name.length <= 90 && /^(?=.*\p{L})[\p{L}\p{M} .’'\-]+$/u.test(name) && name.length >= 3,
    'Escribe tu nombre con letras, espacios o guiones.');
  const existing = state.people[wrist];
  if (existing) {
    check(existing.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'),
      'Esta pulsera ya está registrada. Acércate al equipo de acceso.', 409);
    return false;
  }
  state.people[wrist] = { wrist, name, id: randomUUID(), status: 'available', created: new Date().toISOString() };
  return true;
}

function available(state) {
  return Object.values(state.people).filter(person => person.status === 'available');
}

function eligible(state, prize) {
  const special = new Set(state.special);
  return available(state).filter(person => special.has(person.wrist) === prize.special);
}

export function project(state, now = Date.now()) {
  const round = state.round;
  const result = round?.pick && now >= round.revealAt ? state.people[round.pick] : null;
  const registered = Object.keys(state.people).length;
  return {
    serverNow: now,
    registered,
    closed: !state.open,
    complete: state.prizes.length === 16 && state.prizes.every(prize => prize.done),
    names: available(state).map(({ id, name }) => ({ id, name })),
    round: round && {
      id: round.id,
      prizeId: round.prize,
      title: round.title,
      attempt: round.attempt,
      startAt: round.startAt ?? null,
      revealAt: round.revealAt ?? null,
      winner: result && { id: result.id, name: result.name, delivered: round.delivered === true }
    }
  };
}

export function adminView(state, now = Date.now()) {
  const view = project(state, now);
  return {
    ...view,
    round: view.round && { ...view.round, special: state.round.special },
    people: Object.values(state.people),
    prizes: state.prizes.map(prize => ({ ...prize, eligible: eligible(state, prize).length })),
    special: state.special,
    history: state.history,
    pickedWrist: state.round?.revealAt <= now ? state.round.pick : null
  };
}

export function act(state, data, now = Date.now()) {
  const round = state.round;
  switch (data.action) {
    case 'prizes': {
      check(!round && !state.history.length, 'Los premios se configuran antes de empezar.', 409);
      check(Array.isArray(data.prizes) && data.prizes.length === 16, 'Captura los 16 premios.');
      const special = Number(data.special);
      check(Number.isInteger(special) && special >= 1 && special <= 16, 'Selecciona el premio de grupo invitado.');
      state.prizes = data.prizes.map((value, index) => {
        const title = clean(value);
        check(title.length > 0 && title.length <= 90, 'Cada premio necesita un nombre de hasta 90 caracteres.');
        return { id: index + 1, title, special: special === index + 1, done: false };
      });
      break;
    }
    case 'roster': {
      check(!round && !state.history.length, 'Captura las pulseras del grupo invitado antes de iniciar la rifa.', 409);
      check(Array.isArray(data.bands) && data.bands.length <= 9, 'Captura hasta nueve pulseras.');
      const bands = data.bands.map(band);
      check(new Set(bands).size === bands.length, 'Hay pulseras repetidas en el grupo invitado.');
      check(bands.every(wrist => state.people[wrist]), 'Primero registra a cada persona del grupo invitado.');
      state.special = bands;
      break;
    }
    case 'registration':
      check(typeof data.open === 'boolean', 'Selecciona el estado del registro.');
      state.open = data.open;
      break;
    case 'announce': {
      check(!round || round.delivered, 'Resuelve el premio que está en pantalla.', 409);
      check((round?.id ?? null) === data.previous, 'La pantalla cambió. Revisa el premio actual.', 409);
      const prize = state.prizes.find(prize => prize.id === data.prize);
      check(prize && !prize.done, 'Selecciona un premio pendiente.');
      check(state.special.length > 0 || data.noSpecialAttendees === true,
        'Captura las pulseras del grupo invitado o confirma que no hay asistentes de ese grupo.');
      check(eligible(state, prize).length > 0, 'No hay participantes elegibles para este premio.', 409);
      state.round = { id: randomUUID(), prize: prize.id, title: prize.title, special: prize.special, attempt: 1 };
      break;
    }
    case 'spin': {
      check(round && round.id === data.round && !round.pick, 'Este giro ya inició o la pantalla cambió.', 409);
      const prize = state.prizes.find(prize => prize.id === round.prize);
      const pool = eligible(state, prize);
      check(pool.length > 0, 'No quedan participantes elegibles para este premio.', 409);
      round.pick = pool[randomInt(pool.length)].wrist;
      round.startAt = now + 800;
      round.revealAt = round.startAt + SPIN_MS;
      round.poolSize = pool.length;
      break;
    }
    case 'award':
    case 'absent': {
      check(round && round.id === data.round && round.pick && now >= round.revealAt && !round.delivered,
        'Espera al resultado o revisa si ya se confirmó.', 409);
      const person = state.people[round.pick];
      const delivered = data.action === 'award';
      person.status = delivered ? 'won' : 'absent';
      state.history.push({
        prize: round.title, prizeId: round.prize, special: round.special, attempt: round.attempt,
        name: person.name, wrist: person.wrist, outcome: delivered ? 'Entregado' : 'Ausente',
        poolSize: round.poolSize, date: new Date(now).toISOString()
      });
      if (delivered) {
        state.prizes.find(prize => prize.id === round.prize).done = true;
        round.delivered = true;
      } else {
        state.round = {
          id: randomUUID(), prize: round.prize, title: round.title, special: round.special,
          attempt: round.attempt + 1
        };
      }
      break;
    }
    case 'postpone':
      check(round && round.id === data.round && !round.pick, 'Solo se puede pausar un premio antes de girar.', 409);
      state.round = null;
      break;
    default:
      check(false, 'Acción inválida.');
  }
}
