import path from 'node:path';
import { generateHomeForPlatform } from '../shared/generate-home.js';
import { VERCEL_HOME_DOMAIN } from '../shared/config.js';

generateHomeForPlatform('Vercel', path.resolve('public', 'index.html'), VERCEL_HOME_DOMAIN);
