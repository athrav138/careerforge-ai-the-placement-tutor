/** @type {import('next').NextConfig} */
const deploymentId = process.env.VERCEL_DEPLOYMENT_ID || process.env.NEXT_DEPLOYMENT_ID;

const nextConfig = {
  devIndicators: false,
  serverExternalPackages: ['pdf-parse', 'mammoth'],
  experimental: {
    agentUpgrade: 'security',
  },
  allowedDevOrigins: ['127.0.0.1'],
  outputFileTracingIncludes: {
    '/api/settings/export': ['./assets/fonts/**/*'],
    '/dashboard/projects': [
      './prisma/data/projects/projects.json',
      './prisma/data/projects/project-learning-guides.v1.json',
      './prisma/data/roles/roles.json',
      './prisma/data/skills/skills.json',
    ],
    '/dashboard/projects/*': [
      './prisma/data/projects/projects.json',
      './prisma/data/projects/project-learning-guides.v1.json',
      './prisma/data/roles/roles.json',
      './prisma/data/skills/skills.json',
    ],
  },
  ...(deploymentId ? { deploymentId } : {}),
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
        ],
      },
    ];
  },
};
export default nextConfig;
