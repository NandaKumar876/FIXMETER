import type { NextConfig } from 'next';
const config: NextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingIncludes: { '/api/**/*': ['./migrations/**/*', './public/sample-catalogue.csv'] },
};
export default config;
