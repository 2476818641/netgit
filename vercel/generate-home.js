import path from 'path';
import { generateHomeForPlatform } from '../shared/generate-home.js';
import { VERCEL_HOME_DOMAIN } from '../shared/config.js';
import { readFileSync } from 'node:fs';

const { rewrites } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const paths = rewrites.map(rule => rule.source.replace(':path*', ''));

const outputPath = path.resolve(process.cwd(), 'public', 'index.html');
generateHomeForPlatform('Vercel', outputPath, VERCEL_HOME_DOMAIN, paths);
