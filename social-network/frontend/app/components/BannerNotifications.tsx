'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useActiveChat } from '@/contexts/ActiveChatContext';

interface BannerNotification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  duration?: number;
}

export default function BannerNotifications() {
  const [notifications, setNotifications] = useState<BannerNotification[]>([]);
  const { isChattingWith } = useActiveChat();

  useEffect(() => {
    // Listen for new notifications from the custom event
    const handleNewNotification = (event: CustomEvent) => {
      const data = event.detail;
      
      // For chat messages, check if we're actively chatting with the sender
      if (data.type === 'message' && data.senderId) {
        // Convert sender ID to number for comparison
        const senderId = typeof data.senderId === 'string' ? parseInt(data.senderId) : data.senderId;
        
        // Multiple checks to ensure we don't show notifications when in active chat
        // 1. Check using the ActiveChatContext
        const activelyChattingWithContext = isChattingWith(senderId);
        
        // 2. Check using localStorage/sessionStorage as fallback
        const activeChatFromStorage = parseInt(localStorage.getItem('activeChat') || '0');
        const activelyChattingWithStorage = activeChatFromStorage === senderId;
        
        // 3. Check URL for chat with this user
        const isOnChatPage = window.location.pathname.includes('/chat');
        const urlParams = new URLSearchParams(window.location.search);
        const urlUserId = parseInt(urlParams.get('userId') || '0');
        const activelyChattingWithUrl = isOnChatPage && urlUserId === senderId;
        
        // Log all checks for debugging
        console.log('BannerNotifications: Chat notification checks:', {
          senderId,
          activelyChattingWithContext,
          activeChatFromStorage,
          activelyChattingWithStorage,
          isOnChatPage,
          urlUserId,
          activelyChattingWithUrl
        });
        
        // Skip notification if ANY of the checks indicate we're chatting with this user
        if (activelyChattingWithContext || activelyChattingWithStorage || activelyChattingWithUrl) {
          console.log('BannerNotifications: Skipping notification because user is actively chatting with sender:', senderId);
          return; // Skip notification completely
        }
      }
      
      // Function to clean notification messages by removing text inside brackets
      const cleanNotificationMessage = (message: string): string => {
        return message?.replace(/\s*\([^)]*?\)/g, '') || '';
      };
      
      // Create a banner notification based on the event type
      if (data) {
        let bannerNotification: BannerNotification | null = null;
        
        // Handle notification types from GlobalNotifications component
        if (data.type === 'group_invitation') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `${data.senderName || 'Someone'} has invited you to join ${data.groupTitle || 'a group'}`,
            type: 'success',
            duration: 5000
          };
        } else if (data.type === 'group_join_request') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `${data.senderName || 'Someone'} requested to join ${data.groupTitle || 'your group'}`,
            type: 'info',
            duration: 5000
          };
        } else if (data.type === 'message') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `${data.senderName || 'Someone'} sent you a message: "${data.message || ''}"`,
            type: 'info',
            duration: 5000
          };
        } else if (data.type === 'group_event') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message || 'New group event'),
            type: 'info',
            duration: 5000
          };
        } else if (data.type === 'invitationAccepted') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'success',
            duration: 5000
          };
        } else if (data.type === 'invitationRejected') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'error',
            duration: 5000
          };
        } else if (data.type === 'joinRequestAccepted') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'success',
            duration: 5000
          };
        } else if (data.type === 'joinRequestRejected') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'error',
            duration: 5000
          };
        } else if (data.type === 'joinedGroup') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'success',
            duration: 5000
          };
        } else if (data.type === 'leftGroup') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'info',
            duration: 5000
          };
        } else if (data.type === 'kickedFromGroup') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'error',
            duration: 5000
          };
        } else if (data.type === 'groupDeleted') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'error',
            duration: 5000
          };
        } else if (data.type === 'newEvent') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `New event: ${data.eventTitle} in ${data.groupTitle}`,
            type: 'info',
            duration: 5000
          };
        } else if (data.type === 'joinRequestSent') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `Request sent to join ${data.groupTitle || 'the group'}`,
            type: 'success',
            duration: 5000
          };
        } else if (data.type === 'follow_request') {
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: `${data.senderName || 'Someone'} sent you a follow request`,
            type: 'info',
            duration: 5000
          };
        } else if (data.message) {
          // Generic notification with message
          bannerNotification = {
            id: `banner-${Date.now()}-${Math.random()}`,
            message: cleanNotificationMessage(data.message),
            type: 'info',
            duration: 5000
          };
        }
        
        if (bannerNotification) {
          setNotifications(prev => [...prev, bannerNotification!]);
          
          // Remove the notification after its duration
          setTimeout(() => {
            setNotifications(prev => prev.filter(n => n.id !== bannerNotification!.id));
          }, bannerNotification.duration || 5000);
        }
      }
    };
    
    window.addEventListener('bannerNotification', handleNewNotification as EventListener);
    
    return () => {
      window.removeEventListener('bannerNotification', handleNewNotification as EventListener);
    };
  }, []);
  
  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };
  
  return (
    <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 max-w-md">
      <AnimatePresence>
        {notifications.map((notification) => (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, y: -20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
            className={`rounded-lg shadow-lg p-4 flex items-start gap-2 ${
              notification.type === 'success' ? 'bg-green-100 border-l-4 border-green-500' :
              notification.type === 'error' ? 'bg-red-100 border-l-4 border-red-500' :
              'bg-blue-100 border-l-4 border-blue-500'
            }`}
          >
            <div className="flex-1">
              <p className={`text-sm font-medium ${
                notification.type === 'success' ? 'text-green-800' :
                notification.type === 'error' ? 'text-red-800' :
                'text-blue-800'
              }`}>
                {notification.message}
              </p>
            </div>
            <button
              onClick={() => removeNotification(notification.id)}
              className="text-gray-500 hover:text-gray-700"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
