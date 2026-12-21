import { mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { generateStaticHomePage } from '../web/home.js';

export function generateHomeForPlatform(platformName, output, domain) {
  const configured = process.env.NETGIT_HOME_DOMAIN ?? domain;
  const origin = configured ? new URL(configured).origin : '';
  if (origin && !/^https?:\/\//.test(origin)) throw new Error('NETGIT_HOME_DOMAIN must be an HTTP(S) URL');
  const assets = path.join(path.dirname(output), 'assets');
  mkdirSync(assets, { recursive: true });
  for (const name of ['home.js', 'link.js', 'home.css', 'health.css', 'health.js']) {
    copyFileSync(new URL(`../web/assets/${name}`, import.meta.url), path.join(assets, name));
  }
  writeFileSync(output, generateStaticHomePage(platformName, origin));
  console.log(`Generated ${platformName} home and assets at ${path.dirname(output)}`);
}
