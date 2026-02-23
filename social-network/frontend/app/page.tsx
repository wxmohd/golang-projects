'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function RedirectPage() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to home page immediately when this page loads
    router.push('/home');
  }, [router]);

  // Return null or a minimal loading indicator since this page will redirect immediately
  return null;
}