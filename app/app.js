import { fetchIncidents, ack } from './api.js';

const REFRESH_MS = 2000;

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const errorBox = document.querySelector('.error');

const acked = new Set(); // incident ids acked in this tab
const pending = new Set(); // acks in flight
const rows = new Map(); // id -> <li>
let latest = []; // the last incidents answer

// R5: the viewer's own time zone and locale order (dd/mm in EU locales, mm/dd in en-US, ...).
const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
});

function formatTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : timeFormat.format(d);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildRow(i) {
  const li = el('li', `row ${i.severity}`);
  li.dataset.testid = 'incident-row';
  li.dataset.id = i.id;
  li.append(el('span', 'id', i.id), el('span', 'sev', i.severity), el('span', 'what'), el('time'), el('span', 'act'));
  return li;
}

function updateRow(li, i) {
  li.className = `row ${i.severity}`;
  li.querySelector('.what').textContent = `${i.service} · ${i.region} · ${i.summary}`;
  const t = li.querySelector('time');
  t.setAttribute('datetime', i.openedAt); // full UTC value stays in the attribute
  t.textContent = formatTime(i.openedAt);

  const act = li.querySelector('.act');
  const isAcked = acked.has(i.id);
  li.classList.toggle('is-acked', isAcked);
  let btn = act.querySelector('[data-testid="ack"]');
  let mark = act.querySelector('[data-testid="acked"]');
  if (isAcked) {
    btn?.remove();
    if (!mark) {
      mark = el('span', 'acked-mark', '✓ Acked');
      mark.dataset.testid = 'acked';
      act.append(mark);
    }
  } else {
    mark?.remove();
    if (!btn) {
      btn = el('button', 'ack-btn', 'Ack');
      btn.type = 'button';
      btn.dataset.testid = 'ack';
      btn.addEventListener('click', () => askConfirm(i.id));
      act.append(btn);
    }
    btn.disabled = pending.has(i.id);
  }
}

// R1: newest first. Rows are kept by id, so a refresh never replaces a row under the pointer.
function render(incidents) {
  const sorted = [...incidents].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  const seen = new Set();
  let prev = null;
  for (const i of sorted) {
    seen.add(i.id);
    let li = rows.get(i.id);
    if (!li) {
      li = buildRow(i);
      rows.set(i.id, li);
    }
    updateRow(li, i);
    const want = prev ? prev.nextSibling : list.firstChild;
    if (li !== want) list.insertBefore(li, want);
    prev = li;
  }
  for (const [id, li] of rows) {
    if (!seen.has(id)) {
      li.remove();
      rows.delete(id);
    }
  }
  loader.hidden = true; // R3: gone once incidents load
  list.hidden = sorted.length === 0;
  empty.hidden = sorted.length !== 0;
}

// R2 (product's decision after the ack race): Ack asks to confirm, and the confirm names the incident id.
// The id is taken when the button is clicked, so rows that shift afterwards cannot change what is confirmed.
let dialog = null;
function closeConfirm() {
  dialog?.remove();
  dialog = null;
}
function askConfirm(id) {
  if (acked.has(id) || pending.has(id)) return;
  closeConfirm();
  const i = latest.find((x) => x.id === id);
  dialog = el('div', 'confirm');
  dialog.dataset.testid = 'confirm';
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-label', `Confirm ack of ${id}`);
  dialog.dataset.id = id;
  const title = el('p', 'confirm-title');
  title.append('Ack ', el('strong', 'confirm-id', id), '?');
  const what = el('p', 'confirm-what', i ? `${i.service} · ${i.region} · ${i.summary}` : '');
  const yes = el('button', 'confirm-yes', `Ack ${id}`);
  yes.type = 'button';
  yes.dataset.testid = 'confirm-ack';
  const no = el('button', 'confirm-no', 'Cancel');
  no.type = 'button';
  no.dataset.testid = 'confirm-cancel';
  yes.addEventListener('click', () => {
    closeConfirm();
    onAck(id);
  });
  no.addEventListener('click', closeConfirm);
  dialog.append(title, what, el('div', 'confirm-buttons'));
  dialog.querySelector('.confirm-buttons').append(yes, no);
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeConfirm();
  });
  document.body.append(dialog);
  no.focus(); // Enter on a stray keypress cancels; confirming takes a deliberate click
}

async function onAck(id) {
  if (pending.has(id) || acked.has(id)) return;
  pending.add(id);
  const btn = rows.get(id)?.querySelector('[data-testid="ack"]');
  if (btn) btn.disabled = true;
  try {
    await ack(id);
    acked.add(id);
    errorBox.hidden = true;
  } catch (err) {
    errorBox.textContent = `Ack failed for ${id}: ${err.message}`;
    errorBox.hidden = false;
  } finally {
    pending.delete(id);
    render(latest); // shows the acked mark, or re-enables the button after a failure
  }
}

// R4: refresh every 2 seconds, one request at a time.
async function tick() {
  try {
    const page = await fetchIncidents();
    latest = page.incidents;
    render(latest);
    errorBox.hidden = true;
  } catch (err) {
    errorBox.textContent = `Could not refresh: ${err.message}`;
    errorBox.hidden = false;
  } finally {
    setTimeout(tick, REFRESH_MS);
  }
}
tick();
