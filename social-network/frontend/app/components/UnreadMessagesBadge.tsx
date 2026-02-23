'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { getTotalUnreadCount, getUnreadMessages, subscribeToUnreadUpdates } from '@/utils/unreadMessageManager';

export default function UnreadMessagesBadge() {
  const [totalUnread, setTotalUnread] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState<{[userId: number]: number}>({});
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [adjustedUnreadCount, setAdjustedUnreadCount] = useState(0);
  
  // Subscribe to unread message updates
  useEffect(() => {
    const updateState = () => {
      setTotalUnread(getTotalUnreadCount());
      setUnreadMessages(getUnreadMessages());
    };
    
    // Initial update
    updateState();
    
    // Subscribe to updates
    const unsubscribe = subscribeToUnreadUpdates(updateState);
    
    return () => {
      unsubscribe();
    };
  }, []);
  
  // Calculate the adjusted unread count based on current chat state
  useEffect(() => {
    // Start with the total unread count
    let adjustedCount = totalUnread;
    
    // If we're on the chat page, check if we need to subtract unread messages
    // for the user we're currently chatting with
    if (pathname === '/chat') {
      const currentChatUserId = searchParams.get('userId');
      
      if (currentChatUserId && unreadMessages[parseInt(currentChatUserId)]) {
        // Subtract the unread count for the current chat user
        adjustedCount -= unreadMessages[parseInt(currentChatUserId)];
        console.log('Adjusted unread count for current chat user:', adjustedCount);
      }
    }
    
    setAdjustedUnreadCount(adjustedCount);
  }, [totalUnread, unreadMessages, pathname, searchParams]);
  
  console.log('Rendering UnreadMessagesBadge, totalUnread:', totalUnread);
  console.log('Adjusted unread count:', adjustedUnreadCount);
  console.log('Unread messages state:', unreadMessages);

  if (adjustedUnreadCount <= 0) {
    return null;
  }

  return (
    <div 
      className="bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-xs"
      title={`${adjustedUnreadCount} unread messages`}
    >
      {adjustedUnreadCount > 9 ? '9+' : adjustedUnreadCount}
    </div>
  );
}
