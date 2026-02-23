'use client';

import { FC, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './profile.module.css';

interface Notification {
  id: string;
  type: 'like' | 'dislike' | 'comment' | 'follow_request' | 'follow_accepted' | 'group_invitation' | 'group_request';
  fromUser: string;
  toUser: string;
  postId?: string;
  commentId?: string;
  message: string;
  timestamp: number;
  isRead: boolean;
  avatar?: string;
  firstName?: string;
  lastName?: string;
  requestId?: number; // Added for follow requests
  groupId?: number; // Added for group requests
  groupName?: string; // Added for group requests
}

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
}

const NotificationsModal: FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  username,
}) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
      setupWebSocket();
      
      // Set up a periodic refresh while the modal is open
      const refreshInterval = setInterval(() => {
        fetchNotifications();
      }, 5000); // Refresh every 5 seconds
      
      return () => {
        clearInterval(refreshInterval);
        if (ws.current) {
          ws.current.close();
        }
      };
    }

    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, [isOpen, username]);

  useEffect(() => {
    const handleFollowRequestUpdate = () => {
      fetchNotifications();
    };

    window.addEventListener('followRequestUpdated', handleFollowRequestUpdate);

    return () => {
      window.removeEventListener('followRequestUpdated', handleFollowRequestUpdate);
    };
  }, []);

  const setupWebSocket = () => {
    ws.current = new WebSocket(`ws://localhost:8080/ws/profile?username=${username}`);

    ws.current.onmessage = (event) => {
      const notification = JSON.parse(event.data);
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
    };

    ws.current.onclose = () => {
      // Attempt to reconnect after a delay
      setTimeout(setupWebSocket, 3000);
    };
  };

  const fetchNotifications = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/notifications');
      if (response.ok) {
        const data = await response.json();
        setNotifications(data);
        setUnreadCount(data.filter((n: Notification) => !n.isRead).length);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleNotificationClick = async (notificationId: string) => {
    try {
      await fetch('/api/notifications/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });

      setNotifications(prev =>
        prev.map(n =>
          n.id === notificationId ? { ...n, isRead: true } : n
        )
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const handleAcceptFollowRequest = async (notification: Notification, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering the parent click handler
    
    try {
      // Extract requestId from notification message using regex
      const requestId = notification.requestId || 
                      extractRequestIdFromMessage(notification.message);
      
      if (!requestId) {
        console.error('No request ID found in notification');
        return;
      }
      
      const response = await fetch('http://localhost:8080/api/follow/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
        credentials: 'include'
      });
      
      if (response.ok) {
        // Mark notification as read
        await handleNotificationClick(notification.id);
        
        // Remove this notification from the list
        setNotifications(prev => prev.filter(n => n.id !== notification.id));
        
        // Optionally show a success message
        console.log(`Accepted follow request from ${notification.fromUser}`);
      } else {
        console.error('Failed to accept follow request');
      }
    } catch (error) {
      console.error('Error accepting follow request:', error);
    }
  };

  const handleDeclineFollowRequest = async (notification: Notification, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering the parent click handler
    
    try {
      // Extract requestId from notification message using regex
      const requestId = notification.requestId || 
                      extractRequestIdFromMessage(notification.message);
      
      if (!requestId) {
        console.error('No request ID found in notification');
        return;
      }
      
      const response = await fetch('http://localhost:8080/api/follow/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
        credentials: 'include'
      });
      
      if (response.ok) {
        // Mark notification as read
        await handleNotificationClick(notification.id);
        
        // Remove this notification from the list
        setNotifications(prev => prev.filter(n => n.id !== notification.id));
        
        // Optionally show a success message
        console.log(`Declined follow request from ${notification.fromUser}`);
      } else {
        console.error('Failed to decline follow request');
      }
    } catch (error) {
      console.error('Error declining follow request:', error);
    }
  };

  const handleAcceptGroupRequest = async (notification: Notification, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering the parent click handler
    
    try {
      // Extract groupId and requestId from notification message
      const { groupId, requestId } = extractGroupInfo(notification.message);
      
      if (!requestId || !groupId) {
        console.error('Could not extract request or group ID from notification');
        return;
      }
      
      // Use the correct API endpoint for accepting group join requests
      const response = await fetch('http://localhost:8080/api/groups/requests/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
        credentials: 'include'
      });
      
      if (response.ok) {
        // Mark notification as read
        await handleNotificationClick(notification.id);
        
        // Remove this notification from the list
        setNotifications(prev => prev.filter(n => n.id !== notification.id));
        
        // Optionally show a success message
        console.log(`Accepted join request for group`);
      } else {
        console.error('Failed to accept group join request');
      }
    } catch (error) {
      console.error('Error accepting group join request:', error);
    }
  };

  const handleDeclineGroupRequest = async (notification: Notification, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering the parent click handler
    
    try {
      // Extract groupId and requestId from notification message
      const { groupId, requestId } = extractGroupInfo(notification.message);
      
      if (!requestId || !groupId) {
        console.error('Could not extract request or group ID from notification');
        return;
      }
      
      // Use the correct API endpoint for rejecting group join requests
      const response = await fetch('http://localhost:8080/api/groups/requests/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
        credentials: 'include'
      });
      
      if (response.ok) {
        // Mark notification as read
        await handleNotificationClick(notification.id);
        
        // Remove this notification from the list
        setNotifications(prev => prev.filter(n => n.id !== notification.id));
        
        // Optionally show a success message
        console.log(`Rejected join request for group`);
      } else {
        console.error('Failed to reject group join request');
      }
    } catch (error) {
      console.error('Error rejecting group join request:', error);
    }
  };

  // Helper function to extract requestId from notification message
  const extractRequestIdFromMessage = (message: string): number => {
    // Extract requestId from message format: "username wants to follow you (requestId:123,followerId:456)"
    const requestIdMatch = message.match(/requestId:(\d+)/);
    if (requestIdMatch && requestIdMatch[1]) {
      return parseInt(requestIdMatch[1]);
    }
    
    // Extract followerId as fallback (since in our case, followerId is the same as requestId)
    const followerIdMatch = message.match(/followerId:(\d+)/);
    if (followerIdMatch && followerIdMatch[1]) {
      return parseInt(followerIdMatch[1]);
    }
    
    return 0;
  };

  // Helper function to extract groupId and requestId from notification message
  const extractGroupInfo = (message: string): { groupId: number, requestId: number } => {
    // Extract groupId and requestId from message format: "username has requested to join your group 'groupname' (requestId:123,groupId:456)"
    // or from format: "xx has invited you to join the group 'ddd' (invitationId:2,groupId:2)"
    const groupIdMatch = message.match(/groupId:(\d+)/);
    const requestIdMatch = message.match(/requestId:(\d+)/);
    const invitationIdMatch = message.match(/invitationId:(\d+)/);
    
    return {
      groupId: groupIdMatch && groupIdMatch[1] ? parseInt(groupIdMatch[1]) : 0,
      requestId: requestIdMatch && requestIdMatch[1] 
        ? parseInt(requestIdMatch[1]) 
        : invitationIdMatch && invitationIdMatch[1] 
          ? parseInt(invitationIdMatch[1]) 
          : 0
    };
  };

  // Helper function to clean notification message by removing the IDs in parentheses
  const cleanNotificationMessage = (message: string): string => {
    return message.replace(/\s*\([^)]*\)$/, '');
  };

  // Helper function to get notification message text
  const getNotificationMessage = (notification: Notification): string => {
    // For follow requests and other notifications, just use the message directly
    return cleanNotificationMessage(notification.message);
  };

  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h2>Notifications {unreadCount > 0 && `(${unreadCount})`}</h2>
          <button onClick={onClose} className={styles.closeButton}>
            ×
          </button>
        </div>
        <div className={styles.notificationsList}>
          {notifications.length === 0 ? (
            <p className={styles.noNotifications}>No notifications</p>
          ) : (
            notifications.map((notification) => (
              <div
                key={notification.id}
                className={`${styles.notificationItem} ${!notification.isRead ? styles.unread : ''}`}
                onClick={() => handleNotificationClick(notification.id)}
              >
                <div className={styles.userInfo}>
                  <Image
                    src={notification.avatar || '/default-avatar.png'}
                    alt={`${notification.fromUser}'s avatar`}
                    width={40}
                    height={40}
                    className={styles.avatar}
                  />
                  <div className={styles.userDetails}>
                    <span className={styles.notificationMessage}>
                      {getNotificationMessage(notification)}
                    </span>
                    <span className={styles.timestamp}>
                      {new Date(notification.timestamp).toLocaleString()}
                    </span>
                  </div>
                </div>
                {/* Check if this is a follow request or group join request notification */}
                {notification.type === 'follow_request' && (
                  <div className={styles.actionButtons}>
                    <button
                      onClick={(e) => handleAcceptFollowRequest(notification, e)}
                      className={styles.acceptButton}
                    >
                      Accept
                    </button>
                    <button
                      onClick={(e) => handleDeclineFollowRequest(notification, e)}
                      className={styles.rejectButton}
                    >
                      Reject
                    </button>
                  </div>
                )}
                {/* Add buttons for group join request notifications */}
                {notification.message.includes('requested to join your group') && (
                  <div className={styles.actionButtons}>
                    <button
                      onClick={(e) => handleAcceptGroupRequest(notification, e)}
                      className={styles.acceptButton}
                    >
                      Accept
                    </button>
                    <button
                      onClick={(e) => handleDeclineGroupRequest(notification, e)}
                      className={styles.rejectButton}
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationsModal;
