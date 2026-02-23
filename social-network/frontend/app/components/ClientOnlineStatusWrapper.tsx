"use client";

import dynamic from 'next/dynamic';

// Use a relative import path instead of an absolute path
const OnlineStatusManager = dynamic(
  () => import('./OnlineStatusManager'),
  { ssr: false }
);

export default function ClientOnlineStatusWrapper() {
  return <OnlineStatusManager />;
}
