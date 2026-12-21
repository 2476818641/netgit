// Local SVGs keep the index independent of external image hosts.
export const stack = `<svg class="stack" viewBox="0 0 380 200" aria-hidden="true"><g stroke="#181913" stroke-width="2.5" stroke-linejoin="round">
  <path transform="translate(45 80)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#f9f8f3"/>
  <path transform="translate(45 80)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#161712"/>
  <path transform="translate(36 64)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#f9f8f3"/>
  <path transform="translate(36 64)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#161712"/>
  <path transform="translate(27 48)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#f9f8f3"/>
  <path transform="translate(27 48)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#161712"/>
  <path transform="translate(18 32)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#f9f8f3"/>
  <path transform="translate(18 32)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#161712"/>
  <path transform="translate(9 16)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#f9f8f3"/>
  <path transform="translate(9 16)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#161712"/>
  <path transform="translate(0 0)" d="m25 62 142-58 123 46v10L148 120 25 72Z" fill="#ff521f"/>
  <path transform="translate(0 0)" d="m25 62 123 48 142-60v10l-142 60L25 72Z" fill="#ff521f"/></g>
  <path d="m99 62 56-23 8 27 53-22" fill="none" stroke="#181913" stroke-width="10"/></svg>`;

export const marks = {
  '/ghproxy/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5C6 1.5 1.3 6.3 1.3 12.2c0 4.7 3 8.7 7.3 10.2.5.1.7-.3.7-.6v-2c-3 .7-3.6-1.3-3.6-1.3-.5-1.3-1.3-1.6-1.3-1.6-1-.7.1-.7.1-.7 1.1.1 1.7 1.1 1.7 1.1 1 1.7 2.5 1.2 3.2.9.1-.7.4-1.2.7-1.4-2.4-.3-4.9-1.2-4.9-5.3 0-1.2.4-2.2 1.1-2.9-.1-.3-.5-1.4.1-2.9 0 0 .9-.3 3 1.1 1.7-.5 3.6-.5 5.4 0 2-1.4 2.9-1.1 2.9-1.1.6 1.5.2 2.6.1 2.9.7.7 1.1 1.7 1.1 2.9 0 4.1-2.5 5-4.9 5.3.4.3.7 1 .7 2v3c0 .3.2.7.8.6a10.7 10.7 0 0 0-3.5-20.9Z"/></svg></span>',
  '/dockerproxy/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><path d="M1 12h17c1-.1 2-.6 2-1-1.2-.9-1.2-2.2-1-3.2 1.6.6 2.2 1.4 2.4 2.4 1.1-.3 1.8 0 2.5.4-.4 1.2-1.4 1.9-3.5 2.1C18.2 19 13 20.5 9 20 4 20 1 17 1 12Z"/><rect x="2" y="9" width="2.7" height="2.6"/><rect x="5.3" y="9" width="2.7" height="2.6"/><rect x="8.6" y="9" width="2.7" height="2.6"/><rect x="11.9" y="9" width="2.7" height="2.6"/><rect x="15.2" y="9" width="2.7" height="2.6"/><rect x="5.3" y="5.8" width="2.7" height="2.6"/><rect x="8.6" y="5.8" width="2.7" height="2.6"/><rect x="11.9" y="5.8" width="2.7" height="2.6"/><rect x="8.6" y="2.6" width="2.7" height="2.6"/></g></svg></span>',
  '/npm/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 2h20v20H2Z"/><path fill="white" d="M6 6h12v12h-4V9h-4v9H6Z"/></svg></span>',
  '/pypi/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1q-6 0-6 3v3h6v1H4q-3 0-3 5t3 5h1v-3q0-4 4-4h6q3 0 3-3V4q0-3-6-3" fill="#397fba"/><path d="M12 23q6 0 6-3v-3h-6v-1h8q3 0 3-5t-3-5h-1v3q0 4-4 4H9q-3 0-3 3v4q0 3 6 3" fill="#f7bd38"/><circle fill="white" cx="9" cy="4" r="1"/><circle fill="white" cx="15" cy="20" r="1"/></svg></span>',
  '/jsdelivr/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ef5e40" d="M2 5 12 1l10 4v8q-2 7-10 10Q4 20 2 13Z"/><path fill="none" stroke="white" stroke-width="2" d="m6 8 6 3 6-3m-6 3v8"/></svg></span>',
  '/gitlab/': '<span class="mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ed512e" d="M1 13 5 2l3 7h8l3-7 4 11-11 9Z"/><path fill="#ff9d22" d="m1 13 7-4 4 13 4-13 7 4-11 9Z"/></svg></span>'
};
