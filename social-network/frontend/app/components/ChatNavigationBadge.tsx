'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { getTotalUnreadCount, isInAnyChat, subscribeToUnreadUpdates } from '@/utils/unreadMessageManager';

export default function ChatNavigationBadge() {
  const [totalUnread, setTotalUnread] = useState(0);
  const pathname = usePathname();
  
  // Subscribe to unread message updates
  useEffect(() => {
    // Update the count initially
    setTotalUnread(getTotalUnreadCount());
    
    // Subscribe to updates
    const unsubscribe = subscribeToUnreadUpdates(() => {
      setTotalUnread(getTotalUnreadCount());
    });
    
    return () => {
      unsubscribe();
    };
  }, []);
  
  // Don't show badge on chat page or if no unread messages
  if (pathname === '/chat' || totalUnread <= 0) {
    return null;
  }

  return (
    <div 
      className="bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-xs"
      title={`${totalUnread} unread messages`}
    >
      {totalUnread > 9 ? '9+' : totalUnread}
    </div>
  );
}
