// Utility functions for tracking viewed chats

/**
 * Adds a user ID to the viewed chats list in sessionStorage
 */
export const addToViewedChats = (userId: number): void => {
  try {
    const viewedChats = getViewedChats();
    if (!viewedChats.includes(userId)) {
      viewedChats.push(userId);
      sessionStorage.setItem('viewedChats', JSON.stringify(viewedChats));
    }
  } catch (e) {
    console.error('Error updating viewed chats in sessionStorage:', e);
  }
};

/**
 * Gets the list of viewed chat user IDs from sessionStorage
 */
export const getViewedChats = (): number[] => {
  try {
    return JSON.parse(sessionStorage.getItem('viewedChats') || '[]');
  } catch (e) {
    console.error('Error loading viewed chats from sessionStorage:', e);
    return [];
  }
};

/**
 * Checks if a user ID is in the viewed chats list
 */
export const hasViewedChat = (userId: number): boolean => {
  return getViewedChats().includes(userId);
};

/**
 * Removes a user ID from the viewed chats list
 * This should be called when a new message arrives from a user
 */
export const removeFromViewedChats = (userId: number): void => {
  try {
    const viewedChats = getViewedChats();
    const updatedViewedChats = viewedChats.filter(id => id !== userId);
    sessionStorage.setItem('viewedChats', JSON.stringify(updatedViewedChats));
  } catch (e) {
    console.error('Error removing from viewed chats in sessionStorage:', e);
  }
};

/**
 * Clears the viewed chats list in sessionStorage
 */
export const clearViewedChats = (): void => {
  try {
    sessionStorage.removeItem('viewedChats');
  } catch (e) {
    console.error('Error clearing viewed chats from sessionStorage:', e);
  }
};
