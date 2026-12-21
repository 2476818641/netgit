// Refresh the server-rendered snapshot, not the whole page. Keep filters, focus
// and the last successful result when a probe request fails.
const auto = document.querySelector('#auto');
const refresh = document.querySelector('#refresh');
const message = document.querySelector('#message');
let busy = false;
let timer;

function bindSnapshot(selected = '') {
  const time = document.querySelector('time');
  time.textContent = new Date(time.dateTime).toLocaleString('zh-CN', { hour12: false, timeZoneName: 'short' });
  const filter = document.querySelector('#filter');
  const rows = [...document.querySelectorAll('#nodes tbody tr')];
  filter.hidden = false;
  filter.value = selected;
  function apply() {
    for (const row of rows) row.hidden = !!filter.value && row.dataset.state !== filter.value;
    document.querySelector('#no-match').hidden = rows.some(row => !row.hidden);
  }
  filter.addEventListener('change', apply);
  apply();
}

function schedule() {
  clearTimeout(timer);
  if (!busy && auto.checked && !document.hidden) timer = setTimeout(update, 60_000);
}

async function update() {
  if (busy) return;
  busy = true;
  schedule();
  refresh.setAttribute('aria-busy', 'true');
  message.textContent = '正在探测各节点…';
  try {
    const response = await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error('Refresh failed');
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const next = page.querySelector('#snapshot');
    if (!next?.querySelector('#filter') || !next.querySelector('time')) throw new Error('Invalid snapshot');
    const selected = document.querySelector('#filter').value;
    const focused = document.activeElement.id;
    const details = next.querySelector('details');
    if (details) details.open = !!document.querySelector('#history details[open]');
    document.querySelector('#snapshot').replaceWith(next);
    bindSnapshot(selected);
    if (focused === 'filter') document.getElementById(focused).focus({ preventScroll: true });
    message.textContent = '';
  } catch {
    message.textContent = '本次刷新失败，已保留上次的探测结果。';
  } finally {
    busy = false;
    refresh.removeAttribute('aria-busy');
    schedule();
  }
}

bindSnapshot();
auto.parentElement.hidden = false;
auto.addEventListener('change', schedule);
document.addEventListener('visibilitychange', schedule);
refresh.addEventListener('click', event => {
  event.preventDefault();
  update();
});
function highlight() {
  for (const a of document.querySelectorAll('aside a[href^="#"]')) {
    if (a.hash === (location.hash || '#top')) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', highlight);
highlight();
schedule();
