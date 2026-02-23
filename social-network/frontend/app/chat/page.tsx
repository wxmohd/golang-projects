'use client';

import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { useUnreadMessages } from '@/contexts/UnreadMessagesContext';
import { addToViewedChats, hasViewedChat } from '@/utils/viewedChats';
import { clearUnreadMessages } from '@/utils/unreadMessageManager';
import { useActiveChat } from '@/contexts/ActiveChatContext';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import LogoutButton from '../components/LogoutButton';

import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChevronLeft, ChevronRight, Send, Smile, Search, MoreVertical, UserPlus, BellOff, Settings, Moon, Sun, Info } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';
import { format, isToday, isYesterday } from 'date-fns';
import { toast } from 'react-hot-toast';

// Configure axios defaults
axios.defaults.withCredentials = true;
axios.defaults.headers.common['Content-Type'] = 'application/json';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

const MESSAGE_CHAR_LIMIT = 3000;

// Helper function to get full avatar URL
const getAvatarUrl = (avatarPath: string | undefined) => {
  if (!avatarPath) return null;
  if (avatarPath === '') return null;
  
  // If it's already a full URL, return as is
  if (avatarPath.startsWith('http')) return avatarPath;
  
  // Extract just the filename from the path
  const filename = avatarPath.split('/').pop();
  
  // Always construct URL with uploads/avatars path
  const fullUrl = `${BASE_URL}/uploads/avatars/${filename}`;
  console.log('Avatar path:', avatarPath);
  console.log('Constructed URL:', fullUrl);
  return fullUrl;
};

// Types
interface User {
  userId: number;
  nickName: string;
  dateOfBirth: string;
  gender: string;
  firstName: string;
  lastName: string;
  email: string;
  avatar?: string;  // URL to user's avatar image
  aboutMe?: string;
  status: string;  // 'online' | 'offline'
  lastMessageTimestamp?: string | null;
  profileVisibility: string;
}

interface Message {
  id: number;
  senderId: number;
  receiverId: number;
  content: string;
  createdAt: string;
  senderName: string;
}

// Chat Page Component
export default function ChatPage() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [error, setError] = useState('');
  const [canMessage, setCanMessage] = useState(true);
  const [lastStatusUpdate, setLastStatusUpdate] = useState<number>(Date.now());
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showUserInfo, setShowUserInfo] = useState(false);
  const [activeTab, setActiveTab] = useState('all');
  // Attachment menu state removed
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Use the global contexts
  const { unreadMessages } = useUnreadMessages();
  const { setActiveChatUserId } = useActiveChat();
  // Removed typing functionality

  const onEmojiSelect = (emojiData: any) => {
    setNewMessage(prev => prev + emojiData.emoji);
    setShowEmojiPicker(false);
  };

  const formatMessageTime = (dateString: string) => {
    const date = new Date(dateString);
    if (isToday(date)) {
      return format(date, 'HH:mm');
    } else if (isYesterday(date)) {
      return 'Yesterday';
    } else {
      return format(date, 'dd/MM/yyyy');
    }
  };

  // Sort and filter users based on chat history and search criteria
  const filteredUsers = users
    .filter(user => {
      // Filter by search query
      if (searchQuery && !user.nickName.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      
      // Filter by active tab
      if (activeTab === 'online' && user.status !== 'online') {
        return false;
      }
      if (activeTab === 'unread') {
        // For unread tab, exclude users with no unread messages
        // Also exclude users whose chats have been viewed
        if (!unreadMessages[user.userId] || hasViewedChat(user.userId)) {
          return false;
        }
      }
      
      return true;
    })
    .sort((a, b) => {
      // First sort by whether they have chat history (lastMessageTimestamp)
      const aHasHistory = a.lastMessageTimestamp && a.lastMessageTimestamp !== '' && a.lastMessageTimestamp !== null;
      const bHasHistory = b.lastMessageTimestamp && b.lastMessageTimestamp !== '' && b.lastMessageTimestamp !== null;
      
      if (aHasHistory && !bHasHistory) return -1; // a comes first
      if (!aHasHistory && bHasHistory) return 1;  // b comes first
      
      // If both have chat history, sort by most recent message
      if (aHasHistory && bHasHistory) {
        try {
          const aTime = new Date(a.lastMessageTimestamp!).getTime();
          const bTime = new Date(b.lastMessageTimestamp!).getTime();
          return bTime - aTime; // Most recent first
        } catch (error) {
          console.error('Error comparing timestamps:', error);
          // Fallback to alphabetical if date parsing fails
          return a.nickName.localeCompare(b.nickName);
        }
      }
      
      // If neither has chat history, sort alphabetically by nickname
      return a.nickName.localeCompare(b.nickName);
    });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };


  const toggleDarkMode = () => {
    setIsDarkMode(!isDarkMode);
    document.documentElement.classList.toggle('dark');
  };

  // Online status is now handled by the OnlineStatusManager component

  // Listen for follow status updates from WebSocketContext
  useEffect(() => {
    const handleFollowStatusUpdate = async (event: CustomEvent) => {
      console.log('Follow status update received in chat page:', event.detail);
      const data = event.detail;
      
      if (!currentUserId) {
        console.log('Current user ID not set, ignoring follow event');
        return;
      }
      
      // Extract follow event details - ensure we handle both possible data structures
      const followerUserId = typeof data.content?.followerUserId !== 'undefined' ? 
        Number(data.content.followerUserId) : 
        typeof data.followerUserId !== 'undefined' ? Number(data.followerUserId) : 0;
        
      const targetUserId = typeof data.content?.targetUserId !== 'undefined' ? 
        Number(data.content.targetUserId) : 
        typeof data.targetUserId !== 'undefined' ? Number(data.targetUserId) : 0;
        
      const status = data.content?.status || data.status || 'accepted';
      const followerUsername = data.content?.followerUsername || data.followerUsername || '';
      const targetUsername = data.content?.targetUsername || data.targetUsername || '';
      
      console.log(`Follow event details: follower=${followerUserId}, target=${targetUserId}, status=${status}`);
      console.log(`Current user ID: ${currentUserId}`);
      
      // SUPER FAST PATH: Store this event in sessionStorage for immediate access by other components
      try {
        const storedEvents = JSON.parse(sessionStorage.getItem('recentFollowEvents') || '[]');
        storedEvents.push({
          ...data,
          timestamp: Date.now()
        });
        const recentEvents = storedEvents.slice(-10); // Keep only the last 10 events
        sessionStorage.setItem('recentFollowEvents', JSON.stringify(recentEvents));
      } catch (err) {
        console.error('Error saving to sessionStorage:', err);
      }
      
      // If current user is involved in the follow relationship (either as follower or target)
      if (currentUserId === followerUserId || currentUserId === targetUserId) {
        // Determine which user to add/update in the chat list
        const otherUserId = currentUserId === followerUserId ? targetUserId : followerUserId;
        
        if (status === 'accepted' || status === 'pending') {
          console.log(`Follow event accepted/pending: Adding/updating user ${otherUserId} in chat list`);
          
          // OPTIMISTIC UPDATE: Add the user to the list immediately if we have basic info
          // Handle both cases: when current user follows someone else AND when someone else follows current user
          const username = currentUserId === followerUserId ? targetUsername : followerUsername;
          const userId = otherUserId;
          
          // Check if this user is already in our list
          const existingUser = users.find(u => u.userId === userId);
          if (!existingUser && username) {
            console.log(`IMMEDIATE: Adding user ${userId} (${username}) to chat list`);
            const optimisticUser: User = {
              userId: userId,
              nickName: username,
              firstName: '',
              lastName: '',
              email: '',
              dateOfBirth: '',
              gender: '',
              avatar: '',  // Will be updated when we fetch full details
              status: 'unknown',
              profileVisibility: 'public',
              lastMessageTimestamp: null
            };
            
            // Add to the user list immediately - with high priority
            setUsers(prevUsers => [
              ...prevUsers.filter(u => u.userId !== userId),
              optimisticUser
            ]);
          }
          
          // Immediately try to fetch user details without waiting
          // Use a microtask to ensure this runs as soon as possible
          Promise.resolve().then(async () => {
            try {
              console.log(`HIGH PRIORITY: Fetching details for user ${otherUserId}...`);
              await fetchUserDetails(otherUserId);
              console.log(`User ${otherUserId} details fetched and added to chat list`);
              requestUserStatus([otherUserId]);
            } catch (error) {
              console.error(`Error fetching user details: ${error}`);
            }
          });
          
          // Also refresh the full user list after a short delay to ensure backend consistency
          // Use a shorter delay for faster updates
          setTimeout(() => {
            console.log('Refreshing full user list after follow event');
            fetchUsers();
          }, 300);
        } 
        else if (status === 'none' || status === 'declined' || status === 'removed') {
          console.log(`Follow event none/declined/removed: Handling unfollow for user ${otherUserId}`);
          
          // If current user is the one who unfollowed the other user
          if (currentUserId === followerUserId) {
            console.log(`Current user unfollowed ${otherUserId}, removing from chat list`);
            // Remove the user from the list immediately
            setUsers(prevUsers => prevUsers.filter(user => user.userId !== otherUserId));
            
            // If the unfollowed user was the selected user, clear the selection
            if (selectedUser && selectedUser.userId === otherUserId) {
              setSelectedUser(null);
              setMessages([]);
            }
            
            // Also refresh the full user list after a short delay
            setTimeout(() => {
              fetchUsers();
            }, 300);
          }
        }
      } else {
        // Even if current user is not directly involved, refresh the list
        // as this could be a follow event that affects the current user indirectly
        console.log('Follow event not directly involving current user, refreshing list anyway');
        fetchUsers();
      }
    };
    
    // Create a stable event handler function that won't change between renders
    // Use a high-priority approach to ensure immediate processing
    const eventHandler = (event: Event) => {
      // Use queueMicrotask for highest priority execution
      queueMicrotask(() => {
        handleFollowStatusUpdate(event as CustomEvent);
      });
    };
    
    // Add event listener for follow status updates
    window.addEventListener('followStatusUpdate', eventHandler);
    
    // Clean up event listener on unmount
    return () => {
      window.removeEventListener('followStatusUpdate', eventHandler);
    };
  }, [currentUserId, selectedUser, users]);
  
  // Add a separate effect to handle general notifications that might affect the user list
  useEffect(() => {
    const handleGeneralNotification = (event: CustomEvent) => {
      const data = event.detail;
      
      // If this is a follow notification, handle it specially
      if (data && data.type === 'follow') {
        console.log('Follow notification received:', data);
        
        // Extract the follow data
        const followData = data.data || data;
        if (!followData || !currentUserId) {
          console.log('Invalid follow data or no current user ID');
          fetchUsers(); // Fallback to refresh
          return;
        }
        
        // Extract user IDs from the notification
        const followerUserId = typeof followData.content?.followerUserId !== 'undefined' ? 
          Number(followData.content.followerUserId) : 
          typeof followData.followerUserId !== 'undefined' ? Number(followData.followerUserId) : 0;
          
        const targetUserId = typeof followData.content?.targetUserId !== 'undefined' ? 
          Number(followData.content.targetUserId) : 
          typeof followData.targetUserId !== 'undefined' ? Number(followData.targetUserId) : 0;
          
        console.log(`Follow notification details: follower=${followerUserId}, target=${targetUserId}`);
        
        // If this notification involves the current user, fetch the other user's details
        if (currentUserId === followerUserId || currentUserId === targetUserId) {
          const otherUserId = currentUserId === followerUserId ? targetUserId : followerUserId;
          console.log(`Follow notification involves current user, fetching details for user ${otherUserId}`);
          
          // Immediately fetch the user details
          fetchUserDetails(otherUserId).then(() => {
            console.log(`User ${otherUserId} details fetched from notification handler`);
          });
        }
      }
      // For any notification that might affect the user list, refresh it
      else if (data && data.type === 'notification_refresh') {
        console.log('Received notification_refresh, refreshing user list...');
        fetchUsers();
      }
    };
    
    // Create a stable event handler
    const eventHandler = (event: Event) => {
      handleGeneralNotification(event as CustomEvent);
    };
    
    window.addEventListener('notification', eventHandler);
    
    return () => {
      window.removeEventListener('notification', eventHandler);
    };
  }, [currentUserId]);
  
  // Add a listener for immediate user list refresh events
  useEffect(() => {
    const handleImmediateRefresh = async (event: Event) => {
      const customEvent = event as CustomEvent;
      console.log('Immediate user list refresh event received:', customEvent.detail);
      
      if (!currentUserId) return;
      
      // Extract the follow data
      const data = customEvent.detail;
      
      // Extract user IDs from the event
      const followerUserId = typeof data.content?.followerUserId !== 'undefined' ? 
        Number(data.content.followerUserId) : 
        typeof data.followerUserId !== 'undefined' ? Number(data.followerUserId) : 0;
        
      const targetUserId = typeof data.content?.targetUserId !== 'undefined' ? 
        Number(data.content.targetUserId) : 
        typeof data.targetUserId !== 'undefined' ? Number(data.targetUserId) : 0;
      
      // Determine which user to add to the list
      const otherUserId = currentUserId === followerUserId ? targetUserId : followerUserId;
      
      // Check if we already have this user in the list
      const existingUser = users.find(u => u.userId === otherUserId);
      if (existingUser) {
        console.log(`User ${otherUserId} already in list, no need to add`);
        return;
      }
      
      // Try to get user info from sessionStorage first for immediate display
      try {
        const storedEvents = JSON.parse(sessionStorage.getItem('recentFollowEvents') || '[]');
        const relevantEvent = storedEvents.find((e: any) => {
          const eFollowerId = Number(e.content?.followerUserId);
          const eTargetId = Number(e.content?.targetUserId);
          return (eFollowerId === followerUserId && eTargetId === targetUserId) ||
                 (eFollowerId === targetUserId && eTargetId === followerUserId);
        });
        
        if (relevantEvent) {
          console.log('Found relevant follow event in sessionStorage:', relevantEvent);
          
          // Extract username based on which user we need to add
          const username = currentUserId === followerUserId ? 
            relevantEvent.content.targetUsername : 
            relevantEvent.content.followerUsername;
          
          if (username) {
            console.log(`Adding user ${otherUserId} (${username}) immediately from stored event`);
            
            // Create a temporary user object for immediate display
            const tempUser: User = {
              userId: otherUserId,
              nickName: username,
              firstName: '',
              lastName: '',
              email: '',
              dateOfBirth: '',
              gender: '',
              avatar: '',
              status: 'unknown',
              profileVisibility: 'public',
              lastMessageTimestamp: null
            };
            
            // Add to the user list immediately
            setUsers(prevUsers => [
              ...prevUsers.filter(u => u.userId !== otherUserId),
              tempUser
            ]);
            
            // Fetch full details in the background
            fetchUserDetails(otherUserId);
            return;
          }
        }
      } catch (err) {
        console.error('Error accessing sessionStorage:', err);
      }
      
      // If we couldn't get data from sessionStorage, fetch directly
      console.log(`Fetching user ${otherUserId} details immediately`);
      await fetchUserDetails(otherUserId);
    };
    
    // Create a stable event handler
    const eventHandler = (event: Event) => {
      handleImmediateRefresh(event);
    };
    
    window.addEventListener('immediateUserListRefresh', eventHandler);
    
    return () => {
      window.removeEventListener('immediateUserListRefresh', eventHandler);
    };
  }, [currentUserId, users]);
  
  // Add a dedicated effect to periodically refresh the user list to catch any missed updates
  useEffect(() => {
    // Initial fetch
    fetchUsers();
    
    // Set up a refresh interval (every 30 seconds)
    const refreshInterval = setInterval(() => {
      console.log('Periodic user list refresh');
      fetchUsers();
    }, 30000);
    
    return () => clearInterval(refreshInterval);
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          setCurrentUserId(response.data.userId);
          fetchUsers();
          // Online status is now handled by the OnlineStatusManager component
        } else {
          router.push('/login');
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        router.push('/login');
      }
    };
    
    checkAuth();
    // Online status events are now handled by the OnlineStatusManager component
  }, [router]);

  useEffect(() => {
    if (currentUserId) {
      // Initialize WebSocket connection
      const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws';
      const ws = new WebSocket(wsUrl);
      
      ws.onopen = () => {
        console.log('WebSocket Connected');
        // Request initial user list on connection
        ws.send(JSON.stringify({ type: 'getUserList' }));
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WebSocket message received:', data);
        
        if (data.type === 'error') {
          setError(data.content);
          return;
        }
        
        // If this is a chat message and we're already chatting with this user,
        // clear any notifications from them
        if (data.type === 'chat' && selectedUser && data.senderId === selectedUser.userId) {
          console.log('Received message from current chat partner, clearing notifications');
          // Clear notifications for this user in the global context
          clearUnreadMessages(data.senderId);
          
          // Also clear unread messages in the global context
          // This is important to ensure the badge doesn't show when in chat
          setTimeout(() => {
            clearUnreadMessages(data.senderId);
          }, 50);
        }
        
        // Handle follow events to update user list immediately
        if (data.type === 'follow') {
          console.log('Follow event received:', data);
          const followerUserId = data.content.followerUserId;
          const followerUsername = data.content.followerUsername;
          const targetUserId = data.content.targetUserId;
          const targetUsername = data.content.targetUsername;
          const status = data.content.status; // Follow relationship status
          
          // Get the status of the other user from the follow event
          // This is crucial for immediately showing the correct status
          const otherUserStatus = data.content.otherUserStatus || 'online';
          
          console.log(`Follow event: ${status} between ${followerUserId} and ${targetUserId}`);
          
          // If current user is involved in the follow relationship (either as follower or target)
          if (currentUserId === followerUserId || currentUserId === targetUserId) {
            if (status === 'accepted' || status === 'pending') {
              // This is a follow event - add or update the other user in our list
              const otherUserId = currentUserId === followerUserId ? targetUserId : followerUserId;
              
              console.log(`Follow event detected. Adding/updating user ${otherUserId} in chat list`);
              
              // Check if this user is already in our list
              const userExists = users.some(user => user.userId === otherUserId);
              
              if (!userExists) {
                // If the user doesn't exist in our list, fetch their details and add them
                console.log(`User ${otherUserId} not in list yet, fetching details...`);
                
                // For the follow case, we already know the user's status from the follow event
                // So we'll set it directly when adding the user
                // If the status isn't provided, assume 'online' since they must be online to accept the follow
                const initialStatus = data.content.otherUserStatus || 'online';
                console.log(`Setting initial status for user ${otherUserId} to ${initialStatus}`);
                
                // Fetch user details and immediately set their status
                axios.get(`${BASE_URL}/api/userlist`, {
                  withCredentials: true
                }).then(response => {
                  if (response.data && response.data.users) {
                    // Find the specific user in the list
                    const user = response.data.users.find((u: User) => u.userId === otherUserId);
                    
                    if (user) {
                      console.log(`Found user in API response:`, user);
                      
                      const newUser = {
                        ...user,
                        status: initialStatus, // Use status from follow event
                        lastMessageTimestamp: null // Default to no messages
                      };
                      
                      // Add the new user to the list with the correct status
                      setUsers(prevUsers => {
                        // Make sure we don't add duplicates
                        if (prevUsers.some(u => u.userId === newUser.userId)) {
                          return prevUsers;
                        }
                        console.log(`Adding new user to list with status ${initialStatus}:`, newUser);
                        return [...prevUsers, newUser];
                      });
                      
                      // Also fetch last message timestamp for this user
                      // We'll use the existing function in fetchUserDetails that already handles this
                    }
                  }
                }).catch(error => {
                  console.error(`Error fetching user details for ${otherUserId}:`, error);
                });
              } else {
                // If the user already exists, update their status directly from the follow event
                // The follow event should include the status of the other user
                // If not, we'll set it to 'online' since they must be online to accept the follow
                const newStatus = data.content.otherUserStatus || 'online';
                console.log(`Updating existing user ${otherUserId} status to ${newStatus}`);
                
                setUsers(prevUsers => {
                  return prevUsers.map(user => {
                    if (user.userId === otherUserId) {
                      console.log(`User ${user.nickName} (ID: ${otherUserId}) status updated from ${user.status} to ${newStatus}`);
                      return { ...user, status: newStatus };
                    }
                    return user;
                  });
                });
              }
            } else if (status === 'none') {
              // This is an unfollow event
              const otherUserId = currentUserId === followerUserId ? targetUserId : followerUserId;
              
              // If current user is the one who unfollowed the other user, remove that user from the list
              if (currentUserId === followerUserId) {
                // Remove the unfollowed user from the list
                setUsers(prevUsers => prevUsers.filter(user => user.userId !== otherUserId));
                
                // If the unfollowed user was the selected user, clear the selection
                if (selectedUser && selectedUser.userId === otherUserId) {
                  setSelectedUser(null);
                  setMessages([]);
                }
              } else {
                // The current user was unfollowed by someone else
                // Update the user list to reflect this change
                fetchUsers();
              }
            }
          } else {
            // If current user is not directly involved, still update statuses for all users
            // This ensures all clients have the latest follow relationship info
            
            // Request status updates for all users in our list
            // This will automatically remove users we can no longer message
            if (users.length > 0) {
              const userIds = users.map(user => user.userId);
              requestUserStatus(userIds);
            }
          }
        }

        if (data.type === 'status') {
          const now = Date.now();
          // Only update if it's been more than 100ms since last update
          if (now - lastStatusUpdate > 100) {
            setLastStatusUpdate(now);
            setUsers(prevUsers => {
              const updatedUsers = prevUsers.map(user => {
                if (user.userId === parseInt(data.content.userID)) {
                  return { ...user, status: data.content.status };
                }
                return user;
              });
              return updatedUsers;
            });
          }
          return;
        }

        if (data.type === 'userList') {
          // Update users when receiving the list with their actual status from backend
          setUsers(prevUsers => {
            return prevUsers.map(user => {
              const foundUser = data.content.find((u: any) => parseInt(u.userID) === user.userId);
              if (foundUser) {
                console.log(`User ${user.nickName} (ID: ${user.userId}) status from WebSocket: ${foundUser.status}`);
                return {
                  ...user,
                  status: foundUser.status || 'offline' // Use the actual status from backend
                };
              }
              return user;
            });
          });
          return;
        }
        
        // Handle specific user status updates
        if (data.type === 'userStatus') {
          console.log('User status update received:', data);
          const userStatus = data.content.userStatus || {};
          
          // Log the received statuses for debugging
          Object.entries(userStatus).forEach(([userId, status]) => {
            console.log(`Received status update for user ${userId}: ${status}`);
          });
          
          // Update the status of specific users and filter out users with 'none' status
          setUsers(prevUsers => {
            // First update all statuses
            const updatedUsers = prevUsers.map(user => {
              const userId = user.userId.toString();
              if (userStatus[userId]) {
                console.log(`Updating user ${user.nickName} (ID: ${userId}) status from ${user.status} to ${userStatus[userId]}`);
                return {
                  ...user,
                  status: userStatus[userId]
                };
              }
              return user;
            });
            
            // Then filter out users with 'none' status (no follow relationship)
            return updatedUsers.filter(user => user.status !== 'none');
          });
          
          // If the selected user has a 'none' status, clear the selection
          if (selectedUser && userStatus[selectedUser.userId.toString()] === 'none') {
            setSelectedUser(null);
            setMessages([]);
          }
          
          return;
        }
        
        if (data.type === 'chat') {
          console.log('Chat message received. Current user:', currentUserId);
          const timestamp = data.createdAt;
          
          // Always update lastMessageTimestamp for both sender and receiver
          // This ensures the user list sorting stays current
          if (data.senderId !== currentUserId) {
            // Update timestamp for the sender (the other person)
            // Update the user's last message timestamp
            setUsers(prevUsers => {
              return prevUsers.map(user => {
                if (user.userId === data.senderId) {
                  return { ...user, lastMessageTimestamp: timestamp };
                }
                return user;
              });
            });
          }
          if (data.receiverId !== currentUserId) {
            // Update timestamp for the receiver (the other person)
            // Update the user's last message timestamp
            setUsers(prevUsers => {
              return prevUsers.map(user => {
                if (user.userId === data.receiverId) {
                  return { ...user, lastMessageTimestamp: timestamp };
                }
                return user;
              });
            });
          }
          
          // If message is for the current chat
          if (selectedUser && (
            (data.senderId === currentUserId && data.receiverId === selectedUser.userId) ||
            (data.senderId === selectedUser.userId && data.receiverId === currentUserId)
          )) {
            console.log('Adding message to current chat:', data);
            setMessages(prev => [...prev, data]);
            setError(''); // Clear any previous errors
          } 
          // If message is from someone else, the global unread counter is already handled in WebSocketContext
          // No need to handle it here
        // Typing functionality completely removed
      }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        // When WebSocket closes, mark user as offline
        setUsers(prevUsers => prevUsers.map(user => {
          if (user.userId === currentUserId) {
            return { ...user, status: 'offline' };
          }
          return user;
        }));
      };

      setSocket(ws);

      // Send a heartbeat every 30 seconds to keep the connection alive
      const heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);

      return () => {
        clearInterval(heartbeatInterval);
        if (ws.readyState === WebSocket.OPEN) {
          // Send offline status before closing
          ws.send(JSON.stringify({ 
            type: 'status',
            content: {
              userID: currentUserId,
              status: 'offline'
            }
          }));
          ws.close();
        }
      };
    }
  }, [currentUserId, selectedUser]);

  const fetchUsers = async () => {
    try {
      console.log('Fetching users list with timestamp:', Date.now());
      // Add a cache-busting parameter to ensure we get fresh data
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        params: { 
          followOnly: true,
          includeAll: true, // Try to include all follow relationships
          _t: Date.now() // Cache-busting parameter to prevent caching
        },
        withCredentials: true
      });
      
      if (response.data && response.data.users) {
        console.log('Received users data:', response.data.users);
        
        // Create a map of existing users by ID for quick lookup
        const existingUsersMap = new Map<number, User>();
        users.forEach((user: User) => {
          existingUsersMap.set(user.userId, user);
        });
        
        // Process the new users list, always using the latest status from API
        const processedUsers = response.data.users.map((user: User) => {
          const existingUser = existingUsersMap.get(user.userId);
          return {
            ...user,
            // Always use the status from API or default to offline
            status: user.status || 'offline',
            // Keep existing timestamp if available
            lastMessageTimestamp: existingUser ? existingUser.lastMessageTimestamp : null
          };
        });
        
        console.log('Processed users with preserved status:', processedUsers);
        
        // Update the users state with the processed users
        setUsers(processedUsers);
        
        // Fetch last message timestamps for each user
        await fetchLastMessageTimestamps(processedUsers);
        
        // Request status updates for all users
        const userIds = processedUsers.map((user: User) => user.userId);
        if (userIds.length > 0) {
          requestUserStatus(userIds);
        }
      }
    } catch (err) {
      console.error('Error fetching users:', err);
      toast.error('Failed to fetch users');
      
      // If the main fetch fails, try a direct approach to get follow relationships
      try {
        console.log('Attempting to fetch follow relationships directly');
        const followResponse = await axios.get(`${BASE_URL}/api/follow/list`, {
          withCredentials: true
        });
        
        if (followResponse.data && (followResponse.data.followers || followResponse.data.following)) {
          console.log('Received follow relationships:', followResponse.data);
          
          // Process followers and following
          const newUsers: User[] = [];
          const existingUserIds = new Set(users.map(u => u.userId));
          
          // Add followers
          if (followResponse.data.followers) {
            for (const follower of followResponse.data.followers) {
              if (!existingUserIds.has(follower.userId)) {
                newUsers.push({
                  userId: follower.userId,
                  nickName: follower.username || `User ${follower.userId}`,
                  firstName: follower.firstName || '',
                  lastName: follower.lastName || '',
                  email: '',
                  dateOfBirth: '',
                  gender: '',
                  avatar: follower.avatar || '',
                  status: 'unknown',
                  profileVisibility: 'public',
                  lastMessageTimestamp: null
                });
                existingUserIds.add(follower.userId);
              }
            }
          }
          
          // Add following
          if (followResponse.data.following) {
            for (const following of followResponse.data.following) {
              if (!existingUserIds.has(following.userId)) {
                newUsers.push({
                  userId: following.userId,
                  nickName: following.username || `User ${following.userId}`,
                  firstName: following.firstName || '',
                  lastName: following.lastName || '',
                  email: '',
                  dateOfBirth: '',
                  gender: '',
                  avatar: following.avatar || '',
                  status: 'unknown',
                  profileVisibility: 'public',
                  lastMessageTimestamp: null
                });
              }
            }
          }
          
          if (newUsers.length > 0) {
            console.log(`Adding ${newUsers.length} users from follow relationships`);
            setUsers(prevUsers => [...prevUsers, ...newUsers]);
            
            // Request status for new users
            const newUserIds = newUsers.map(u => u.userId);
            requestUserStatus(newUserIds);
          }
        }
      } catch (followErr) {
        console.error('Error fetching follow relationships:', followErr);
      }
    }
  };

  // Helper function to request user status via WebSocket
  const requestUserStatus = (userIds: number[]) => {
    if (!userIds || userIds.length === 0) return;
    
    // Make sure WebSocket is open before sending
    if (socket && socket.readyState === WebSocket.OPEN) {
      console.log('Requesting status for users:', userIds);
      
      // Ensure we're sending the correct format expected by the server
      const message = {
        type: 'getUserStatus',
        content: { userIds: userIds }
      };
      
      console.log('Sending status request message:', message);
      socket.send(JSON.stringify(message));
      
      // Add a small delay and request again to ensure we get the latest status
      // This helps with race conditions where the server might not have updated the status yet
      setTimeout(() => {
        if (socket && socket.readyState === WebSocket.OPEN) {
          console.log('Sending follow-up status request for users:', userIds);
          socket.send(JSON.stringify(message));
        }
      }, 500);
    } else {
      console.log('WebSocket not ready, cannot request user status');
    }
  };
  
  // Fetch a single user's details and add them to the user list
  const fetchUserDetails = async (userId: number): Promise<void> => {
    return new Promise<void>(async (resolve) => {
      try {
        console.log(`Fetching details for user ID: ${userId}`);
        
        // First, check if we already have this user in our list
        const existingUser = users.find(u => u.userId === userId);
        if (existingUser) {
          console.log(`User ${userId} already exists in list, updating status`);
          // If user exists, just update their status
          requestUserStatus([userId]);
          resolve();
          return;
        }
        
        // OPTIMIZATION: Check sessionStorage for recent follow events first
        // This provides immediate UI feedback while API calls are in progress
        try {
          const storedEvents = JSON.parse(sessionStorage.getItem('recentFollowEvents') || '[]');
          const relevantEvent = storedEvents.find((e: any) => {
            const eFollowerId = Number(e.content?.followerUserId);
            const eTargetId = Number(e.content?.targetUserId);
            return eFollowerId === userId || eTargetId === userId;
          });
          
          if (relevantEvent) {
            console.log('Found user in stored follow events:', relevantEvent);
            
            // Extract username based on user ID
            let username, avatar;
            if (Number(relevantEvent.content.followerUserId) === userId) {
              username = relevantEvent.content.followerUsername;
            } else {
              username = relevantEvent.content.targetUsername;
            }
            
            if (username) {
              console.log(`IMMEDIATE: Adding temporary user ${userId} (${username}) from stored event`);
              
              // Create a temporary user object for immediate display
              const tempUser: User = {
                userId: userId,
                nickName: username,
                firstName: '',
                lastName: '',
                email: '',
                dateOfBirth: '',
                gender: '',
                avatar: avatar || '',
                status: 'unknown',
                profileVisibility: 'public',
                lastMessageTimestamp: null
              };
              
              // Add to the user list immediately for fast UI feedback
              setUsers(prevUsers => {
                if (prevUsers.some(u => u.userId === tempUser.userId)) {
                  return prevUsers;
                }
                return [...prevUsers, tempUser];
              });
            }
          }
        } catch (storageErr) {
          console.error('Error checking sessionStorage:', storageErr);
        }

        // PARALLEL REQUESTS: Make all API calls in parallel for speed
        const [directPromise, followPromise] = [
          // Direct user API
          axios.get(`${BASE_URL}/api/user/${userId}`, {
            withCredentials: true
          }).catch(err => {
            console.log(`Direct user fetch failed: ${err}`);
            return { data: null };
          }),
          
          // Follow status API
          axios.get(`${BASE_URL}/api/follow/status`, {
            params: { targetUserId: userId },
            withCredentials: true
          }).catch(err => {
            console.log(`Follow API fetch failed: ${err}`);
            return { data: null };
          })
        ];
        
        // Wait for the fastest response
        const [directResponse, followResponse] = await Promise.all([directPromise, followPromise]);
        
        // Process direct API response (highest quality data)
        if (directResponse.data && directResponse.data.user) {
          const user = directResponse.data.user;
          console.log(`Found user via direct API:`, user);
          
          // Process the user and add to list
          const initialStatus = user.status || 'unknown';
          const newUser = {
            ...user,
            status: initialStatus,
            lastMessageTimestamp: null
          };
          
          // Add the new user to the list
          setUsers(prevUsers => {
            // Make sure we don't add duplicates
            const existingIndex = prevUsers.findIndex(u => u.userId === newUser.userId);
            if (existingIndex >= 0) {
              // Update existing user with better data
              const updatedUsers = [...prevUsers];
              updatedUsers[existingIndex] = {
                ...updatedUsers[existingIndex],
                ...newUser
              };
              return updatedUsers;
            }
            console.log(`Adding new user to list via direct API:`, newUser);
            return [...prevUsers, newUser];
          });
          
          // Request status update
          requestUserStatus([userId]);
          
          // Fetch last message timestamp
          fetchLastMessageForUser(userId);
          
          resolve();
          return;
        }
        
        // Process follow API response (if direct API failed)
        if (followResponse.data && followResponse.data.targetUser) {
          const followUser = followResponse.data.targetUser;
          console.log(`Found user via follow API:`, followUser);
          
          // Create a user object from the follow data
          const newUser = {
            userId: userId,
            nickName: followUser.username || 'User ' + userId,
            firstName: followUser.firstName || '',
            lastName: followUser.lastName || '',
            email: '',
            dateOfBirth: '',
            gender: '',
            avatar: followUser.avatar || '',
            status: 'unknown',
            profileVisibility: 'public',
            lastMessageTimestamp: null
          };
          
          // Add the new user to the list
          setUsers(prevUsers => {
            const existingIndex = prevUsers.findIndex(u => u.userId === newUser.userId);
            if (existingIndex >= 0) {
              // Update existing user with better data
              const updatedUsers = [...prevUsers];
              updatedUsers[existingIndex] = {
                ...updatedUsers[existingIndex],
                ...newUser
              };
              return updatedUsers;
            }
            console.log(`Adding new user to list via follow API:`, newUser);
            return [...prevUsers, newUser];
          });
          
          // Request status update
          requestUserStatus([userId]);
          resolve();
          return;
        }
        
        // Last resort: Fallback to userlist API
        try {
          const response = await axios.get(`${BASE_URL}/api/userlist`, {
            params: { includeUser: userId, _t: Date.now() }, // Cache busting
            withCredentials: true
          });
          
          if (response.data && response.data.users) {
            // Find the specific user in the list
            const user = response.data.users.find((u: User) => u.userId === userId);
            
            if (user) {
              console.log(`Found user in userlist API response:`, user);
              
              // Add the new user to the list
              setUsers(prevUsers => {
                const existingIndex = prevUsers.findIndex(u => u.userId === user.userId);
                if (existingIndex >= 0) {
                  // Update existing user with better data
                  const updatedUsers = [...prevUsers];
                  updatedUsers[existingIndex] = {
                    ...updatedUsers[existingIndex],
                    ...user,
                    status: user.status || updatedUsers[existingIndex].status || 'unknown'
                  };
                  return updatedUsers;
                }
                console.log(`Adding new user to list from userlist:`, user);
                return [...prevUsers, {
                  ...user,
                  status: user.status || 'unknown',
                  lastMessageTimestamp: null
                }];
              });
              
              // Fetch last message timestamp for this user
              fetchLastMessageForUser(userId);
            }
          }
        } catch (listError) {
          console.error(`Failed to get user via userlist API: ${listError}`);
        }
        
        // Always resolve the promise, even if user not found
        resolve();
      } catch (error) {
        console.error(`Error fetching user details for ${userId}:`, error);
        // Resolve even on error to prevent promise chain from breaking
        resolve();
      }
    });
  };
  
  // Helper function to fetch last message for a user
  const fetchLastMessageForUser = async (userId: number) => {
    try {
      const msgResponse = await axios.get<{messages: Message[]}>(`${BASE_URL}/api/messages`, {
        params: {
          userId: userId,
          limit: 1 // We only need the most recent message
        },
        withCredentials: true
      });
      
      if (msgResponse.data.messages && msgResponse.data.messages.length > 0) {
        const timestamp = msgResponse.data.messages[0].createdAt;
        console.log(`Found last message timestamp for user ${userId}: ${timestamp}`);
        
        // Update the user with the timestamp
        setUsers(prevUsers => {
          return prevUsers.map(user => {
            if (user.userId === userId) {
              return {
                ...user,
                lastMessageTimestamp: timestamp
              };
            }
            return user;
          });
        });
      }
    } catch (error) {
      console.error(`Error fetching last message for user ${userId}:`, error);
    }
  };
  
  // Fetch last message timestamp for each user
  const fetchLastMessageTimestamps = async (users: User[]) => {
    if (!currentUserId || users.length === 0) {
      // If no users, just set the empty array to avoid blocking the UI
      setUsers(users);
      return;
    }
    
    try {
      // First set the users without timestamps to display them immediately
      setUsers(users);
      
      // Then fetch timestamps in the background
      const lastMessagePromises = users.map(async (user) => {
        try {
          const response = await axios.get<{messages: Message[]}>(`${BASE_URL}/api/messages`, {
            params: {
              userId: user.userId,
              limit: 1 // We only need the most recent message
            },
            withCredentials: true
          });
          
          // If there are messages, get the timestamp of the most recent one
          if (response.data.messages && response.data.messages.length > 0) {
            return {
              userId: user.userId,
              lastMessageTimestamp: response.data.messages[0].createdAt
            };
          }
          return { userId: user.userId, lastMessageTimestamp: null };
        } catch (error) {
          console.error(`Error fetching last message for user ${user.userId}:`, error);
          return { userId: user.userId, lastMessageTimestamp: null };
        }
      });
      
      // Wait for all promises to resolve
      const results = await Promise.all(lastMessagePromises);
      
      // Update users with last message timestamps
      const updatedUsers = users.map(user => {
        const result = results.find(r => r.userId === user.userId);
        return {
          ...user,
          lastMessageTimestamp: result?.lastMessageTimestamp || null
        };
      }) as User[];
      
      console.log('Users with last message timestamps:', updatedUsers);
      setUsers(updatedUsers);
    } catch (error) {
      console.error('Error fetching last message timestamps:', error);
      // Make sure users are still displayed even if there's an error
      if (users.length > 0 && !users.some(u => u.lastMessageTimestamp)) {
        setUsers(users);
      }
    }
  };

  useEffect(() => {
    if (selectedUser) {
      // Check if we can message the selected user
      const checkMessagePermission = async () => {
        try {
          const response = await fetch(`${BASE_URL}/api/messages/can-message?userId=${selectedUser.userId}`, {
            credentials: 'include'
          });
          
          if (response.ok) {
            const data = await response.json();
            setCanMessage(data.success);
            if (!data.success) {
              setError(data.error);
            } else {
              setError('');
            }
          }
        } catch (error) {
          console.error('Error checking message permissions:', error);
          setCanMessage(false);
          setError('Unable to verify messaging permissions');
        }
      };
      
      checkMessagePermission();
    }
  }, [selectedUser]);

  const fetchMessages = async (otherUserId: number) => {
    if (!currentUserId) return;
    
    try {
      console.log('Fetching messages between', currentUserId, 'and', otherUserId);
      const response = await axios.get<{messages: Message[]}>(`${BASE_URL}/api/messages`, {
        params: {
          userId: otherUserId,
          limit: 50
        },
        withCredentials: true
      });

      console.log('Fetched messages:', response.data);
      if (response.data.messages) {
        const formattedMessages = response.data.messages.map(msg => ({
          id: msg.id,
          senderId: msg.senderId,
          receiverId: msg.receiverId,
          content: msg.content,
          createdAt: msg.createdAt,
          senderName: msg.senderName
        }));
        console.log('Setting messages for chat between', currentUserId, 'and', otherUserId, ':', formattedMessages);
        setMessages(formattedMessages);
      }
    } catch (error) {
      console.error('Failed to fetch messages:', error);
    }
  };

  useEffect(() => {
    if (selectedUser && currentUserId) {
      setMessages([]); // Clear messages
      console.log('Selected user changed, fetching messages');
      fetchMessages(selectedUser.userId);
      
      // Clear unread messages for this user using the global context
      if (unreadMessages[selectedUser.userId]) {
        clearUnreadMessages(selectedUser.userId);
      }
      
      // Set this user as the active chat to prevent notifications
      // when receiving messages from this user (like WhatsApp)
      // Force the userId to be a number to ensure proper comparison
      const userId = parseInt(selectedUser.userId.toString());
      setActiveChatUserId(userId);
      console.log('Set active chat user ID to:', userId);
      
      // No need to verify with sessionStorage anymore as we're using context
      
      // Add this user to viewed chats
      addToViewedChats(selectedUser.userId);
    }
    
    // When component unmounts or user changes, clear the active chat
    return () => {
      if (selectedUser) {
        setActiveChatUserId(null);
        console.log('Cleared active chat user ID on unmount/change');
      }
    };
  }, [selectedUser, currentUserId]);
  
  // Check for userId query parameter when users are loaded
  useEffect(() => {
    console.log('Checking URL query parameters for userId...');
    
    // Only proceed if we have users loaded
    if (users.length > 0) {
      try {
        // Get URL query parameters
        const urlParams = new URLSearchParams(window.location.search);
        const userIdParam = urlParams.get('userId');
        console.log('userId from URL params:', userIdParam);
        
        if (userIdParam) {
          const userId = parseInt(userIdParam);
          console.log('Parsed user ID from URL:', userId);
          
          // Find the user in our users list
          const userToOpen = users.find(user => user.userId === userId);
          console.log('Found user to open chat with:', userToOpen);
          
          if (userToOpen) {
            console.log(`Setting selected user to ${userToOpen.nickName} (ID: ${userId})`);
            // Set the selected user
            setSelectedUser(userToOpen);
            
            // Clear the URL parameter after use (without refreshing the page)
            const newUrl = window.location.pathname;
            window.history.replaceState({}, document.title, newUrl);
            console.log('Cleared userId from URL parameters');
          } else {
            console.log(`User with ID ${userId} not found in users list`);
          }
        }
      } catch (error) {
        console.error('Error processing URL parameters:', error);
      }
    }
  }, [users]);
  
  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);
  
  // Online status is now handled at the application level in WebSocketContext
  // No need for additional status tracking in the chat page

  // Clear unread messages when selecting a user
  useEffect(() => {
    if (selectedUser) {
      // Clear unread messages for this user using the global context
      clearUnreadMessages(selectedUser.userId);
      
      // Set this user as the active chat (redundant but ensures it's set)
      // Force the userId to be a number to ensure proper comparison
      const userId = parseInt(selectedUser.userId.toString());
      setActiveChatUserId(userId);
      console.log('Redundant set active chat user ID to:', userId);
      
      // Also clear any session storage debounce keys for this user
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(`last_update_${selectedUser.userId}`);
      }
    }
  }, [selectedUser?.userId]); // Only depend on the userId, not the clearUnreadMessages function

  const handleUserSelect = (user: User) => {
    // Clear messages before loading new ones
    setMessages([]);
    setSelectedUser(user);
    fetchMessages(user.userId);
    
    // Clear notifications for this user
    clearNotificationsForUser(user.userId);
    
    // Clear unread messages for this user
    clearUnreadMessages(user.userId);
    
    // Update URL without navigating (to avoid 404)
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('userId', user.userId.toString());
      window.history.pushState({}, '', url.toString());
    }
  };
  
  // Function to clear notifications for a specific user
  const clearNotificationsForUser = async (userId: number) => {
    try {
      console.log(`Clearing notifications for user ID: ${userId}`);
      
      // Call API to clear notifications for this specific user
      await axios.post(`${BASE_URL}/api/notifications/clear-by-sender`, {
        senderId: userId
      }, {
        withCredentials: true
      });
      
      console.log(`Successfully cleared notifications for user ID: ${userId}`);
    } catch (error) {
      console.error('Error clearing notifications:', error);
    }
  };

  // Helper function to update lastMessageTimestamp for a user
  const updateUserLastMessageTimestamp = (userId: number, timestamp: string) => {
    setUsers(prevUsers => {
      return prevUsers.map(user => {
        if (user.userId === userId) {
          return { ...user, lastMessageTimestamp: timestamp };
        }
        return user;
      });
    });
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !currentUserId || !newMessage.trim() || !socket || !canMessage) {
      if (!canMessage) {
        setError('You cannot send messages to this user');
      }
      return;
    }

    try {
      // Create timestamp for the new message
      const timestamp = new Date().toISOString();
      
      // Send the message
      const messageData = {
        type: 'chat',
        senderId: currentUserId,
        receiverId: selectedUser.userId,
        content: newMessage.trim(),
        createdAt: timestamp,
        senderName: 'John Doe', // Add senderName property
        // Add metadata for rich messages if needed
        metadata: {
          isAttachment: false,
          attachmentType: null,
          attachmentUrl: null
        }
      };

      socket.send(JSON.stringify(messageData));
      setNewMessage('');
      setError(''); // Clear any previous errors
      scrollToBottom();
      
      // Update lastMessageTimestamp for the selected user
      updateUserLastMessageTimestamp(selectedUser.userId, timestamp);
      
      // Typing functionality removed
    } catch (error) {
      console.error('Failed to send message:', error);
      setError('Failed to send message');
    }
  };
  
  // Input change handler
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length <= MESSAGE_CHAR_LIMIT) {
      setNewMessage(value);
    }
  };
  
  
  const sendAttachment = (type: string, url: string) => {
    if (!selectedUser || !currentUserId || !socket || !canMessage) {
      return;
    }
    
    try {
      // Create timestamp for the new attachment message
      const timestamp = new Date().toISOString();
      
      const messageData = {
        type: 'chat',
        senderId: currentUserId,
        receiverId: selectedUser.userId,
        content: `Sent ${type}`,
        createdAt: timestamp,
        senderName: 'John Doe',
        metadata: {
          isAttachment: true,
          attachmentType: type,
          attachmentUrl: url
        }
      };
      
      socket.send(JSON.stringify(messageData));
      
      // Update lastMessageTimestamp for the selected user
      updateUserLastMessageTimestamp(selectedUser.userId, timestamp);
    } catch (error) {
      console.error('Failed to send attachment:', error);
      setError('Failed to send attachment');
    }
  };

  // Logout functionality is now handled by the global LogoutButton component


  return (
    <div className="flex h-screen w-screen max-w-full overflow-hidden bg-background text-foreground pb-16">
      {/* Sidebar */}
      <div
        className={`bg-card transition-all duration-300 ${isSidebarOpen ? 'w-80' : 'w-20'} flex flex-col border-r flex-shrink-0`}
      >
        {/* Sidebar Header */}
        <div className="p-4 flex items-center justify-between bg-card border-b">
          {isSidebarOpen && (
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold">Messages</h1>
              <span className="ml-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80">{users.length}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="h-9 w-9 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                    onClick={toggleDarkMode}
                  >
                    {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">Toggle theme</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  >
                    {isSidebarOpen ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{isSidebarOpen ? 'Collapse' : 'Expand'}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
        
        {/* Search and Tabs */}
        {isSidebarOpen && (
          <div className="p-3 border-b">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Tabs defaultValue="all" onValueChange={setActiveTab} className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="all" className="flex-1">All</TabsTrigger>
                <TabsTrigger value="online" className="flex-1">Online</TabsTrigger>
                <TabsTrigger value="unread" className="flex-1">
                  Unread
                  {(() => {
                    // Calculate unread count excluding viewed chats
                    const totalUnread = Object.entries(unreadMessages).reduce((sum, [userIdStr, count]) => {
                      const userId = parseInt(userIdStr);
                      // Skip if this user's chat has been viewed
                      if (hasViewedChat(userId)) {
                        return sum;
                      }
                      return sum + count;
                    }, 0);
                    
                    return totalUnread > 0 && (
                      <span className="ml-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80">
                        {totalUnread}
                      </span>
                    );
                  })()
                  }
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}
        
        {/* Users List */}
        <ScrollArea className="flex-1">
          {filteredUsers.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              <p className="mb-4">You aren't following anyone and no one follows you yet.</p>
              <Link href="/search" className="px-4 py-2 bg-primary text-primary-foreground rounded">
                Find users to follow
              </Link>
            </div>
          ) : (
            filteredUsers.map((user) => (
              <div
                key={user.userId}
                onClick={() => handleUserSelect(user)}
                className={`p-4 flex items-center gap-3 cursor-pointer hover:bg-accent/50 transition-colors ${selectedUser?.userId === user.userId ? 'bg-accent' : ''}`}
              >
                <div className="relative">
                  <Avatar>
                    <AvatarImage src={getAvatarUrl(user.avatar) || ''} />
                    <AvatarFallback>{user.nickName[0].toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {user.status === 'online' && (
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 border-2 border-background"></span>
                  )}
                </div>
                
                {isSidebarOpen && (
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline">
                      <p className="font-medium truncate">{user.nickName}</p>
                      <span className="text-xs text-muted-foreground">
                        {user.lastMessageTimestamp ? formatMessageTime(user.lastMessageTimestamp) : ''}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <p className="text-sm text-muted-foreground truncate">
                        {user.status === 'online' ? 'Online' : 'Offline'}
                      </p>
                      {unreadMessages[user.userId] > 0 && !hasViewedChat(user.userId) && (
                        <span className="ml-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80">{unreadMessages[user.userId]}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </ScrollArea>
        
        {/* Sidebar Footer - Logout button removed as it's already in the navbar */}
        <div className="p-4 border-t">
          <div className="text-xs text-muted-foreground text-center">
            {/* Optional: Add any other footer content here */}
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {selectedUser ? (
          <>
            {/* Header */}
            <div className="p-4 bg-card border-b flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                  <AvatarFallback>{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <div>
                  <Link href={`/${selectedUser.nickName}`} className="text-lg font-semibold hover:underline">
                    {selectedUser.nickName}
                  </Link>
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${selectedUser.status === 'online' ? 'bg-green-500' : 'bg-gray-400'}`}></span>
                    <p className="text-sm text-muted-foreground">{selectedUser.status === 'online' ? 'Online' : 'Offline'}</p>

                    {/* Debug button */}

                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="h-9 w-9 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                    >
                      <MoreVertical className="h-5 w-5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setShowUserInfo(!showUserInfo)}>
                      <Info className="mr-2 h-4 w-4" /> View profile
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
              {/* Main Messages Area */}
              <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                {/* Messages */}
                <ScrollArea className="flex-1 p-6 bg-background overflow-x-hidden w-full">
                  {error && (
                    <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 mb-4 max-w-full">
                      <p className="text-destructive text-sm break-words">
                        {error}
                      </p>
                    </div>
                  )}
                  
                  {messages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-muted-foreground">
                      <div className="text-center">
                        <p className="text-lg font-medium">No messages yet</p>
                        <p className="text-sm">Send a message to start the conversation</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 w-full overflow-hidden">
                      {messages.map((message, index) => {
                        const isFirstInGroup = index === 0 || messages[index - 1].senderId !== message.senderId;
                        const isLastInGroup = index === messages.length - 1 || messages[index + 1].senderId !== message.senderId;
                        
                        return (
                          <div
                            key={`${message.id}-${index}`}
                            className={`flex ${message.senderId === currentUserId ? 'justify-end' : 'justify-start'} w-full`}
                          >
                            <div className="flex items-end gap-2 max-w-[90%] min-w-0">
                              {message.senderId !== currentUserId && isLastInGroup && (
                                <Avatar className="h-8 w-8 flex-shrink-0">
                                  <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                                  <AvatarFallback>{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                                </Avatar>
                              )}
                              
                              <div
                                className={`max-w-full min-w-0 break-words p-3 ${isFirstInGroup ? 'rounded-t-lg' : ''} 
                                  ${isLastInGroup ? 'rounded-b-lg' : ''} 
                                  ${message.senderId === currentUserId 
                                    ? `${isFirstInGroup ? 'rounded-tl-lg' : ''} ${isLastInGroup ? 'rounded-bl-lg' : ''} bg-primary text-primary-foreground` 
                                    : `${isFirstInGroup ? 'rounded-tr-lg' : ''} ${isLastInGroup ? 'rounded-br-lg' : ''} bg-muted`
                                  }`}
                              >
                                <p className="whitespace-pre-wrap break-all overflow-hidden overflow-wrap-anywhere hyphens-auto text-wrap min-w-0 max-w-full">{message.content}</p>
                                <div className="flex justify-end items-center gap-1 mt-1 flex-shrink-0">
                                  <p className="text-xs opacity-70 flex-shrink-0">
                                    {formatMessageTime(message.createdAt)}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </ScrollArea>

                {/* Message Input */}
                <div className="p-4 bg-card border-t relative sticky bottom-0 z-10 min-h-[76px] flex-shrink-0">
                  {showEmojiPicker && (
                    <div className="absolute bottom-16 left-4 z-20">
                      <EmojiPicker onEmojiClick={(emojiData: any) => setNewMessage((prev) => prev + emojiData.emoji)} />
                    </div>
                  )}
                  
                  {/* Attachment menu removed */}
                  
                  {canMessage ? (
                    <form onSubmit={sendMessage} className="flex items-center gap-2 w-full">
                      <button
                        type="button"
                        className="h-9 w-9 flex-shrink-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      >
                        <Smile className="h-5 w-5" />
                      </button>
                      
                      {/* Attachment button removed */}
                      
                      <Input
                        value={newMessage}
                        onChange={handleInputChange}
                        placeholder="Type a message..."
                        className="flex-1 min-w-0"
                        maxLength={MESSAGE_CHAR_LIMIT}
                      />
                      
                      <button
                        type="submit"
                        disabled={!newMessage.trim()}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground shadow hover:bg-primary/90 h-9 px-4 py-2 disabled:pointer-events-none disabled:opacity-50"
                      >
                        <Send className="mr-2 h-4 w-4" /> Send
                      </button>

                      <div className="flex justify-end">
                      <span className={`text-xs ${newMessage.length >= MESSAGE_CHAR_LIMIT ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {newMessage.length}/{MESSAGE_CHAR_LIMIT} characters
                        {newMessage.length >= MESSAGE_CHAR_LIMIT && ' (limit reached)'}
                      </span>
                    </div>
                    </form>
                  ) : (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                      <p className="text-yellow-500 text-sm">{error || 'You cannot send messages to this user'}</p>
                    </div>
                  )}
                </div>
              </div>
              
              {/* User Info Sidebar */}
              {showUserInfo && (
                <div className="w-80 border-l bg-card p-4 flex flex-col overflow-y-auto">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-semibold">Profile</h3>
                    <button
                      type="button"
                      className="h-9 w-9 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                      onClick={() => setShowUserInfo(false)}
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                  
                  <div className="flex flex-col items-center mb-6">
                    <Avatar className="h-24 w-24 mb-4">
                      <AvatarImage src={getAvatarUrl(selectedUser.avatar) || ''} />
                      <AvatarFallback className="text-2xl">{selectedUser.nickName[0].toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <h2 className="text-xl font-bold">{selectedUser.nickName}</h2>
                    <p className="text-sm text-muted-foreground">{selectedUser.status === 'online' ? 'Online' : 'Offline'}</p>
                  </div>
                  
                  <Separator className="my-4" />
                  
                  <div className="space-y-4">
                    {selectedUser.firstName && selectedUser.lastName && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">Full Name</h4>
                        <p>{selectedUser.firstName} {selectedUser.lastName}</p>
                      </div>
                    )}
                    
                    {selectedUser.email && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">Email</h4>
                        <p>{selectedUser.email}</p>
                      </div>
                    )}
                    
                    {selectedUser.aboutMe && (
                      <div>
                        <h4 className="text-sm font-medium text-muted-foreground mb-1">About</h4>
                        <p>{selectedUser.aboutMe}</p>
                      </div>
                    )}
                  </div>
                  
                  <Separator className="my-4" />
                  
                  {/* Removed Mute Notifications and Delete Chat buttons */}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <Card className="w-[400px] p-6">
              <div className="text-center space-y-4">
                <h2 className="text-2xl font-bold">Welcome to Messages</h2>
                <p className="text-muted-foreground">Select a conversation from the sidebar or start a new chat</p>
                <button
                  type="button"
                  className="mt-2 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors bg-primary text-primary-foreground shadow hover:bg-primary/90 h-9 px-4 py-2"
                >
                  <UserPlus className="mr-2 h-4 w-4" /> New Conversation
                </button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}