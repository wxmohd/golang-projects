'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  UnreadMessagesState,
  getUnreadMessages,
  getTotalUnreadCount,
  addUnreadMessage as addUnread,
  clearUnreadMessages as clearUnread,
  setActiveChat,
  isInActiveChat,
  subscribeToUnreadUpdates
} from '@/utils/unreadMessageManager';

interface UnreadMessagesContextType {
  unreadMessages: UnreadMessagesState;
  totalUnread: number;
  addUnreadMessage: (userId: number) => void;
  clearUnreadMessages: (userId: number) => void;
  isInChatWithUser: (userId: number) => boolean;
}

const UnreadMessagesContext = createContext<UnreadMessagesContextType>({
  unreadMessages: {},
  totalUnread: 0,
  addUnreadMessage: () => {},
  clearUnreadMessages: () => {},
  isInChatWithUser: () => false,
});

export const useUnreadMessages = () => useContext(UnreadMessagesContext);

export const UnreadMessagesProvider = ({ children }: { children: React.ReactNode }) => {
  const [unreadMessages, setUnreadMessages] = useState<UnreadMessagesState>(getUnreadMessages());
  const [totalUnread, setTotalUnread] = useState(getTotalUnreadCount());
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Subscribe to unread message updates
  useEffect(() => {
    const updateState = () => {
      setUnreadMessages(getUnreadMessages());
      setTotalUnread(getTotalUnreadCount());
    };
    
    // Initial state
    updateState();
    
    // Subscribe to updates
    const unsubscribe = subscribeToUnreadUpdates(updateState);
    
    return () => {
      unsubscribe();
    };
  }, []);
  
  // Update active chat when URL changes
  useEffect(() => {
    if (pathname === '/chat') {
      const selectedUserId = searchParams.get('userId');
      if (selectedUserId) {
        const userId = parseInt(selectedUserId);
        console.log('Path changed to chat with user:', userId);
        setActiveChat(userId);
      } else {
        setActiveChat(null);
      }
    } else {
      // Not on chat page
      setActiveChat(null);
    }
  }, [pathname, searchParams]);

  // Check if user is currently in a chat with a specific user
  const isInChatWithUser = useCallback((userId: number): boolean => {
    return isInActiveChat(userId);
  }, []);

  // Add an unread message for a specific user
  const addUnreadMessage = useCallback((userId: number) => {
    addUnread(userId);
  }, []);

  // Clear unread messages for a specific user
  const clearUnreadMessages = useCallback((userId: number) => {
    clearUnread(userId);
  }, []);

  return (
    <UnreadMessagesContext.Provider
      value={{
        unreadMessages,
        totalUnread,
        addUnreadMessage,
        clearUnreadMessages,
        isInChatWithUser,
      }}
    >
      {children}
    </UnreadMessagesContext.Provider>
  );
};
