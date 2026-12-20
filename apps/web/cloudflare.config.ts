import wrangler from './wrangler.json' with { type: 'json' }

// The Cloudflare Vite plugin v2 reads TypeScript config. Keep Wrangler as the source for deploy and typegen.
export default {
  accountId: wrangler.account_id,
  worker: {
    name: wrangler.name,
    entrypoint: wrangler.main,
    compatibilityDate: wrangler.compatibility_date,
    compatibilityFlags: wrangler.compatibility_flags,
    assets: {
      notFoundHandling: wrangler.assets.not_found_handling,
      runWorkerFirst: wrangler.assets.run_worker_first,
    },
    domains: wrangler.routes.filter((route) => route.custom_domain).map(({ pattern }) => pattern),
  },
}
