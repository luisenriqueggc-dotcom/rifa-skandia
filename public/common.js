export const $ = id => document.getElementById(id);

export async function api(op, payload) {
  const options = payload === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  };
  const response = await fetch(`/api/raffle?op=${op}`, {
    ...options, cache: 'no-store', signal: AbortSignal.timeout(12000)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}

export function watch({ role, endpoint, interval, render, unavailable }) {
  const form = $('login');
  let active = false;
  let timer;
  async function poll() {
    clearTimeout(timer);
    try {
      const start = Date.now();
      const data = await api(endpoint);
      active = true;
      $('gate').hidden = true;
      render(data, (Date.now() + start) / 2);
    } catch (error) {
      if (error.status === 401) {
        active = false;
        $('gate').hidden = false;
      }
      unavailable(error, active);
    } finally {
      if (active) timer = setTimeout(poll, interval);
    }
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await api('login', { role, key: new FormData(form).get('key') });
      form.reset();
      await poll();
    } catch (error) {
      $('login-status').textContent = error.message || 'Revisa tu conexión.';
    } finally {
      button.disabled = false;
    }
  };
  poll();
}

export function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}
