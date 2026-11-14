import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(__dirname),
  serverExternalPackages: ['youtube-dl-exec', '@distube/ytdl-core', 'puppeteer'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'api.qrserver.com',
      },
    ],
  },
  // Exclude Python virtual environments from file tracing.
  outputFileTracingExcludes: {
    '*': ['**/venv/**', 'venv/**', 'data/venv/**', 'rust-server/**'],
  },
  webpack: (config, { dev, isServer }) => {
    if (dev && !isServer) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: ['**/data/**', '**/rust-server/**'],
      };
    }
    return config;
  },
  async redirects() {
    return [
      {
        source: '/about',
        destination: 'https://about.subhanh.com/',
        permanent: false,
      },
      {
        source: '/support',
        destination: 'https://support.subhanh.com/',
        permanent: false,
      },
      {
        source: '/contact',
        destination: 'https://support.subhanh.com/',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    const rustBackendUrl = process.env.RUST_BACKEND_URL || 'http://127.0.0.1:4000';
    return {
      beforeFiles: [
        {
          source: '/api/health',
          destination: `${rustBackendUrl}/api/health`,
        },
        {
          source: '/api/download',
          destination: `${rustBackendUrl}/api/download`,
        },
        {
          source: '/api/progress/:path*',
          destination: `${rustBackendUrl}/api/progress/:path*`,
        },
        {
          source: '/api/progress',
          destination: `${rustBackendUrl}/api/progress`,
        },
        {
          source: '/api/thumbnail',
          destination: `${rustBackendUrl}/api/thumbnail`,
        },
        {
          source: '/api/rust/:path*',
          destination: `${rustBackendUrl}/api/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
