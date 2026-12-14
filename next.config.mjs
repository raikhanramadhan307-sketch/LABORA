/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    instrumentationHook: true,
    serverComponentsExternalPackages: ['pdfkit', 'pg', 'bcryptjs', 'nodemailer', 'node-cron'],
    serverActions: { bodySizeLimit: '6mb' },
  },
};
export default nextConfig;
