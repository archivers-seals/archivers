import type { Metadata } from 'next';
import KeeperApp from '@/components/KeeperApp';

export const metadata: Metadata = { title: 'Keeper' };
export default function Page() { return <KeeperApp />; }
