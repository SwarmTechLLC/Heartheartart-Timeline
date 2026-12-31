import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants'

export default function config(phase: string): NextConfig {
  const turbopack = { root: process.cwd() }
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      turbopack,
      devIndicators: false,
      async rewrites() {
        return [{ source: '/api/:path*', destination: 'http://127.0.0.1:8000/api/:path*' }]
      },
    }
  }
  return { turbopack, output: 'export', distDir: 'dist' }
}
