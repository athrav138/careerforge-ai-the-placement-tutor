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
  },
  ...(deploymentId ? { deploymentId } : {}),
};
export default nextConfig;
