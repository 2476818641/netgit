# Vercel deployment

- Framework: **Other**, root: `vercel`, build: `npm run build`, output: `public`.
- Enable **Include source files outside of the Root Directory** to import `shared/` and `web/`. Use Node.js 24 LTS.
- Set `NETGIT_HOME_DOMAIN` at build time to override the default metadata URL. Other optional settings are in the [project README](../README.md).

As of v1.4, all 16 proxy rules and both health endpoints use the shared handler. Static assets and the home page are served directly. Requests go through `api/proxy/[...path].js` with unparsed request bodies and streamed responses; platform size and time limits still apply. The cache is process-local, not persistent. KV history and scheduled collection are Cloudflare-only.

Before promoting a preview, check `/`, `/assets/home.js`, `/health`, `/health/json`, `/npm/vue`, and a path with encoded slashes and repeated query keys. Prefer scheme-less root URLs like `/raw.githubusercontent.com/owner/repo/main/file` if the platform normalizes repeated slashes.
