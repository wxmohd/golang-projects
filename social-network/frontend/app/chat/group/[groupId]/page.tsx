'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { 
  PaperAirplaneIcon,
  ArrowLeftIcon,
  FaceSmileIcon
} from "@heroicons/react/24/outline"
import axios from 'axios'
import EmojiPicker from 'emoji-picker-react'
import { withAuth } from '@/utils/auth'
import { useWebSocket } from '@/contexts/WebSocketContext'
import { v4 as uuidv4 } from 'uuid'
import type { ReactElement } from 'react'

interface Message {
  id?: number
  senderId: number
  content: string
  timestamp: string
  senderName: string
  clientMessageId?: string
  status?: 'sending' | 'sent' | 'error'
}

interface GroupDetails {
  id: number
  title: string
  description: string
  members: number
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

// Match the character limit from private chat
const MESSAGE_CHAR_LIMIT = 3000;

const GroupChatPage = (): ReactElement => {
  const router = useRouter()
  const params = useParams()
  const groupId = parseInt(params.groupId as string)
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [groupDetails, setGroupDetails] = useState<GroupDetails | null>(null)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const isSendingRef = useRef(false)
  const { sendMessage, lastMessage, isConnected } = useWebSocket()
  
  // Display connection status for debugging
  useEffect(() => {
    console.log('WebSocket connection status:', isConnected ? 'Connected' : 'Disconnected')
  }, [isConnected])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    if (groupId) {
      console.log('Group ID:', groupId)
      fetchGroupDetails()
      fetchMessages()
      fetchGroupMembers() // Fetch group members to pre-populate user cache
    }
  }, [groupId])
  
  // Fetch all group members to pre-populate the user cache
  const fetchGroupMembers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}/members`, {
        withCredentials: true
      });
      
      if (response.data.success && response.data.members) {
        const members = response.data.members;
        const newCache: Record<number, string> = {};
        
        // Log the full response for debugging
        console.log('Group members response:', response.data);
        
        members.forEach((member: any) => {
          console.log('Processing member:', member);
          
          if (member.id && (member.username || member.name)) {
            newCache[member.id] = member.username || member.name;
          }
        });
        
        setUserCache(prev => ({
          ...prev,
          ...newCache
        }));
        
        console.log('Pre-populated user cache with group members:', newCache);
        
        // Update all existing messages with cached user info
        setMessages(prevMessages => {
          return prevMessages.map(msg => {
            const updatedMsg = { ...msg };
            // Update sender name if available in cache
            if (newCache[msg.senderId]) {
              updatedMsg.senderName = newCache[msg.senderId];
            }
            return updatedMsg;
          });
        });
      }
    } catch (error) {
      console.error('Error fetching group members:', error);
    }
  };

  // Optimized handler for incoming WebSocket messages
  useEffect(() => {
    if (!lastMessage) return

    // Fast path: Only process relevant group messages
    if (lastMessage.type === 'groupChat' && lastMessage.groupId === groupId) {
      // Fast extraction with type checking
      let messageContent = '';
      let clientMessageId = '';
      let messageStatus: 'sending' | 'sent' | 'error' = 'sent'; // Default status
      
      // Extract content with minimal type checking
      if (typeof lastMessage.content === 'object' && lastMessage.content !== null) {
        const contentObj = lastMessage.content as any;
        messageContent = contentObj.content || '';
        clientMessageId = contentObj.clientMessageId || '';
        messageStatus = contentObj.status || 'sent';
      } else if (typeof lastMessage.content === 'string') {
        messageContent = lastMessage.content;
      }
      
      // Skip processing if missing critical data
      if (!clientMessageId) return;
      
      // Fast path: Use existing sender name or get from cache
      let senderName = lastMessage.senderName;
      
      if (lastMessage.senderId) {
        // Try to get name from cache first
        if (!senderName) {
          senderName = getUserNameById(lastMessage.senderId) || 'Unknown';
        }
        
        // If not in cache, fetch in background without blocking
        if (senderName === 'Unknown' || senderName.startsWith('User ')) {
          // Immediately fetch user data for this sender
          fetchUserName(lastMessage.senderId);
        }
      }

      // Optimized message state update with immutable pattern
      setMessages((prevMessages: Message[]) => {
        // Fast lookup with Map instead of findIndex for large message lists
        const messageMap = new Map(prevMessages.map(msg => [msg.clientMessageId, msg]));
        const existingMessage = messageMap.get(clientMessageId);
        
        if (!existingMessage) {
          // New message - add it
          const newMsg: Message = {
            id: lastMessage.id,
            senderId: lastMessage.senderId,
            content: messageContent,
            timestamp: lastMessage.timestamp || new Date().toISOString(),
            senderName: senderName || 'Unknown',
            clientMessageId: clientMessageId,
            status: messageStatus as 'sending' | 'sent' | 'error'
          }
          return [...prevMessages, newMsg];
        }

        // Update existing message - only if status or ID changed
        if (existingMessage.status !== 'sent' || !existingMessage.id) {
          return prevMessages.map(msg => 
            msg.clientMessageId === clientMessageId 
              ? { ...msg, status: 'sent', id: lastMessage.id || msg.id }
              : msg
          );
        }
        
        // No changes needed
        return prevMessages;
      });
    }
  }, [lastMessage, groupId])

  // User cache to store usernames
  const [userCache, setUserCache] = useState<Record<number, string>>({});
  // Track failed user requests to prevent repeated failed requests
  const [failedUserRequests, setFailedUserRequests] = useState<Record<number, boolean>>({});
  // Track pending requests to prevent duplicate requests
  const [pendingUserRequests, setPendingUserRequests] = useState<Record<number, boolean>>({});
  
  // Helper function to get username by ID from cache or fetch it
  const getUserNameById = (userId: number): string | null => {
    // If this is the current user, use the stored username (safely check for browser environment)
    if (typeof window !== 'undefined') {
      const currentUserId = parseInt(localStorage.getItem('userId') || '0');
      if (userId === currentUserId) {
        return localStorage.getItem('userName');
      }
    }
    
    // Check if we have this user in our cache
    if (userCache[userId]) {
      return userCache[userId];
    }
    
    // If we've already tried and failed to fetch this user, don't try again
    if (failedUserRequests[userId]) {
      return `User ${userId}`;
    }
    
    // If not in cache and not already being fetched, fetch it (will be updated asynchronously)
    if (!pendingUserRequests[userId]) {
      fetchUserName(userId);
    }
    return `User ${userId}`; // Return a placeholder while fetching
  };
  
  // Function to fetch a username by ID and update the cache
  const fetchUserName = async (userId: number) => {
    // Skip if this is the current user - we already have their info
    if (typeof window !== 'undefined') {
      const currentUserId = parseInt(localStorage.getItem('userId') || '0');
      if (userId === currentUserId) {
        return;
      }
    }
    
    // Skip if already pending or previously failed
    if (pendingUserRequests[userId] || failedUserRequests[userId]) {
      return;
    }
    
    // Mark as pending
    setPendingUserRequests(prev => ({ ...prev, [userId]: true }));
    
    try {
      console.log(`Fetching user data for user ${userId}`);
      const response = await axios.get(`${BASE_URL}/api/users/${userId}`, {
        withCredentials: true,
        timeout: 3000 // Add timeout to prevent hanging requests
      });
      
      if (response.data.success && response.data.user) {
        const user = response.data.user;
        const userName = user.username || user.name || `User ${userId}`;
        
        // Update username cache
        setUserCache(prev => ({
          ...prev,
          [userId]: userName
        }));
        
        // Update all messages from this user with the new name
        setMessages(prevMessages => 
          prevMessages.map(msg => 
            msg.senderId === userId ? { ...msg, senderName: userName } : msg
          )
        );
      } else {
        // Mark as failed if the response was not successful
        setFailedUserRequests(prev => ({ ...prev, [userId]: true }));
      }
    } catch (error) {
      console.error(`Error fetching user data for user ${userId}:`, error);
      // Mark as failed
      setFailedUserRequests(prev => ({ ...prev, [userId]: true }));
    } finally {
      // Clear pending status
      setPendingUserRequests(prev => {
        const newState = { ...prev };
        delete newState[userId];
        return newState;
      });
    }
  };

  const fetchGroupDetails = async () => {
    try {
      console.log('Fetching group details for group:', groupId)
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
        withCredentials: true
      })
      if (response.data.success) {
        setGroupDetails(response.data.group)
      }
    } catch (error) {
      console.error('Error fetching group details:', error)
    }
  }

  const fetchMessages = async () => {
    try {
      console.log('Fetching messages for group:', groupId)
      const response = await axios.get(`${BASE_URL}/api/chat/group/${groupId}/messages`, {
        withCredentials: true
      })
      console.log('Messages response:', response.data)
      if (response.data.success) {
        // Set messages first
        setMessages(response.data.messages || [])
        
        // Then fetch user info for all message senders
        const senderIds = new Set();
        response.data.messages?.forEach((msg: any) => {
          if (msg.senderId) {
            senderIds.add(msg.senderId);
          }
        });
        
        // Fetch user info for each unique sender
        Array.from(senderIds).forEach((senderId) => {
          // Only fetch if we don't already have this user's name in cache
          if (!getUserNameById(Number(senderId))) {
            fetchUserName(Number(senderId));
          }
        });
      }
    } catch (error) {
      console.error('Error fetching messages:', error)
    }
  }

  const handleSendMessage = () => {
    // Ultra-fast path: Only prevent empty messages, remove duplicate check for speed
    const trimmedMessage = newMessage.trim()
    if (!trimmedMessage) return
    
    // Generate client message ID once
    const clientMessageId = uuidv4()
    
    // Fast path: Get user info from localStorage (no async operations)
    // Safely access localStorage (only available in browser)
    const userIdStr = typeof window !== 'undefined' ? localStorage.getItem('userId') : null
    const userId = parseInt(userIdStr || '0')
    const userName = (typeof window !== 'undefined' ? localStorage.getItem('userName') : null) || `User ${userId}`
    
    // Create optimistic message immediately for UI responsiveness
    const optimisticMessage: Message = {
      senderId: userId,
      content: trimmedMessage,
      timestamp: new Date().toISOString(),
      senderName: userName,
      clientMessageId,
      status: 'sending'
    }
    
    // Immediately update UI with optimistic message
    setMessages((prev: Message[]) => [...prev, optimisticMessage])
    
    // Clear input field immediately for better UX
    setNewMessage('')
    setShowEmojiPicker(false)
    
    // Prepare WebSocket message with minimal properties
    const wsMessage = {
      type: 'groupChat',
      groupId,
      senderName: userName,
      senderId: userId,
      content: {
        content: trimmedMessage,
        clientMessageId
      }
    }
    
    // Send message immediately
    sendMessage(wsMessage)
    
    // No need to reset sending flag as we're not using it anymore
    
    // Skip background username fetch for maximum speed
  }

  const onEmojiSelect = (emojiData: { emoji: string }) => {
    setNewMessage(prev => prev + emojiData.emoji)
    setShowEmojiPicker(false)
  }

  // This ensures the component returns a value
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card border-b">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <button
                type="button"
                className="h-9 w-9 p-0 inline-flex items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground"
                onClick={() => router.back()}
              >
                <ArrowLeftIcon className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg font-semibold">{groupDetails?.title}</h1>
                <p className="text-sm text-muted-foreground">{groupDetails?.members} members</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              {/* All buttons removed as they're already in the navbar */}
            </div>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="container mx-auto p-4">
        <div className="bg-card rounded-lg border shadow-sm">
          {/* Messages */}
          <div className="h-[calc(100vh-280px)] overflow-y-auto p-4 w-full">
            <div className="flex flex-col space-y-4">
              {messages.length > 0 ? (
                messages.map((message, index) => {
                  const currentUserId = typeof window !== 'undefined' ? parseInt(localStorage.getItem('userId') || '0') : 0;
                  const isMyMessage = message.senderId === currentUserId;
                  
                  // Get sender name
                  const getSenderName = () => {
                    // For current user's messages
                    if (isMyMessage) {
                      // For the current user, use the name from the message object first
                      if (message.senderName && message.senderName !== 'Unknown' && !message.senderName.startsWith('User ')) {
                        // Update localStorage with this name to ensure consistency
                        if (typeof window !== 'undefined') {
                          if (localStorage.getItem('userName') !== message.senderName) {
                            localStorage.setItem('userName', message.senderName);
                          }
                        }
                        return message.senderName;
                      }
                      
                      // Fallback to localStorage if message doesn't have a proper name
                      const myName = typeof window !== 'undefined' ? localStorage.getItem('userName') : null;
                      if (myName && !myName.startsWith('User ')) {
                        return myName;
                      }
                    }
                    
                    // For messages with User in the name, keep that display
                    if (message.senderName && message.senderName.startsWith('User ')) {
                      return message.senderName;
                    }
                    
                    // For other users, try the cache first
                    if (userCache[message.senderId]) {
                      return userCache[message.senderId];
                    }
                    
                    // If we have a sender name that's not 'Unknown', use it
                    if (message.senderName && message.senderName !== 'Unknown') {
                      return message.senderName;
                    }
                    
                    // Last resort: show User ID
                    return `User ${message.senderId}`;
                  };
                  
                  return (
                    <div key={message.clientMessageId || index} className={`flex w-full ${isMyMessage ? 'justify-end' : 'justify-start'}`}>
                      <div className={`flex max-w-[75%] ${isMyMessage ? 'flex-row-reverse' : 'flex-row'}`}>
                        <div className={`rounded-lg p-3 ${isMyMessage ? 'bg-primary text-primary-foreground rounded-tr-none' : 'bg-muted rounded-tl-none'}`}>
                          {!isMyMessage && (
                            <div className="font-medium text-sm mb-1">
                              {getSenderName()}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-all overflow-hidden overflow-wrap-anywhere hyphens-auto text-wrap min-w-0 max-w-full">{message.content}</p>
                          <div className={`flex ${isMyMessage ? 'justify-end' : 'justify-start'} items-center gap-1 mt-1 flex-shrink-0`}>
                            <p className="text-xs opacity-70 flex-shrink-0">
                              {new Date(message.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="text-center text-muted-foreground py-4">
                  No messages yet. Start the conversation!
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Input Area */}
          <div className="border-t p-4 bg-card">
            <div className="flex flex-col space-y-1">
              {/* Character counter display */}
              <div className="flex justify-end mb-1">
                <span className={`text-xs ${newMessage.length >= MESSAGE_CHAR_LIMIT ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {newMessage.length}/{MESSAGE_CHAR_LIMIT} characters
                </span>
              </div>
              
              {/* Message input with buttons */}
              <div className="flex items-center space-x-2">
                <div className="relative flex-1">
                  <Input
                    placeholder="Type a message..."
                    value={newMessage}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.length <= MESSAGE_CHAR_LIMIT) {
                        setNewMessage(value);
                      }
                    }}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    className="pr-20"
                    maxLength={MESSAGE_CHAR_LIMIT}
                  />
                  
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center space-x-2">
                    <button
                      type="button"
                      className="h-8 w-8 p-0 inline-flex items-center justify-center rounded-md"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    >
                      <FaceSmileIcon className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      className="h-8 w-8 p-0 inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground"
                      onClick={handleSendMessage}
                      disabled={!isConnected || isSendingRef.current}
                    >
                      <PaperAirplaneIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              
              {/* Emoji picker */}
              {showEmojiPicker && (
                <div className="absolute bottom-24 right-6 z-10">
                  <EmojiPicker
                    onEmojiClick={onEmojiSelect}
                    theme="light"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default withAuth(GroupChatPage as React.ComponentType)
