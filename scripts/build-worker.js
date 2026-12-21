import { fileURLToPath } from 'node:url';
import { generateHomeForPlatform } from '../shared/generate-home.js';
import { CF_PAGES_HOME_DOMAIN } from '../shared/config.js';

const out = fileURLToPath(new URL('../worker/public/index.html', import.meta.url));
generateHomeForPlatform('Cloudflare Workers', out, process.env.NETGIT_HOME_DOMAIN ?? CF_PAGES_HOME_DOMAIN);
