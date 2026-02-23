'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

// Add global type declaration for window
declare global {
  interface Window {
    __ACTIVE_CHAT_STATE__?: number | null;
    __DEBUG_CHAT_NOTIFICATIONS__?: boolean;
  }
}

// Enable debug mode for troubleshooting
const DEBUG_MODE = true;

// Helper for debug logging
const debugLog = (...args: any[]) => {
  if (DEBUG_MODE || window.__DEBUG_CHAT_NOTIFICATIONS__) {
    console.log('[ActiveChatContext]', ...args);
  }
};

// Define the context type
interface ActiveChatContextType {
  activeChatUserId: number | null;
  setActiveChatUserId: (userId: number | null) => void;
  isChattingWith: (userId: number) => boolean;
}

// Create the context with default values
const ActiveChatContext = createContext<ActiveChatContextType>({
  activeChatUserId: null,
  setActiveChatUserId: () => {},
  isChattingWith: () => false,
});

// Custom hook to use the context
export const useActiveChat = () => useContext(ActiveChatContext);

// Provider component
export const ActiveChatProvider = ({ children }: { children: React.ReactNode }) => {
  const [activeChatUserId, setActiveChatUserId] = useState<number | null>(null);

  // Enhanced setter with validation and logging
  const setActiveChatUserIdSafe = useCallback((userId: number | null) => {
    // Ensure userId is properly converted to a number if it's a string
    if (userId !== null && typeof userId === 'string') {
      userId = parseInt(userId, 10);
    }
    
    debugLog('Setting active chat user ID:', userId);
    setActiveChatUserId(userId);
  }, []);

  // Function to check if user is chatting with a specific user
  const isChattingWith = useCallback((userId: number): boolean => {
    // Ensure userId is a number for comparison
    if (typeof userId === 'string') {
      userId = parseInt(userId, 10);
    }
    
    const result = activeChatUserId === userId;
    debugLog('Checking if chatting with user:', userId, 'Active chat user:', activeChatUserId, 'Result:', result);
    return result;
  }, [activeChatUserId]);

  // Log changes to active chat for debugging and expose globally
  useEffect(() => {
    debugLog('Active chat user ID changed to:', activeChatUserId);
    
    // Expose the active chat state globally for non-React components
    window.__ACTIVE_CHAT_STATE__ = activeChatUserId;
    
    // Force update localStorage for maximum compatibility
    if (activeChatUserId !== null) {
      try {
        localStorage.setItem('activeChat', activeChatUserId.toString());
        sessionStorage.setItem('activeChat', activeChatUserId.toString());
        debugLog('Stored active chat in storage:', activeChatUserId);
      } catch (e) {
        console.error('Error storing active chat in storage:', e);
      }
    } else {
      try {
        localStorage.removeItem('activeChat');
        sessionStorage.removeItem('activeChat');
        debugLog('Removed active chat from storage');
      } catch (e) {
        console.error('Error removing active chat from storage:', e);
      }
    }
    
    // Clean up when component unmounts
    return () => {
      window.__ACTIVE_CHAT_STATE__ = null;
      try {
        localStorage.removeItem('activeChat');
        sessionStorage.removeItem('activeChat');
      } catch (e) {
        console.error('Error cleaning up active chat from storage:', e);
      }
    };
  }, [activeChatUserId]);

  return (
    <ActiveChatContext.Provider
      value={{
        activeChatUserId,
        setActiveChatUserId: setActiveChatUserIdSafe,
        isChattingWith,
      }}
    >
      {children}
    </ActiveChatContext.Provider>
  );
};
