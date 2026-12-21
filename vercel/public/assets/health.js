// Refresh the server-rendered snapshot, not the whole page. Keep filters, focus
// and the last successful result when a probe request fails.
const auto = document.querySelector('#auto');
const refresh = document.querySelector('#refresh');
const message = document.querySelector('#message');
let busy = false;
let timer;

function bindSnapshot(selected = '', type = '') {
  for (const time of document.querySelectorAll('#snapshot time')) {
    const date = new Date(time.dateTime);
    time.textContent = date.toLocaleString('zh-CN', { hour12: false, timeZoneName: 'short' });
  }
  const filter = document.querySelector('#filter');
  const rows = [...document.querySelectorAll('#nodes tbody tr')];
  const kind = document.querySelector('#kind');
  filter.hidden = kind.hidden = false;
  filter.value = selected;
  kind.value = type;
  function apply() {
    for (const row of rows) {
      row.hidden = (!!filter.value && row.dataset.state !== filter.value) || (!!kind.value && row.dataset.type !== kind.value);
    }
    document.querySelector('#no-match').hidden = rows.some(row => !row.hidden);
  }
  kind.addEventListener('change', apply);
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
  message.textContent = '正在更新节点状态…';
  try {
    const response = await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error('Refresh failed');
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const next = page.querySelector('#snapshot');
    if (!next?.querySelector('#filter') || !next.querySelector('#kind') || !next.querySelector('time')) throw new Error('Invalid snapshot');
    const selected = document.querySelector('#filter').value;
    const type = document.querySelector('#kind').value;
    const focused = document.activeElement.id;
    for (const selector of ['#history details', '#all-latencies']) {
      const details = next.querySelector(selector);
      if (details) details.open = !!document.querySelector(selector)?.open;
    }
    document.querySelector('#snapshot').replaceWith(next);
    bindSnapshot(selected, type);
    if (focused === 'filter' || focused === 'kind') document.getElementById(focused).focus({ preventScroll: true });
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
