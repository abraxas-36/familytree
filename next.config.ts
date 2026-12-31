import path from 'node:path';
import type { NextConfig } from "next";

// js_family_tree imports Node's console module, which browsers do not have.
const CONSOLE = './src/utils/console.ts';

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { resolveAlias: { console: { browser: CONSOLE } } },
  webpack(config, { isServer }) {
    if (!isServer) config.resolve.alias.console = path.resolve(CONSOLE);
    return config;
  },
};

export default nextConfig;
