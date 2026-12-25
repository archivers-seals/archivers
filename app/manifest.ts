import type { MetadataRoute } from 'next';
import { NAME } from '@/lib/brand';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${NAME} keeper`, short_name: NAME, description: "Keep a sealed piece of Solana's history on this phone.",
    start_url: '/keep', scope: '/', display: 'standalone', orientation: 'portrait', background_color: '#06070b', theme_color: '#06070b',
    icons: [
      { src: '/icons/192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
