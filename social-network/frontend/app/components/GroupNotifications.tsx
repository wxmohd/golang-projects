'use client';

import { useState, useEffect } from 'react';
import { Badge, Button, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem } from "@nextui-org/react";
import { BellIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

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

export default function GroupNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const router = useRouter();

  useEffect(() => {
    fetchNotifications();
    
    // Set up event listener for WebSocket notifications
    const handleWebSocketNotification = (event: CustomEvent) => {
      fetchNotifications();
    };
    
    // Add event listener for WebSocket notifications
    window.addEventListener('newNotification', handleWebSocketNotification as EventListener);
    
    // Set up polling as a fallback
    const interval = setInterval(fetchNotifications, 30000);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('newNotification', handleWebSocketNotification as EventListener);
    };
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/notifications`, {
        withCredentials: true
      });
      
      if (response.data.success) {
        const allNotifications = response.data.notifications || [];
        setNotifications(allNotifications);
        
        // Count unread notifications
        const unread = allNotifications.filter((n: Notification) => !n.read).length;
        setUnreadCount(unread);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  // Function to clean notification messages by removing text inside brackets
  const cleanNotificationMessage = (message: string): string => {
    // Remove patterns like (variableName:value) or (variableName:value,anotherName:value)
    return message.replace(/\s*\([^)]*?\)/g, '');
  };

  const markAsRead = async (notificationId: number) => {
    try {
      await axios.post(`${BASE_URL}/api/notifications/read`, {
        notificationId
      }, {
        withCredentials: true
      });
      
      // Update local state
      setNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
      );
      
      // Update unread count
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  // Function to remove notification from UI after it's been handled
  const removeNotification = async (notificationId: number) => {
    try {
      // Call API to delete notification from database
      await axios.post(`${BASE_URL}/api/notifications/delete`, {
        notificationId
      }, {
        withCredentials: true
      });
      
      // Remove from local state
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
      
      // Update unread count if needed
      const wasUnread = notifications.find(n => n.id === notificationId && !n.read);
      if (wasUnread) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('Error deleting notification:', error);
      // Still remove from UI even if API call fails
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
      
      // Update unread count if needed
      const wasUnread = notifications.find(n => n.id === notificationId && !n.read);
      if (wasUnread) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    }
  };
  
  // Function to clear all notifications from a specific sender
  const clearAllNotificationsFromSender = async (senderId: number) => {
    try {
      console.log(`Clearing all notifications from sender ID: ${senderId}`);
      
      // Call API to clear all notifications from this sender
      await axios.post(`${BASE_URL}/api/notifications/clear-by-sender`, {
        senderId
      }, {
        withCredentials: true
      });
      
      // Filter out all notifications from this sender in the UI
      const notificationsFromSender = notifications.filter(n => n.senderId === senderId && n.type === 'message');
      const unreadCount = notificationsFromSender.filter(n => !n.read).length;
      
      // Update local state to remove these notifications
      setNotifications(prev => prev.filter(n => !(n.senderId === senderId && n.type === 'message')));
      
      // Update unread count
      if (unreadCount > 0) {
        setUnreadCount(prev => Math.max(0, prev - unreadCount));
      }
      
      console.log(`Cleared ${notificationsFromSender.length} notifications from sender ${senderId}`);
    } catch (error) {
      console.error('Error clearing notifications by sender:', error);
      
      // Even if the API call fails, still remove from UI for better UX
      const notificationsFromSender = notifications.filter(n => n.senderId === senderId && n.type === 'message');
      const unreadCount = notificationsFromSender.filter(n => !n.read).length;
      
      // Update local state
      setNotifications(prev => prev.filter(n => !(n.senderId === senderId && n.type === 'message')));
      
      // Update unread count
      if (unreadCount > 0) {
        setUnreadCount(prev => Math.max(0, prev - unreadCount));
      }
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read
    markAsRead(notification.id);
    
    // Handle different notification types
    if (notification.type === 'group_join_request') {
      // Extract group ID from the notification message if possible
      // This is a simple approach - a more robust solution would store the group ID in the notification
      const match = notification.message.match(/group '(.+?)'/);
      if (match) {
        const groupName = match[1];
        // Navigate to the group page
        router.push('/group');
        toast.success(`Navigated to groups to review the join request`);
      } else {
        router.push('/group');
      }
    } else if (notification.type === 'group_invitation') {
      router.push('/group');
      toast.success(`Navigated to groups to view your invitations`);
    } else if (notification.type === 'group_event') {
      // Extract group ID from notification if possible
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);
      const eventIdMatch = notification.message.match(/eventId:(\d+)/);
      
      if (groupIdMatch) {
        const groupId = parseInt(groupIdMatch[1]);
        router.push(`/group/${groupId}/events`);
        toast.success('Navigated to group events');
        
        // Remove notification after navigating to event
        removeNotification(notification.id);
      } else {
        router.push('/group');
        toast.success('Navigated to groups');
      }
    } else if (notification.type === 'message') {
      // Navigate to chat with the specific sender
      console.log('Message notification clicked:', notification);
      
      if (notification.senderId) {
        console.log('Sender ID found:', notification.senderId);
        
        try {
          // Clear ALL notifications from this sender
          clearAllNotificationsFromSender(notification.senderId);
          
          // Use URL query parameter approach instead of localStorage
          // This is more reliable for Next.js navigation
          const chatUrl = `/chat?userId=${notification.senderId}`;
          console.log('Navigating to:', chatUrl);
          
          // Navigate to chat page with query parameter
          router.push(chatUrl);
          
          toast.success(`Opening chat with ${notification.sender}`);
        } catch (error) {
          console.error('Error navigating:', error);
          // Fallback to general chat page
          router.push('/chat');
        }
      } else {
        console.log('No sender ID found in notification');
        // Fallback to general chat page if no sender ID
        router.push('/chat');
      }
    } else if (notification.type === 'follow_request') {
      router.push('/profile');
    }
  };

  const handleViewEvent = (notification: Notification) => {
    // Extract group ID from notification
    const groupIdMatch = notification.message.match(/groupId:(\d+)/);
    
    if (groupIdMatch) {
      const groupId = parseInt(groupIdMatch[1]);
      markAsRead(notification.id);
      
      // Log for debugging
      console.log(`Full notification message: "${notification.message}"`);
      console.log(`Attempting to navigate to group page with ID: ${groupId}`);
      
      try {
        // Use window.location.href for a full page reload to ensure the group is loaded
        // This is more reliable for this specific use case
        window.location.href = `/group?id=${groupId}`;
        toast.success('Navigating to group page');
        
        // Remove notification after viewing
        removeNotification(notification.id);
      } catch (error) {
        console.error('Navigation error:', error);
        // Fallback
        router.push('/group');
        toast.error('Error navigating to group, redirected to groups page');
      }
    } else {
      console.error('Could not extract group ID from notification message:', notification.message);
      toast.error('Could not extract group information');
      // Fallback to groups page
      router.push('/group');
    }
  };

  const handleAcceptRequest = async (notification: Notification) => {
    try {
      // Extract request ID and group ID from notification data
      // For this to work properly, we need to store the request ID and group ID in the notification
      // As a temporary solution, we'll parse it from the message
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);
      
      if (!requestIdMatch || !groupIdMatch) {
        toast.error('Could not extract request information');
        return;
      }
      
      const requestId = parseInt(requestIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);
      
      // Call the API to accept the request
      const response = await axios.post(`${BASE_URL}/api/groups/requests/accept`, {
        requestId,
        groupId
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Mark notification as read
        await markAsRead(notification.id);
        toast.success('Join request accepted');
        
        // Remove notification after accepting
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
      // Extract request ID and group ID from notification data
      const requestIdMatch = notification.message.match(/requestId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);
      
      if (!requestIdMatch || !groupIdMatch) {
        toast.error('Could not extract request information');
        return;
      }
      
      const requestId = parseInt(requestIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);
      
      // Call the API to reject the request
      const response = await axios.post(`${BASE_URL}/api/groups/requests/reject`, {
        requestId,
        groupId
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Mark notification as read
        await markAsRead(notification.id);
        toast.success('Join request rejected');
        
        // Remove notification after rejecting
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
      // Extract invitation ID and group ID from notification data
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);
      const groupIdMatch = notification.message.match(/groupId:(\d+)/);
      
      if (!invitationIdMatch || !groupIdMatch) {
        toast.error('Could not extract invitation information');
        return;
      }
      
      const invitationId = parseInt(invitationIdMatch[1]);
      const groupId = parseInt(groupIdMatch[1]);
      
      // Call the API to accept the invitation
      const response = await axios.post(`${BASE_URL}/api/groups/invitations/respond`, {
        invitationId: invitationId,
        response: 'accept'
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Mark notification as read
        await markAsRead(notification.id);
        toast.success('Group invitation accepted');
        
        // Remove notification after accepting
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
      // Extract invitation ID from notification data
      const invitationIdMatch = notification.message.match(/invitationId:(\d+)/);
      
      if (!invitationIdMatch) {
        toast.error('Could not extract invitation information');
        return;
      }
      
      const invitationId = parseInt(invitationIdMatch[1]);
      
      // Call the API to reject the invitation
      const response = await axios.post(`${BASE_URL}/api/groups/invitations/respond`, {
        invitationId: invitationId,
        response: 'reject'
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Mark notification as read
        await markAsRead(notification.id);
        toast.success('Group invitation rejected');
        
        // Remove notification after rejecting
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

  return (
    <Dropdown>
      <DropdownTrigger>
        <Button 
          isIconOnly 
          variant="light" 
          aria-label="Notifications"
          className="relative"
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
                
                {notification.type === 'group_join_request' && !notification.read && (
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
                
                {notification.type === 'group_invitation' && !notification.read && (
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
              </div>
            </DropdownItem>
          ))
        )}
      </DropdownMenu>
    </Dropdown>
  );
}
