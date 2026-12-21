const root = document.documentElement;
const toggle = document.getElementById('theme-toggle');
let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
try { theme = localStorage.getItem('theme') || theme; } catch { /* private browsing */ }
root.dataset.theme = theme;
toggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch { /* session only */ }
});

if (location.protocol === 'https:' || location.protocol === 'http:') {
  document.getElementById('service-host').textContent = location.host;
  document.querySelectorAll('code[data-path]').forEach(node => {
    node.textContent = location.origin + node.dataset.path;
  });
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.className = 'copy-fallback';
    area.value = text;
    document.body.append(area);
    area.select();
    try { return document.execCommand('copy'); } catch { return false; } finally { area.remove(); }
  }
}

document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    const ok = await copy(document.getElementById(button.dataset.copy).textContent);
    button.classList.toggle('copied', ok);
    button.textContent = ok ? '✓' : '请手动复制';
    setTimeout(() => {
      button.classList.remove('copied');
      button.textContent = '📋';
    }, 2000);
  });
});
