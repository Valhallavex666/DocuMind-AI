/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { dev }) => {
    if (dev) {
      // Membungkam paksa warning PackFileCacheStrategy di Windows
      config.cache = false; 
    }
    return config;
  },
};

export default nextConfig;
