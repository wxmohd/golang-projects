'use client'

import { usePathname } from 'next/navigation';
import { Toaster } from 'react-hot-toast';
import ClientOnlineStatusWrapper from './ClientOnlineStatusWrapper';
import ClientNavigation from './ClientNavigation';
import BannerNotifications from './BannerNotifications';

interface ClientLayoutWrapperProps {
  children: React.ReactNode;
}

export default function ClientLayoutWrapper({ children }: ClientLayoutWrapperProps) {
  const pathname = usePathname();
  // Check if the current page is an auth page (login or register)
  const isAuthPage = pathname?.includes('/(auth)') || pathname === '/login' || pathname === '/register';

  return (
    <>
      <ClientOnlineStatusWrapper />
      {/* Only show navigation on non-auth pages */}
      {!isAuthPage && <ClientNavigation />}
      <BannerNotifications />
      <main className={!isAuthPage ? "md:ml-16 pb-16 md:pb-0" : ""}>
        {children}
      </main>
      <Toaster />
    </>
  );
}
