import type { NextConfig } from "next";
import {
  APP_STORE_URL,
  DOWNLOAD_PATH,
  hubOnlyPath,
  PLAY_STORE_URL,
  STORE_LINK_PATH,
  VS_BASE_PATH,
  VS_HUB_ONLY,
} from "./lib/links";

const nextConfig: NextConfig = {
  // /config was the whole reference on one page. A browser keeps the hash
  // across the redirect, and /docs forwards /config#zones to /docs/zones.
  async redirects() {
    return [
      { source: "/config", destination: "/docs", permanent: true },
      { source: "/install", destination: DOWNLOAD_PATH, permanent: true },
      ...VS_HUB_ONLY.map((tool) => ({
        source: `${VS_BASE_PATH}/${tool}`,
        destination: hubOnlyPath(tool),
        permanent: true,
      })),
      {
        source: STORE_LINK_PATH,
        has: [{ type: "header", key: "user-agent", value: ".*Android.*" }],
        destination: PLAY_STORE_URL,
        permanent: false,
      },
      { source: STORE_LINK_PATH, destination: APP_STORE_URL, permanent: false },
    ];
  },
  // Each docs page's Markdown, which a route can't serve from beside the
  // page's own [slug] segment.
  async rewrites() {
    return [{ source: "/docs/:slug.md", destination: "/docs/:slug/markdown" }];
  },
  // Vite names these after their contents, so a repeat visit can skip asking.
  async headers() {
    return [
      {
        source: "/demo-app/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  images: {
    qualities: [75, 90],
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
};

export default nextConfig;
