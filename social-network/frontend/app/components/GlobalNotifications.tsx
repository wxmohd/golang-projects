import { useState, useEffect, useRef, useCallback } from 'react';
import { Badge, Button, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from "@nextui-org/react";
import { BellIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { useActiveChat } from '@/contexts/ActiveChatContext';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';

interface Notification {
  id: number;
  userId: number;
  senderId: number;
  type: string;
  message: string;
  sender: string;
  createdAt: string;
  read: boolean;
}

interface CachedData {
  data: Notification[];
  timestamp: number;
}

export default function GlobalNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const router = useRouter();
  const socketRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const notificationsCache = useRef<CachedData | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const { isChattingWith } = useActiveChat();

  const fetchNotifications = useCallback(async (force = false) => {
    console.log('Fetching notifications...');

    try {
      const response = await axios.get(`${BASE_URL}/api/notifications`, {
        withCredentials: true,
        params: { _t: Date.now() }
      });

      if (response.data.success) {
        const allNotifications = response.data.notifications || [];
        console.log('Notifications fetched:', allNotifications.length);
        
        // Process notifications to ensure follow requests are properly formatted
        const processedNotifications = allNotifications.map((notification: Notification) => {
          // Check if this is a follow request based on message content
          if (notification.message && 
             (notification.message.includes('wants to follow you') || 
              notification.message.includes('follow request'))) {
            return {
              ...notification,
              type: 'follow_request' // Ensure type is set correctly
            };
          }
          return notification;
        });

        // Check for new notifications by comparing with current state
        if (notificationsCache.current) {
          const currentIds = new Set(notificationsCache.current.data.map((n: Notification) => n.id));
          const newNotifications = processedNotifications.filter((n: Notification) => !currentIds.has(n.id));
          
          // Dispatch banner notifications for new notifications
          newNotifications.forEach((notification: Notification) => {
            const bannerEvent = new CustomEvent('bannerNotification', { 
              detail: {
                type: notification.type,
                message: notification.message,
                senderName: notification.sender,
                senderId: notification.senderId
              } 
            });
            window.dispatchEvent(bannerEvent);
          });
        }

        setNotifications(processedNotifications);

        const unread = processedNotifications.filter((n: Notification) => !n.read).length;
        setUnreadCount(unread);

        notificationsCache.current = {
          data: processedNotifications,
          timestamp: Date.now()
        };
        
        // Log for debugging
        console.log('Notifications updated in state:', processedNotifications.length);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);

      if (notificationsCache.current) {
        console.log('Using cached notifications as fallback after error');
        setNotifications(notificationsCache.current.data);
        setUnreadCount(notificationsCache.current.data.filter(n => !n.read).length);
      }
    }
  }, []);

  const handleWebSocketMessage = useCallback((event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      console.log('Direct WebSocket message received in GlobalNotifications:', data);

      // Special handling for follow request notifications
      if (data.type === 'follow_request') {
        console.log('Received follow request notification:', data);
        
        // Create a properly formatted notification object
        const newNotification: Notification = {
          id: data.requestId ? Number(data.requestId) : Date.now(),
          userId: data.userId || 0,
          senderId: data.senderId || 0,
          type: 'follow_request',
          message: data.message || `${data.senderName || 'Someone'} wants to follow you (followerId:${data.senderId || 0})`,
          sender: data.senderName || 'Someone',
          createdAt: data.timestamp || new Date().toISOString(),
          read: false
        };
        
        // Add to notifications list
        setNotifications(prev => {
          // Check if this notification already exists to avoid duplicates
          const exists = prev.some(n => 
            (n.type === 'follow_request' && n.senderId === newNotification.senderId) ||
            (n.id === newNotification.id)
          );
          
          if (!exists) {
            // Show toast notification
            toast.success(`${newNotification.sender} wants to follow you`);
            
            // Dispatch banner notification event
            const bannerEvent = new CustomEvent('bannerNotification', { 
              detail: {
                type: 'follow_request',
                message: newNotification.message,
                senderName: newNotification.sender,
                senderId: newNotification.senderId
              } 
            });
            window.dispatchEvent(bannerEvent);
            
            // Update cache
            if (notificationsCache.current) {
              notificationsCache.current = {
                data: [newNotification, ...notificationsCache.current.data],
                timestamp: Date.now()
              };
            }
            
            return [newNotification, ...prev];
          }
          return prev;
        });
        
        // Update unread count
        setUnreadCount(prev => prev + 1);
        
        // Force fetch notifications to ensure database and UI are in sync
        // This is crucial to fix the issue where notifications don't appear until server restart
        setTimeout(() => {
          fetchNotifications(true);
        }, 500);
        
        return;
      }

      // Check if this is a chat message and if we're actively chatting with the sender
      if (data.type === 'message') {
        // Convert sender ID to a number for comparison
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
        console.log('GlobalNotifications: Chat notification checks:', {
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
          console.log('GlobalNotifications: Skipping notification because user is actively chatting with sender:', senderId);
          return;
        }
      }
      
      if (data.type === 'notification' || 
          data.type === 'notification_update' || 
          data.type === 'notification_refresh' ||
          data.type === 'group_invitation' ||
          data.type === 'group_join_request' ||
          data.type === 'group_event' ||
          data.type === 'message') {
        console.log('Received notification via direct WebSocket, updating immediately');

        // Ensure we properly detect follow request notifications
        const isFollowRequest = (data.content && data.content.type === 'follow_request') ||
                               (data.message && data.message.includes('wants to follow you'));

        if (data.type === 'group_join_request' || 
            data.type === 'group_invitation' || 
            isFollowRequest ||
            data.type === 'message') {
          const newNotification: Notification = {
            id: Date.now(),
            userId: data.userId || 0,
            senderId: data.senderId || 0,
            type: isFollowRequest ? 'follow_request' : data.type,
            message: data.message || `New ${data.type.replace('_', ' ')}`,
            sender: data.senderName || 'Someone',
            createdAt: new Date().toISOString(),
            read: false
          };

          setNotifications(prev => [newNotification, ...prev]);
          setUnreadCount(prev => prev + 1);
          
          // Dispatch banner notification event
          const bannerEvent = new CustomEvent('bannerNotification', { 
            detail: {
              type: isFollowRequest ? 'follow_request' : data.type,
              message: data.message,
              senderName: data.senderName,
              groupTitle: data.groupTitle
            } 
          });
          window.dispatchEvent(bannerEvent);
        }

        // Only fetch notifications for non-follow request types
        // since we've already handled follow requests separately
        if (!isFollowRequest) {
          fetchNotifications(true);
        }

        const notificationEvent = new CustomEvent('newNotification', { detail: data });
        window.dispatchEvent(notificationEvent);
      }
    } catch (error) {
      console.error('Error processing WebSocket message:', error);
    }
  }, [fetchNotifications, isChattingWith]);

  useEffect(() => {
    console.log('Setting up dedicated WebSocket connection for notifications');
    
    // Function to establish connection
    const connectWebSocket = () => {
      // Close existing connection if any
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.close();
      }
      
      // Create a new WebSocket connection
      const ws = new WebSocket(`${WS_URL}/ws`);
      
      ws.onopen = () => {
        console.log('Dedicated WebSocket connected for notifications');
        socketRef.current = ws;
        setIsConnected(true);
        
        // Subscribe to notifications channel immediately with high priority
        const subscribeMessage = {
          type: 'subscribe',
          channel: 'notifications',
          priority: 'high'
        };
        
        try {
          ws.send(JSON.stringify(subscribeMessage));
          console.log('Subscribed to notifications channel with high priority');
          
          // Also send a refresh request to get latest notifications
          const refreshMessage = {
            type: 'notification_refresh_request'
          };
          ws.send(JSON.stringify(refreshMessage));
          
          // Force fetch notifications immediately after connection
          fetchNotifications(true);
        } catch (error) {
          console.error('Error subscribing to notifications channel:', error);
        }
        
        // Send a heartbeat every 5 seconds to keep the connection alive
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
        }
        
        heartbeatIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'heartbeat' }));
          }
        }, 5000); // More frequent heartbeat
      };
      
      // Use the separate handler function for message processing
      ws.onmessage = handleWebSocketMessage;
      
      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setIsConnected(false);
        
        // Attempt to reconnect after error
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket after error...');
          connectWebSocket();
        }, 1000); // Faster reconnect
      };
      
      ws.onclose = () => {
        console.log('WebSocket disconnected');
        socketRef.current = null;
        setIsConnected(false);
        
        // Clear heartbeat interval
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
        }
        
        // Attempt to reconnect
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket...');
          connectWebSocket();
        }, 1000); // Faster reconnect
      };
      
      return ws;
    };
    
    // Initial connection
    const ws = connectWebSocket();
    
    // Cleanup function
    return () => {
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        // Unsubscribe when component unmounts
        const unsubscribeMessage = {
          type: 'unsubscribe',
          channel: 'notifications'
        };
        
        try {
          socketRef.current.send(JSON.stringify(unsubscribeMessage));
          console.log('Unsubscribed from notifications channel');
        } catch (error) {
          console.error('Error unsubscribing from notifications channel:', error);
        }
        
        socketRef.current.close();
      }
    };
  }, [handleWebSocketMessage]);

  useEffect(() => {
    console.log('GlobalNotifications component mounted');

    fetchNotifications(true);

    const handleWebSocketNotification = (event: CustomEvent) => {
      console.log('Received custom notification event:', event.detail);
      fetchNotifications(true);
    };

    window.addEventListener('newNotification', handleWebSocketNotification as EventListener);

    const interval = setInterval(() => fetchNotifications(true), 5000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('newNotification', handleWebSocketNotification as EventListener);
    };
  }, [fetchNotifications]);

  const cleanNotificationMessage = (message: string): string => {
    // Remove IDs in parentheses at the end of the message
    return message.replace(/\s*\([^)]*\)$/, '');
  };

  const markAsRead = async (notificationId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/notifications/${notificationId}/read`, {}, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Optimistically update the UI
        setNotifications(prev => 
          prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
        );
        
        // Update unread count
        setUnreadCount(prev => Math.max(0, prev - 1));
        
        // Update cache
        if (notificationsCache.current) {
          notificationsCache.current.data = notificationsCache.current.data.map(
            n => n.id === notificationId ? { ...n, read: true } : n
          );
        }
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
      // Force refresh notifications if there was an error
      fetchNotifications(true);
    }
  };

  const removeNotification = async (notificationId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/notifications/delete`, {
        notificationId
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Optimistically update the UI
        setNotifications(prev => prev.filter(n => n.id !== notificationId));
        
        // Update unread count if needed
        const wasUnread = notifications.find(n => n.id === notificationId && !n.read);
        if (wasUnread) {
          setUnreadCount(prev => Math.max(0, prev - 1));
        }
        
        // Update cache
        if (notificationsCache.current) {
          notificationsCache.current.data = notificationsCache.current.data.filter(
            n => n.id !== notificationId
          );
        }
      }
    } catch (error) {
      console.error('Error deleting notification:', error);
      // Still update UI optimistically even on error
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
      
      const wasUnread = notifications.find(n => n.id === notificationId && !n.read);
      if (wasUnread) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    }
  };

  const clearAllNotificationsFromSender = async (senderId: number) => {
    try {
      console.log(`Clearing all notifications from sender ID: ${senderId}`);
      
      const response = await axios.post(`${BASE_URL}/api/notifications/clear-by-sender`, {
        senderId
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        const notificationsFromSender = notifications.filter(n => n.senderId === senderId && n.type === 'message');
        const unreadCount = notificationsFromSender.filter(n => !n.read).length;
        
        setNotifications(prev => prev.filter(n => !(n.senderId === senderId && n.type === 'message')));
        
        if (notificationsCache.current) {
          notificationsCache.current.data = notificationsCache.current.data.filter(
            n => !(n.senderId === senderId && n.type === 'message')
          );
        }
        
        if (unreadCount > 0) {
          setUnreadCount(prev => Math.max(0, prev - unreadCount));
        }
        
        console.log(`Cleared ${notificationsFromSender.length} notifications from sender ${senderId}`);
      }
    } catch (error) {
      console.error('Error clearing notifications by sender:', error);
      
      // Still update UI optimistically even on error
      const notificationsFromSender = notifications.filter(n => n.senderId === senderId && n.type === 'message');
      const unreadCount = notificationsFromSender.filter(n => !n.read).length;
      
      setNotifications(prev => prev.filter(n => !(n.senderId === senderId && n.type === 'message')));
      
      if (notificationsCache.current) {
        notificationsCache.current.data = notificationsCache.current.data.filter(
          n => !(n.senderId === senderId && n.type === 'message')
        );
      }
      
      if (unreadCount > 0) {
        setUnreadCount(prev => Math.max(0, prev - unreadCount));
      }
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read first for better UX
    if (!notification.read) {
      markAsRead(notification.id);
    }
    
    // Close dropdown
    setIsDropdownOpen(false);
    
    // Navigate based on notification type
    if (notification.type === 'group_join_request') {
      const match = notification.message.match(/group '(.+?)'/);
      if (match) {
        const groupName = match[1];
        router.push('/group');
        toast.success(`Navigated to groups to review the join request`);
      } else {
        router.push('/group');
      }
    } else if (notification.type === 'group_invitation') {
      router.push('/group');
      toast.success(`Navigated to groups to view your invitations`);
    } else if (notification.type === 'group_event') {
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);
      const eventIdMatch = notification.message.match(/eventId:(\d+)/);

      if (groupIdMatch) {
        const groupId = parseInt(groupIdMatch[1]);
        router.push(`/group/${groupId}/events`);
        toast.success('Navigated to group events');

        removeNotification(notification.id);
      } else {
        router.push('/group');
        toast.success('Navigated to groups');
      }
    } else if (notification.type === 'message') {
      if (notification.senderId) {
        try {
          clearAllNotificationsFromSender(notification.senderId);

          const chatUrl = `/chat?userId=${notification.senderId}`;
          console.log('Navigating to:', chatUrl);

          router.push(chatUrl);

          toast.success(`Opening chat with ${notification.sender}`);
        } catch (error) {
          console.error('Error navigating:', error);
          router.push('/chat');
        }
      } else {
        console.log('No sender ID found in notification');
        router.push('/chat');
      }
    } else if (notification.type === 'follow_request') {
      router.push('/profile');
    }
  };

  const handleViewEvent = (notification: Notification) => {
    const groupIdMatch = notification.message.match(/groupId:(\d+)/);

    if (groupIdMatch) {
      const groupId = parseInt(groupIdMatch[1]);
      markAsRead(notification.id);

      try {
        window.location.href = `/group?id=${groupId}`;
        toast.success('Navigating to group page');

        removeNotification(notification.id);
      } catch (error) {
        console.error('Navigation error:', error);
        router.push('/group');
        toast.error('Error navigating to group, redirected to groups page');
      }
    } else {
      console.error('Could not extract group ID from notification message:', notification.message);
      toast.error('Could not extract group information');
      router.push('/group');
    }
  };

  const handleAcceptRequest = async (notification: Notification) => {
    try {
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);

      if (!requestIdMatch || !groupIdMatch) {
        toast.error('Could not extract request information');
        return;
      }

      const requestId = parseInt(requestIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);

      const response = await axios.post(`${BASE_URL}/api/groups/requests/accept`, {
        requestId,
        groupId
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        await markAsRead(notification.id);
        toast.success('Join request accepted');

        removeNotification(notification.id);

        fetchNotifications();
      } else {
        toast.error(response.data.error || 'Failed to accept request');
      }
    } catch (error) {
      console.error('Error accepting request:', error);
      toast.error('Failed to accept request');
    }
  };

  const handleRejectRequest = async (notification: Notification) => {
    try {
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);

      if (!requestIdMatch || !groupIdMatch) {
        toast.error('Could not extract request information');
        return;
      }

      const requestId = parseInt(requestIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);

      const response = await axios.post(`${BASE_URL}/api/groups/requests/reject`, {
        requestId,
        groupId
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        await markAsRead(notification.id);
        toast.success('Join request rejected');

        removeNotification(notification.id);

        fetchNotifications();
      } else {
        toast.error(response.data.error || 'Failed to reject request');
      }
    } catch (error) {
      console.error('Error rejecting request:', error);
      toast.error('Failed to reject request');
    }
  };

  const handleAcceptInvitation = async (notification: Notification) => {
    try {
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);

      if (!invitationIdMatch || !groupIdMatch) {
        toast.error('Could not extract invitation information');
        return;
      }

      const invitationId = parseInt(invitationIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);

      const response = await axios.post(`${BASE_URL}/api/groups/invitations/respond`, {
        invitationId: invitationId,
        response: 'accept'
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        await markAsRead(notification.id);
        toast.success('Group invitation accepted');

        removeNotification(notification.id);

        fetchNotifications();
      } else {
        toast.error(response.data.error || 'Failed to accept invitation');
      }
    } catch (error) {
      console.error('Error accepting invitation:', error);
      toast.error('Failed to accept invitation');
    }
  };

  const handleRejectInvitation = async (notification: Notification) => {
    try {
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);

      if (!invitationIdMatch) {
        toast.error('Could not extract invitation information');
        return;
      }

      const invitationId = parseInt(invitationIdMatch[1]);

      const response = await axios.post(`${BASE_URL}/api/groups/invitations/respond`, {
        invitationId: invitationId,
        response: 'reject'
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        await markAsRead(notification.id);
        toast.success('Group invitation rejected');

        removeNotification(notification.id);

        fetchNotifications();
      } else {
        toast.error(response.data.error || 'Failed to reject invitation');
      }
    } catch (error) {
      console.error('Error rejecting invitation:', error);
      toast.error('Failed to reject invitation');
    }
  };

  const handleAcceptFollowRequest = async (notification: Notification) => {
    try {
      // Extract the follower ID from the notification message
      const followerIdMatch = notification.message.match(/followerId:(\d+)/);
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      
      if (!followerIdMatch && !requestIdMatch) {
        console.error('Could not extract follower information from message:', notification.message);
        toast.error('Could not process follow request');
        return;
      }
      
      const requestId = requestIdMatch ? parseInt(requestIdMatch[1]) : 0;
      const followerId = followerIdMatch ? parseInt(followerIdMatch[1]) : 0;
      
      console.log('Accepting follow request with:', { requestId, followerId });
      
      // Try different API endpoints based on what IDs we have
      let response;
      if (requestId) {
        // First try with requestId
        response = await axios.post(`${BASE_URL}/api/follow/accept`, {
          requestId
        }, {
          withCredentials: true
        });
      } else if (followerId) {
        // If no requestId, try with followerId
        response = await axios.post(`${BASE_URL}/api/follow/accept`, {
          followerId
        }, {
          withCredentials: true
        });
      } else {
        // If we have neither, try with the senderId from the notification
        response = await axios.post(`${BASE_URL}/api/follow/accept`, {
          followerId: notification.senderId
        }, {
          withCredentials: true
        });
      }
      
      if (response && response.data.success) {
        await markAsRead(notification.id);
        toast.success('Follow request accepted');
        
        // Remove this notification
        removeNotification(notification.id);
        
        // Refresh notifications
        fetchNotifications(true);
      } else {
        toast.error((response?.data?.error) || 'Failed to accept follow request');
      }
    } catch (error) {
      console.error('Error accepting follow request:', error);
      toast.error('Failed to accept follow request');
    }
  };
  
  const handleRejectFollowRequest = async (notification: Notification) => {
    try {
      // Extract the follower ID from the notification message
      const followerIdMatch = notification.message.match(/followerId:(\d+)/);
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      
      if (!followerIdMatch && !requestIdMatch) {
        console.error('Could not extract follower information from message:', notification.message);
        toast.error('Could not process follow request');
        return;
      }
      
      const requestId = requestIdMatch ? parseInt(requestIdMatch[1]) : 0;
      const followerId = followerIdMatch ? parseInt(followerIdMatch[1]) : 0;
      
      console.log('Rejecting follow request with:', { requestId, followerId });
      
      // Try different API endpoints based on what IDs we have
      let response;
      if (requestId) {
        // First try with requestId
        response = await axios.post(`${BASE_URL}/api/follow/reject`, {
          requestId
        }, {
          withCredentials: true
        });
      } else if (followerId) {
        // If no requestId, try with followerId
        response = await axios.post(`${BASE_URL}/api/follow/reject`, {
          followerId
        }, {
          withCredentials: true
        });
      } else {
        // If we have neither, try with the senderId from the notification
        response = await axios.post(`${BASE_URL}/api/follow/reject`, {
          followerId: notification.senderId
        }, {
          withCredentials: true
        });
      }
      
      if (response && response.data.success) {
        await markAsRead(notification.id);
        toast.success('Follow request rejected');
        
        // Remove this notification
        removeNotification(notification.id);
        
        // Refresh notifications
        fetchNotifications(true);
      } else {
        toast.error((response?.data?.error) || 'Failed to reject follow request');
      }
    } catch (error) {
      console.error('Error rejecting follow request:', error);
      toast.error('Failed to reject follow request');
    }
  };

  return (
    <Dropdown isOpen={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
      <DropdownTrigger>
        <Button 
          isIconOnly 
          variant="light" 
          className="relative"
          aria-label="Notifications"
        >
          <BellIcon className="h-6 w-6" />
          {unreadCount > 0 && (
            <Badge 
              color="danger" 
              size="sm"
              className="absolute -top-1 -right-1 rounded-full"
            >
              {unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownTrigger>
      <DropdownMenu 
        aria-label="Notifications" 
        className="w-80"
      >
        {notifications.length === 0 ? (
          <DropdownItem key="empty" className="text-center py-4">
            No notifications
          </DropdownItem>
        ) : (
          notifications.map(notification => (
            <DropdownItem
              key={notification.id}
              className={`py-3 ${!notification.read ? 'bg-blue-50' : ''}`}
              description={new Date(notification.createdAt).toLocaleString()}
              onPress={() => notification.type === 'message' ? handleNotificationClick(notification) : null}
            >
              <div className="flex flex-col gap-1">
                {notification.type === 'message' ? (
                  <div>
                    <p className="text-sm font-medium">{notification.sender} sent you a message:</p>
                    <p className="text-sm text-gray-700 mt-1">"{notification.message}"</p>
                  </div>
                ) : (
                  <p className="text-sm font-medium">{cleanNotificationMessage(notification.message)}</p>
                )}
                
                {notification.message.includes('requested to join your group') && !notification.read && (
                  <div className="flex gap-2 mt-2">
                    <Button 
                      size="sm" 
                      color="success" 
                      variant="flat"
                      onPress={() => handleAcceptRequest(notification)}
                    >
                      Accept
                    </Button>
                    <Button 
                      size="sm" 
                      color="danger" 
                      variant="flat"
                      onPress={() => handleRejectRequest(notification)}
                    >
                      Reject
                    </Button>
                  </div>
                )}
                
                {notification.message.includes('invited you to join the group') && !notification.read && (
                  <div className="flex gap-2 mt-2">
                    <Button 
                      size="sm" 
                      color="success" 
                      variant="flat"
                      onPress={() => handleAcceptInvitation(notification)}
                    >
                      Accept
                    </Button>
                    <Button 
                      size="sm" 
                      color="danger" 
                      variant="flat"
                      onPress={() => handleRejectInvitation(notification)}
                    >
                      Reject
                    </Button>
                  </div>
                )}
                
                {notification.type === 'group_event' && !notification.read && (
                  <div className="flex gap-2 mt-2">
                    <Button 
                      size="sm" 
                      color="primary" 
                      variant="flat"
                      onPress={() => handleViewEvent(notification)}
                    >
                      View Event
                    </Button>
                  </div>
                )}
                
                {(notification.message.includes('wants to follow you') || 
                  notification.message.includes('follow request') || 
                  notification.type === 'follow_request') && !notification.read && (
                  <div className="flex gap-2 mt-2">
                    <Button 
                      size="sm" 
                      color="success" 
                      variant="flat"
                      onPress={() => handleAcceptFollowRequest(notification)}
                    >
                      Accept
                    </Button>
                    <Button 
                      size="sm" 
                      color="danger" 
                      variant="flat"
                      onPress={() => handleRejectFollowRequest(notification)}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            </DropdownItem>
          ))
        )}
      </DropdownMenu>
    </Dropdown>
  );
}