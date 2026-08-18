import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

/**
 * The mobile target is a static export consumed by Capacitor. `output: 'export'`
 * cannot run Route Handlers at request time, so the entire `src/app/api` tree is
 * excluded from that build by giving API routes the `.api.ts` extension and
 * dropping it from `pageExtensions`. Longest extension first so `route.api.ts`
 * can never be mistaken for a plain `.ts` module by the resolver.
 *
 * The Android app reaches the same routes over HTTPS on the deployed Vercel
 * origin instead, via NEXT_PUBLIC_API_BASE.
 */
const isMobileBuild = process.env.MOBILE_BUILD === '1';

const baseConfig: NextConfig = {
  reactStrictMode: true,
  // Pinned so Turbopack does not walk up past the project looking for a
  // lockfile and pick up an unrelated one from the home directory.
  turbopack: { root: import.meta.dirname },
  pageExtensions: isMobileBuild
    ? ['tsx', 'ts']
    : ['api.ts', 'api.tsx', 'tsx', 'ts'],
};

const webConfig: NextConfig = {
  ...baseConfig,
  async redirects() {
    return [{ source: '/', destination: '/en', permanent: false }];
  },
};

const mobileConfig: NextConfig = {
  ...baseConfig,
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(isMobileBuild ? mobileConfig : webConfig);
