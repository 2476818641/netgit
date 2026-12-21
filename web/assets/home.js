import { buildProxyUrl } from './link.js';

const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const cards = [...document.querySelectorAll('.rule-card')];
const categories = [...document.querySelectorAll('.filters button')];
const search = $('#search');
const select = $('#svc');
const target = $('#target');
let current, rule, category = categories[0];
let copyTimer;

try { root.dataset.theme = localStorage.getItem('theme') || 'light'; } catch { /* use default */ }
$('#theme-toggle').addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch { /* session only */ }
});
$('#guide').onclick = () => $('dialog').showModal();
$('#close').onclick = () => $('dialog').close();

function filter() {
  const query = search.value.trim().toLowerCase();
  for (const card of cards) {
    const matches = category === categories[0] || category.dataset.cat === card.dataset.cat;
    const { target, allowedDomains } = JSON.parse(card.dataset.rule);
    const labels = [card.textContent, card.title, target, ...(allowedDomains ?? [])];
    card.hidden = !matches || !labels.join(' ').toLowerCase().includes(query);
  }
  $('#empty').hidden = cards.some(card => !card.hidden);
}
for (const button of categories) {
  button.onclick = () => {
    category.setAttribute('aria-pressed', 'false');
    category = button;
    category.setAttribute('aria-pressed', 'true');
    filter();
  };
}
search.oninput = filter;
$('#reset').onclick = () => { search.value = ''; categories[0].click(); search.focus(); };
search.onkeydown = event => {
  if (event.key === 'Enter') cards.find(card => !card.hidden)?.click();
};
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || $('dialog').open || event.target.matches('input,select')) return;
  event.preventDefault();
  search.focus();
  search.select();
});

function clearResult() {
  $('#result').hidden = true;
  $('#err').textContent = '';
  $('#url').textContent = '';
  $('#copy').textContent = '复制';
}
function generate() {
  clearResult();
  try {
    $('#url').textContent = buildProxyUrl(location.origin, current.dataset.prefix, rule, target.value);
    $('#result').hidden = false;
  } catch (error) {
    $('#err').textContent = error.message;
  }
}
function choose(card) {
  current?.setAttribute('aria-pressed', 'false');
  current = card;
  card.setAttribute('aria-pressed', 'true');
  rule = JSON.parse(card.dataset.rule);
  select.value = card.dataset.prefix;
  $('#selected').dataset.prefix = card.dataset.prefix;
  $('#selected').replaceChildren(card.querySelector('.mark').cloneNode(true), card.querySelector('strong').textContent);
  const ai = card.dataset.cat === 'AI API';
  $('#desc').textContent = ai ? `客户端 Base URL：${location.origin}${card.dataset.prefix}v1` : `${card.title}  ·  ${card.dataset.prefix}`;
  const isUrl = rule.type === 'url';
  target.placeholder = isUrl ? '粘贴资源链接' : '输入源地址或路径';
  const restriction = card.dataset.prefix === '/ai2/' ? ' · 上游有地区限制' : '';
  $('#hint').textContent = isUrl ? '仅支持白名单内的域名' : `源站：${rule.target}${restriction}`;
  target.value = card.dataset.example;
  generate();
}
for (const card of cards) {
  card.onclick = () => {
    choose(card);
    if (matchMedia('(max-width: 780px)').matches) $('.detail').scrollIntoView({ block: 'start' });
  };
}
select.onchange = () => choose(cards.find(card => card.dataset.prefix === select.value));
target.oninput = clearResult;
$('#example').onclick = () => choose(current);
$('#form').onsubmit = event => { event.preventDefault(); generate(); };
$('#copy').onclick = async () => {
  const url = $('#url');
  const value = url.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(value);
    ok = true;
  } catch {
    if (url.textContent !== value) return;
    const selection = window.getSelection();
    selection.selectAllChildren(url);
    try { ok = document.execCommand('copy'); } catch { /* keep selection for manual copy */ }
    if (ok) selection.removeAllRanges();
  }
  if (url.textContent !== value) return;
  $('#copy').textContent = ok ? '已复制' : '请手动复制';
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { $('#copy').textContent = '复制'; }, 2000);
};
choose(cards[0]);
