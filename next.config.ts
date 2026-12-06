import type { NextConfig } from 'next';
const config: NextConfig = {
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingIncludes: { '/api/**/*': ['./migrations/**/*', './public/sample-catalogue.csv'] },
};
export default config;
