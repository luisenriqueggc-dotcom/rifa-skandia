import { $, api } from './common.js';

const form = $('register');
const button = form.querySelector('button');
const notice = $('notice');
form.onsubmit = async event => {
  event.preventDefault();
  button.disabled = true;
  notice.hidden = true;
  const input = Object.fromEntries(new FormData(form));
  try {
    await api('register', input);
    notice.textContent = `¡Ya estás en la rifa, ${input.name.trim().split(/\s+/)[0]}! Guarda tu pulsera y quédate cerca para reclamar tu premio.`;
    notice.className = 'success notice';
    form.hidden = true;
  } catch (error) {
    notice.textContent = error.status ? error.message : 'Revisa tu conexión e intenta de nuevo.';
    notice.className = 'error notice';
  } finally {
    notice.hidden = false;
    button.disabled = false;
  }
};
