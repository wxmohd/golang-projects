// Centralized utility for managing unread messages across the application

/**
 * Key for storing unread messages in localStorage
 */
const UNREAD_MESSAGES_KEY = 'unreadMessages';

/**
 * Key for storing active chat in sessionStorage
 */
const ACTIVE_CHAT_KEY = 'activeChat';

/**
 * Interface for unread messages state
 */
export interface UnreadMessagesState {
  [userId: number]: number;
}

/**
 * Check if code is running in browser environment
 */
const isBrowser = (): boolean => {
  return typeof window !== 'undefined';
};

/**
 * Get all unread messages from localStorage
 */
export const getUnreadMessages = (): UnreadMessagesState => {
  try {
    if (!isBrowser()) {
      return {};
    }
    const stored = localStorage.getItem(UNREAD_MESSAGES_KEY);
    return stored ? JSON.parse(stored) : {};
  } catch (e) {
    console.error('Error getting unread messages:', e);
    return {};
  }
};

/**
 * Save unread messages to localStorage
 */
export const saveUnreadMessages = (messages: UnreadMessagesState): void => {
  try {
    if (!isBrowser()) {
      return;
    }
    localStorage.setItem(UNREAD_MESSAGES_KEY, JSON.stringify(messages));
  } catch (e) {
    console.error('Error saving unread messages:', e);
  }
};

/**
 * Get the total number of unread messages
 */
export const getTotalUnreadCount = (): number => {
  const messages = getUnreadMessages();
  return Object.values(messages).reduce((sum, count) => sum + count, 0);
};

/**
 * Add an unread message for a specific user
 */
export const addUnreadMessage = (userId: number): void => {
  // Don't add unread message if user is in active chat with this user
  if (isInActiveChat(userId)) {
    return;
  }
  
  const messages = getUnreadMessages();
  messages[userId] = (messages[userId] || 0) + 1;
  saveUnreadMessages(messages);
  
  // Dispatch a custom event so all components can update
  dispatchUnreadUpdateEvent();
};

/**
 * Clear unread messages for a specific user
 */
export const clearUnreadMessages = (userId: number): void => {
  const messages = getUnreadMessages();
  if (messages[userId]) {
    delete messages[userId];
    saveUnreadMessages(messages);
    
    // Dispatch a custom event so all components can update
    dispatchUnreadUpdateEvent();
  }
};

/**
 * Clear all unread messages
 */
export const clearAllUnreadMessages = (): void => {
  saveUnreadMessages({});
  
  // Dispatch a custom event so all components can update
  dispatchUnreadUpdateEvent();
};

/**
 * Set active chat user
 */
export const setActiveChat = (userId: number | null): void => {
  try {
    if (userId === null) {
      sessionStorage.removeItem(ACTIVE_CHAT_KEY);
    } else {
      sessionStorage.setItem(ACTIVE_CHAT_KEY, userId.toString());
      
      // Clear unread messages for this user
      clearUnreadMessages(userId);
    }
  } catch (e) {
    console.error('Error setting active chat:', e);
  }
};

/**
 * Get active chat user
 */
export const getActiveChat = (): number | null => {
  try {
    const userId = sessionStorage.getItem(ACTIVE_CHAT_KEY);
    return userId ? parseInt(userId) : null;
  } catch (e) {
    console.error('Error getting active chat:', e);
    return null;
  }
};

/**
 * Check if user is in active chat with a specific user
 * 
 * IMPORTANT: This function is deprecated and should not be used directly.
 * Use the isChattingWith function from ActiveChatContext instead.
 * This is kept for backward compatibility.
 */
export const isInActiveChat = (userId: number): boolean => {
  // Check both methods for maximum compatibility during transition
  const activeChat = getActiveChat();
  
  // Try to access the global ActiveChatContext if available
  try {
    // This is a fallback for code that can't access the React context directly
    // It's not ideal but helps during the transition period
    const activeChatState = window.__ACTIVE_CHAT_STATE__;
    if (activeChatState && typeof activeChatState === 'number') {
      return activeChatState === userId;
    }
  } catch (e) {
    console.error('Error accessing global active chat state:', e);
  }
  
  // Fall back to the old method if the context is not available
  return activeChat === userId;
};

/**
 * Check if user is in any chat
 */
export const isInAnyChat = (): boolean => {
  return getActiveChat() !== null;
};

/**
 * Dispatch a custom event when unread messages are updated
 */
export const dispatchUnreadUpdateEvent = (): void => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('unread-messages-updated'));
  }
};

/**
 * Subscribe to unread messages updates
 */
export const subscribeToUnreadUpdates = (callback: () => void): () => void => {
  if (typeof window !== 'undefined') {
    const handler = () => callback();
    window.addEventListener('unread-messages-updated', handler);
    return () => window.removeEventListener('unread-messages-updated', handler);
  }
  return () => {};
};
