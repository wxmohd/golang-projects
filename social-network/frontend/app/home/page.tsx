'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import CreatePostModal from './components/CreatePostModal'
import { toast } from 'react-hot-toast'
import LogoutButton from '../components/LogoutButton'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface User {
  userId: number;
  nickName?: string;
  firstName?: string;
  email?: string;
  username?: string;
  status?: 'online' | 'offline';
  avatar?: string;
}

interface Post {
  postId: string;
  content: string;
  username: string;
  createdAt: string;
  showComments?: boolean;
  comments?: Comment[] | null;
  commentCount: number;
  likeCount: number;
  dislikeCount: number;
  isLiked: boolean;
  isDisliked: boolean;
  imagePath?: string;
  avatar?: string;
  privacyLevel?: string;
}

interface Comment {
  commentId: string;
  content: string;
  username: string;
  createdAt: string;
  likeCount: number;
  dislikeCount: number;
  isLiked: boolean;
  isDisliked: boolean;
  avatar?: string;
}

export default function Home() {
  const [users, setUsers] = useState<User[]>([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [posts, setPosts] = useState<Post[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastStatusUpdate, setLastStatusUpdate] = useState(0)
  const [commentInputs, setCommentInputs] = useState<{ [key: string]: string }>({})
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const wsRef = useRef<WebSocket | null>(null);
  const wordLimit = 150;

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      if (response.data && response.data.users) {
        console.log('Received users data:', response.data.users);
        // Keep existing status if available, otherwise default to offline
        setUsers(response.data.users.map((user: User) => ({
          ...user,
          status: user.status || 'offline'
        })));
      }

      console.log('Fetched users:', users);
    } catch (err) {
      console.error('Error fetching users:', err);
      toast.error('Failed to fetch users');
    }
  };

  const fetchPosts = async () => {
    if (!currentUserId) {
      console.log('No currentUserId available, skipping post fetch');
      return;
    }

    try {
      console.log('Fetching posts for user:', currentUserId);
      const response = await axios.get(`${BASE_URL}/api/posts`, {
        params: { requesterId: currentUserId },
        withCredentials: true
      });
      
      console.log('Posts API Response:', response.data);
      
      if (response.data.success && Array.isArray(response.data.posts)) {
        // First get all posts with initial data
        const postsWithInitialData = response.data.posts.map((post: any) => ({ 
          postId: post.postId,
          content: post.content,
          username: post.username,
          createdAt: post.createdAt,
          likeCount: post.likeCount || 0,
          dislikeCount: post.dislikeCount || 0,
          isLiked: post.isLiked || false,
          isDisliked: post.isDisliked || false,
          imagePath: post.imagePath,
          avatar: post.avatar,
          privacyLevel: post.privacyLevel,
          showComments: false,
          comments: [],
          commentCount: 0
        }));
        
        // Fetch comments for all posts
        const updatedPosts = await Promise.all(
          postsWithInitialData.map(async (post: Post) => {
            try {
              const commentResponse = await axios.get(`${BASE_URL}/api/comments`, {
                params: { postId: post.postId },
                withCredentials: true
              });
              
              if (commentResponse.data.success) {
                return {
                  ...post,
                  comments: commentResponse.data.comments || [],
                  commentCount: (commentResponse.data.comments || []).length
                };
              }
              return post;
            } catch (err) {
              console.error('Error fetching comments for post:', post.postId, err);
              return post;
            }
          })
        );
        
        // Set initial posts
        setPosts(updatedPosts);
      } else {
        console.error('Failed to fetch posts or invalid data');
        setPosts([]);
      }
    } catch (err) {
      console.error('Error fetching posts:', err);
      toast.error('Failed to fetch posts');
      setPosts([]);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchComments = async (postId: string) => {
    try {
      const response = await axios.get(`${BASE_URL}/api/comments`, {
        params: { postId },
        withCredentials: true
      });

      if (response.data.success) {
        setPosts(posts.map(p => 
          p.postId === postId
            ? { 
                ...p, 
                comments: response.data.comments,
                commentCount: response.data.comments.length 
              }
            : p
        ));
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
      toast.error('Failed to load comments');
    }
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        console.log('Checking authentication...');
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          console.log('User authenticated with ID:', response.data.userId);
          setCurrentUserId(response.data.userId);
        } else {
          console.log('No user ID found, redirecting to login');
          router.push('/login');
          return;
        }
      } catch (err) {
        console.error('Authentication error:', err);
        router.push('/login');
        return;
      }
    };

    checkAuth();
  }, [router]);

  // Separate useEffect for fetching data after authentication
  useEffect(() => {
    if (currentUserId) {
      console.log('Current user ID changed, fetching data...');
      
      // Handle both async operations with proper error handling
      const fetchData = async () => {
        try {
          await Promise.all([
            fetchUsers(),
            fetchPosts()
          ]);
        } catch (error) {
          console.error('Error fetching data:', error);
          toast.error('Failed to fetch data');
        }
      };
      
      fetchData();
    } 
  }, [currentUserId]);

  // Logout functionality is now handled by the global LogoutButton component

  // WebSocket connection
  useEffect(() => {
    let reconnectTimeout: NodeJS.Timeout;
    let heartbeatInterval: NodeJS.Timeout;
    let connectionAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 5;

    const connectWebSocket = () => {
      if (currentUserId) {
        // Check if we've exceeded reconnection attempts
        if (connectionAttempts >= MAX_RECONNECT_ATTEMPTS) {
          console.log('Maximum reconnection attempts reached. Giving up.');
          setError('Could not connect to chat server after multiple attempts. Please reload the page.');
          return;
        }
        
        connectionAttempts++;
        const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws/chat';
        
        console.log(`Attempting to connect to WebSocket (attempt ${connectionAttempts}):`, wsUrl);
        
        try {
          // Close any existing connection
          if (wsRef.current) {
            wsRef.current.close();
          }
          
          wsRef.current = new WebSocket(wsUrl);
          
          // Shorter timeout for faster feedback
          const connectionTimeout = setTimeout(() => {
            if (wsRef.current && wsRef.current.readyState !== WebSocket.OPEN) {
              console.log('WebSocket connection timeout. Server may be unavailable.');
              setError('Chat server not responding. Please try again later.');
              
              if (wsRef.current) {
                wsRef.current.close();
              }
            }
          }, 5000); // 5 second timeout
          
          wsRef.current.onopen = () => {
            console.log('WebSocket Connected Successfully!');
            clearTimeout(connectionTimeout);
            setError(null);
            connectionAttempts = 0; // Reset counter on successful connection
            
            // Set up heartbeat with retry logic
            heartbeatInterval = setInterval(() => {
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                try {
                  wsRef.current.send(JSON.stringify({ type: 'heartbeat' }));
                } catch (err) {
                  console.error('Error sending heartbeat:', err);
                }
              }
            }, 30000);
            
            // Request user list
            const ws = wsRef.current;
            if (ws && ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ type: 'getUserList' }));
              } catch (err) {
                console.error('Error requesting user list:', err);
              }
            }
          };

          wsRef.current.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              console.log('WebSocket message received:', data);
              
              if (data.type === 'error') {
                console.error('WebSocket error message:', data.content);
                return;
              }

              if (data.type === 'heartbeat') {
                // Just a ping-pong response, no need to do anything
                return;
              }

              if (data.type === 'status') {
                const statusUpdate = data.content;
                const now = Date.now();
                
                // Throttle status updates to prevent too many rerenders
                if (now - lastStatusUpdate > 300) {
                  setLastStatusUpdate(now);
                  
                  setUsers(prevUsers => {
                    return prevUsers.map(user => {
                      // Handle both string and number user IDs
                      const userId = typeof statusUpdate.userID === 'string' 
                        ? parseInt(statusUpdate.userID, 10) 
                        : statusUpdate.userID;
                        
                      if (user.userId === userId) {
                        return { ...user, status: statusUpdate.status };
                      }
                      return user;
                    });
                  });
                }
                return;
              }

              if (data.type === 'userList') {
                console.log('Received userList update:', data.content);
                
                // Map of users with their actual status from the backend
                const userStatusMap = new Map();
                if (Array.isArray(data.content)) {
                  data.content.forEach((user: any) => {
                    const userId = typeof user.userID === 'string' 
                      ? parseInt(user.userID, 10) 
                      : user.userID;
                    // Store the actual status from the backend
                    userStatusMap.set(userId, user.status || 'offline');
                    console.log(`User ${userId} status from WebSocket: ${user.status || 'offline'}`);
                  });
                }
                
                // Update existing users' status
                setUsers(prevUsers => {
                  // Create a map of existing users by ID for quick lookup
                  const existingUserMap = new Map(prevUsers.map(user => [user.userId, user]));
                  
                  // Update status of existing users with actual status from backend
                  const updatedUsers = prevUsers.map(user => {
                    const status = userStatusMap.get(user.userId);
                    return {
                      ...user,
                      // Use the actual status from backend if available, otherwise keep current status
                      status: status !== undefined ? status as 'online' | 'offline' : user.status
                    };
                  });
                  
                  return updatedUsers;
                });
                return;
              }
              
              // Handle new user registration notification
              if (data.type === 'newUser') {
                console.log('New user registered:', data.content);
                
                // Add the new user to the list with online status
                setUsers(prevUsers => {
                  // Check if user already exists to avoid duplicates
                  const userExists = prevUsers.some(user => {
                    return user.userId === data.content.userId;
                  });
                  
                  if (userExists) {
                    // If user exists, just update their status to online
                    return prevUsers.map(user => {
                      if (user.userId === data.content.userId) {
                        return { ...user, status: 'offline' as const };
                      }
                      return user;
                    });
                  }
                  
                  // Add the new user with online status
                  return [...prevUsers, {
                    userId: data.content.userId,
                    nickName: data.content.nickName,
                    firstName: data.content.firstName || '',
                    lastName: data.content.lastName || '',
                    email: data.content.email || '',
                    status: 'offline' as const,
                    avatar: data.content.avatar || ''
                  }];
                });
                return;
              }
            } catch (err) {
              console.error('Error processing WebSocket message:', err);
            }
          };

          wsRef.current.onerror = (event: Event) => {
            // Simply log the error event - the onclose handler will handle reconnection
            console.log('WebSocket error event occurred');
          };

          wsRef.current.onclose = (event) => {
            console.log(`WebSocket closed with code ${event.code}, reason: ${event.reason}`);
            clearInterval(heartbeatInterval);
            
            // Don't reconnect if closed normally or we've exceeded attempts
            if (event.code !== 1000 && connectionAttempts < MAX_RECONNECT_ATTEMPTS) {
              const delay = Math.min(1000 * connectionAttempts, 5000); // Exponential backoff with max 5s
              console.log(`Attempting to reconnect in ${delay}ms...`);
              reconnectTimeout = setTimeout(connectWebSocket, delay);
            }
          };
        } catch (error) {
          console.error('Error creating WebSocket connection:', error);
          setError('Unable to initialize chat connection');
          
          // Try again with backoff if we haven't exceeded attempts
          if (connectionAttempts < MAX_RECONNECT_ATTEMPTS) {
            const delay = Math.min(1000 * connectionAttempts, 5000);
            reconnectTimeout = setTimeout(connectWebSocket, delay);
          }
        }
      }
    };

    connectWebSocket();

    return () => {
      // Clean up
      clearTimeout(reconnectTimeout);
      clearInterval(heartbeatInterval);
      if (wsRef.current) {
        wsRef.current.close(1000, "Component unmounting");
      }
    };
  }, [currentUserId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-orange-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex">

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <main className="py-8">
          <div className="max-w-4xl mx-auto px-6">
            {/* Content Area */}
            <div className="flex space-x-8">
              {/* Feed Content */}
              <div className="flex-grow space-y-6">
                {/* Posts Feed */}
                <div className="space-y-8">
                  {posts.length === 0 ? (
                    <div className="bg-white rounded-xl p-8 shadow-lg border border-gray-100 text-center">
                      <div className="flex flex-col items-center space-y-4">
                        <span className="text-4xl">📝</span>
                        <p className="text-gray-600 text-lg">No posts yet. Create your first post!</p>
                        <button
                          onClick={() => setIsCreateModalOpen(true)}
                          className="mt-4 px-6 py-2 bg-gradient-to-r from-orange-500 to-pink-500 text-white rounded-full hover:opacity-90 transition-opacity duration-200"
                        >
                          Create Post
                        </button>
                      </div>
                    </div>
                  ) : (
                    posts.map((post: Post) => (
                      <div key={post.postId} className="bg-white rounded-xl shadow-md hover:shadow-xl transition-shadow duration-300 border border-gray-100">
                        <div className="p-6">
                          <div className="flex items-center space-x-4 mb-6">
                            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-500 to-pink-500 p-[2px]">
                              <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                                {post.avatar ? (
                                  <img
                                    src={post.avatar.startsWith('http') ? post.avatar : 
                                        post.avatar.startsWith('/') ? `${BASE_URL}${post.avatar}` : 
                                        `${BASE_URL}/uploads/avatars/${post.avatar}`}
                                    alt={post.username || 'User'}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      // Log the error for debugging
                                      console.error(`Failed to load avatar for post:`, post);
                                      // Fallback to initial if image fails to load
                                      e.currentTarget.style.display = 'none';
                                      const parent = e.currentTarget.parentElement;
                                      if (parent) {
                                        parent.innerHTML = `
                                          <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                            <span class="text-gray-600 text-xl font-medium">
                                              ${(post.username || 'U').charAt(0).toUpperCase()}
                                            </span>
                                          </div>
                                        `;
                                      }
                                    }}
                                  />
                                ) : (
                                  <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                                    <span className="text-gray-600 text-xl font-medium">
                                      {(post.username || 'U').charAt(0).toUpperCase()}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex-grow">
                              <h3 className="font-semibold text-gray-900">{post.username || 'Anonymous User'}</h3>
                              <div className="flex items-center space-x-2">
                                <p className="text-sm text-gray-500">
                                  {new Date(post.createdAt).toLocaleString()}
                                </p>
                                {post.privacyLevel !== 'public' && (
                                  <span className="text-sm text-gray-500">
                                    {post.privacyLevel === 'private' ? '🔒' : '👥'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          <p className="text-gray-800 text-lg mb-6 leading-relaxed break-all whitespace-normal overflow-wrap-anywhere max-w-full">{post.content}</p>
                          
                          {post.imagePath && (
                            <div className="mb-6 rounded-lg overflow-hidden">
                              <img
                                src={`${BASE_URL}/${post.imagePath}`}
                                alt="Post image"
                                className="w-full h-auto object-cover hover:opacity-95 transition-opacity duration-200"
                                onError={(e) => {
                                  console.error('Error loading image:', post.imagePath);
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>
                          )}

                          <div className="flex flex-col space-y-4">
                            <div className="flex items-center space-x-6 text-gray-600">
                              <button 
                                onClick={async () => {
                                  try {
                                    const response = await axios.post(
                                      `${BASE_URL}/api/posts/like`,
                                      { postID: parseInt(post.postId) }, 
                                      { withCredentials: true }
                                    );
                                    
                                    if (response.data.success) {
                                      setPosts(prevPosts => prevPosts.map(p => 
                                        p.postId === post.postId 
                                          ? { 
                                              ...p,
                                              likeCount: response.data.likeCount,
                                              dislikeCount: response.data.dislikeCount,
                                              isLiked: !p.isLiked,
                                              isDisliked: false // Backend removes dislikes when liking
                                            }
                                          : p
                                      ));
                                    }
                                  } catch (err) {
                                    console.error('Error updating like:', err);
                                    toast.error('Failed to update like');
                                  }
                                }}
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.isLiked 
                                    ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                                    : 'hover:bg-gray-100'
                                }`}
                                aria-label={post.isLiked ? 'Unlike post' : 'Like post'}
                              >
                                <span className="text-xl">{post.isLiked ? '❤️' : '🤍'}</span>
                                <span className="font-medium">{post.likeCount || 0}</span>
                              </button>
                              
                              <button 
                                onClick={async () => {
                                  try {
                                    const response = await axios.post(
                                      `${BASE_URL}/api/posts/dislike`,
                                      { postID: parseInt(post.postId) }, 
                                      { withCredentials: true }
                                    );
                                    
                                    if (response.data.success) {
                                      setPosts(prevPosts => prevPosts.map(p => 
                                        p.postId === post.postId 
                                          ? { 
                                              ...p,
                                              likeCount: response.data.likeCount,
                                              dislikeCount: response.data.dislikeCount,
                                              isDisliked: !p.isDisliked,
                                              isLiked: false // Backend removes likes when disliking
                                            }
                                          : p
                                      ));
                                    }
                                  } catch (err) {
                                    console.error('Error updating dislike:', err);
                                    toast.error('Failed to update dislike');
                                  }
                                }}
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.isDisliked 
                                    ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                                    : 'hover:bg-gray-100'
                                }`}
                                aria-label={post.isDisliked ? 'Remove dislike' : 'Dislike post'}
                              >
                                <span className="text-xl">{post.isDisliked ? '👎' : '👎🏻'}</span>
                                <span className="font-medium">{post.dislikeCount || 0}</span>
                              </button>
                              
                              <button 
                                onClick={() => {
                                  setPosts(posts.map(p => 
                                    p.postId === post.postId 
                                      ? { ...p, showComments: !p.showComments }
                                      : p
                                  ));
                                }}
                                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-colors duration-200 ${
                                  post.showComments 
                                    ? 'text-blue-500 bg-blue-50 hover:bg-blue-100' 
                                    : 'hover:bg-gray-100'
                                }`}
                              >
                                <span className="text-xl">💬</span>
                                <span className="font-medium">{post.commentCount}</span>
                              </button>
                            </div>

                            {/* Comments Section */}
                            {post.showComments && (
                              <div className="mt-6 space-y-4 bg-gray-50 rounded-xl p-6">
                                {/* Add Comment Form */}
                                <form 
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    const input = e.currentTarget.querySelector('input[name="comment"]') as HTMLInputElement;
                                    const content = input.value.trim();
                                    if (!content) {
                                      toast.error('Comment cannot be empty');
                                      return;
                                    }

                                    const wordCount = getWordCount(content);
                                    if (wordCount > wordLimit) {
                                      toast.error(`Comment cannot exceed ${wordLimit} words`);
                                      return;
                                    }

                                    try {
                                      const response = await axios.post(
                                        `${BASE_URL}/api/comments/create`,
                                        {
                                          postId: parseInt(post.postId),
                                          content: content
                                        },
                                        { withCredentials: true }
                                      );

                                      console.log('Comment creation response:', response.data);

                                      if (response.data.success) {
                                        // Create a properly formatted comment object
                                        const newComment = {
                                          commentId: response.data.comment.commentId.toString(),
                                          content: response.data.comment.content,
                                          username: response.data.comment.username,
                                          createdAt: response.data.comment.createdAt,
                                          likeCount: 0,
                                          dislikeCount: 0,
                                          isLiked: false,
                                          isDisliked: false,
                                          avatar: response.data.comment.avatar
                                        };
                                        
                                        setPosts(posts.map(p => {
                                          if (p.postId === post.postId) {
                                            const updatedPost = { 
                                              ...p, 
                                              comments: [...(p.comments || []), newComment],
                                              commentCount: (p.commentCount || 0) + 1
                                            };
                                            return updatedPost;
                                          }
                                          return p;
                                        }));
                                        
                                        // Clear input
                                        input.value = '';
                                        setCommentInputs(prev => ({ ...prev, [post.postId]: '' }));
                                        
                                        // Show success message
                                        toast.success('Comment added successfully');
                                      }
                                    } catch (err) {
                                      console.error('Error creating comment:', err);
                                      toast.error('Failed to create comment');
                                    }
                                  }}
                                  className="flex flex-col space-y-2"
                                >
                                  <div className="flex space-x-2">
                                    <input
                                      type="text"
                                      name="comment"
                                      placeholder="Write a comment..."
                                      value={commentInputs[post.postId] || ''}
                                      onChange={(e) => {
                                        const newContent = e.target.value;
                                        const wordCount = getWordCount(newContent);
                                        if (wordCount <= wordLimit) {
                                          setCommentInputs(prev => ({ ...prev, [post.postId]: newContent }));
                                        }
                                      }}
                                      className="flex-grow px-4 py-2 rounded-full bg-white border border-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                                    />
                                    <button
                                      type="submit"
                                      className="px-6 py-2 bg-gradient-to-r from-orange-500 to-pink-500 text-white rounded-full hover:opacity-90 transition-opacity duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                                      disabled={!commentInputs[post.postId]?.trim() || getWordCount(commentInputs[post.postId] || '') > wordLimit}
                                    >
                                      Post
                                    </button>
                                  </div>
                                  <div className="text-sm text-gray-500 text-right">
                                    {getWordCount(commentInputs[post.postId] || '')}/{wordLimit} words
                                  </div>
                                </form>

                                {/* Comments List */}
                                <div className="space-y-4 mt-4">
                                  {(post.comments || []).map((comment: Comment) => (
                                    <div key={comment.commentId} className="bg-white rounded-lg p-4 shadow-sm">
                                      <div className="flex items-center space-x-3 mb-2">
                                        <div className="relative">
                                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-500 to-pink-500 p-[2px]">
                                            <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                                              {comment.avatar ? (
                                                <img
                                                  src={comment.avatar.startsWith('http') ? comment.avatar : 
                                                      comment.avatar.startsWith('/') ? `${BASE_URL}${comment.avatar}` : 
                                                      `${BASE_URL}/uploads/avatars/${comment.avatar}`}
                                                  alt={comment.username || 'User'}
                                                  className="w-full h-full object-cover"
                                                  onError={(e) => {
                                                    // Log the error for debugging
                                                    console.error(`Failed to load avatar for user:`, comment);
                                                    // Fallback to initial if image fails to load
                                                    e.currentTarget.style.display = 'none';
                                                    const parent = e.currentTarget.parentElement;
                                                    if (parent) {
                                                      parent.innerHTML = `
                                                        <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                                          <span class="text-gray-600 text-xl font-medium">
                                                            ${(comment.username || 'U').charAt(0).toUpperCase()}
                                                          </span>
                                                        </div>
                                                      `;
                                                    }
                                                  }}
                                                />
                                              ) : (
                                                <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                                                  <span className="text-gray-600 text-xl font-medium">
                                                    {(comment.username || 'U').charAt(0).toUpperCase()}
                                                  </span>
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                        <div>
                                          <p className="font-medium text-sm">{comment.username || 'Anonymous User'}</p>
                                          <p className="text-xs text-gray-500">
                                            {new Date(comment.createdAt).toLocaleString()}
                                          </p>
                                        </div>
                                      </div>
                                      <p className="text-gray-800 ml-11 break-all whitespace-normal overflow-wrap-anywhere max-w-full">{comment.content}</p>
                                      <div className="flex items-center space-x-4 mt-3 ml-11">
                                        <button 
                                          onClick={async () => {
                                            try {
                                              const response = await axios.post(
                                                `${BASE_URL}/api/comments/like`,
                                                { commentID: parseInt(comment.commentId) },
                                                { withCredentials: true }
                                              );
                                              if (response.data.success) {
                                                setPosts(prevPosts =>
                                                  prevPosts.map(p => ({
                                                    ...p,
                                                    comments: (p.comments || []).map(c =>
                                                      c.commentId === comment.commentId
                                                        ? {
                                                            ...c,
                                                            likeCount: response.data.likeCount,
                                                            dislikeCount: response.data.dislikeCount,
                                                            isLiked: !c.isLiked,
                                                            isDisliked: false
                                                          }
                                                        : c
                                                    )
                                                  }))
                                                );
                                              }
                                            } catch (err) {
                                              console.error('Error updating comment like:', err);
                                              toast.error('Failed to update comment like');
                                            }
                                          }}
                                          className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                                            comment.isLiked 
                                              ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                                              : 'text-gray-500 hover:bg-gray-100'
                                          }`}
                                          aria-label={comment.isLiked ? 'Unlike comment' : 'Like comment'}
                                        >
                                          <span className="text-xl">{comment.isLiked ? '❤️' : '🤍'}</span>
                                          <span className="font-medium">{comment.likeCount || 0}</span>
                                        </button>
                                        <button 
                                          onClick={async () => {
                                            try {
                                              const response = await axios.post(
                                                `${BASE_URL}/api/comments/dislike`,
                                                { commentID: parseInt(comment.commentId) },
                                                { withCredentials: true }
                                              );
                                              if (response.data.success) {
                                                setPosts(prevPosts =>
                                                  prevPosts.map(p => ({
                                                    ...p,
                                                    comments: (p.comments || []).map(c =>
                                                      c.commentId === comment.commentId
                                                        ? {
                                                            ...c,
                                                            likeCount: response.data.likeCount,
                                                            dislikeCount: response.data.dislikeCount,
                                                            isDisliked: !c.isDisliked,
                                                            isLiked: false
                                                          }
                                                        : c
                                                    )
                                                  }))
                                                );
                                              }
                                            } catch (err) {
                                              console.error('Error updating comment dislike:', err);
                                              toast.error('Failed to update comment dislike');
                                            }
                                          }}
                                          className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                                            comment.isDisliked 
                                              ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                                              : 'text-gray-500 hover:bg-gray-100'
                                          }`}
                                          aria-label={comment.isDisliked ? 'Remove dislike' : 'Dislike comment'}
                                        >
                                          <span className="text-xl">{comment.isDisliked ? '👎' : '👎🏻'}</span>
                                          <span className="font-medium">{comment.dislikeCount || 0}</span>
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
              
              {/* Right Sidebar - Users List */}
              <div className="w-80 shrink-0">
                <div className="bg-white rounded-xl shadow-lg p-6 sticky top-8">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-semibold text-gray-900" id="users-heading">Users</h2>
                    <button
                      onClick={() => {
                        setLoading(true);
                        fetchUsers().finally(() => setLoading(false));
                      }}
                      className={`text-blue-500 hover:text-blue-600 transition-colors ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                      aria-label={loading ? "Refreshing users list..." : "Refresh users list"}
                      aria-busy={loading}
                      disabled={loading}
                    >
                      <svg className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd" />
                      </svg>
                    </button>
                  </div>
                  {error ? (
                    <div className="text-red-500 text-sm" role="alert">
                      <p>{error}</p>
                      <button
                        onClick={() => {
                          setLoading(true);
                          fetchUsers().finally(() => setLoading(false));
                        }}
                        className="mt-2 text-blue-500 hover:text-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={loading}
                        aria-label="Try loading users again"
                      >
                        Try again
                      </button>
                    </div>
                  ) : loading ? (
                    <div className="text-gray-500 text-sm flex items-center space-x-2" role="status">
                      <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      <span>Loading users...</span>
                      <span className="sr-only">Please wait while users are being loaded</span>
                    </div>
                  ) : users.length === 0 ? (
                    <p className="text-gray-500 text-sm" role="status">No users</p>
                  ) : (
                    <div className="space-y-4">
                      {users.map((user: User) => (
                        <Link 
                          key={user.userId}
                          href={`/${user.nickName || user.firstName || `user-${user.userId}`}`}
                          className="block group"
                        >
                          <div className="flex items-center space-x-3">
                            <div className="relative">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-orange-500 to-pink-500 p-[2px]">
                                <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                                  {user.avatar ? (
                                    <img
                                      src={user.avatar.startsWith('http') ? user.avatar : 
                                          user.avatar.startsWith('/') ? `${BASE_URL}${user.avatar}` : 
                                          `${BASE_URL}/uploads/avatars/${user.avatar}`}
                                      alt={user.nickName || user.firstName || 'User'}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        // Log the error for debugging
                                        console.error(`Failed to load avatar for user:`, user);
                                        // Fallback to initial if image fails to load
                                        e.currentTarget.style.display = 'none';
                                        const parent = e.currentTarget.parentElement;
                                        if (parent) {
                                          parent.innerHTML = `
                                            <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                              <span class="text-gray-600 text-xl font-medium">
                                                ${(user.nickName || user.firstName || user.username || 'U').charAt(0).toUpperCase()}
                                              </span>
                                            </div>
                                          `;
                                        }
                                      }}
                                    />
                                  ) : (
                                    <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                                      <span className="text-gray-600 text-xl font-medium">
                                        {(user.nickName || user.firstName || user.username || 'U').charAt(0).toUpperCase()}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                              {/* Online/Offline indicator */}
                              <div 
                                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                                  user.status === 'online' ? 'bg-green-500' : 'bg-gray-400'
                                }`}
                              />
                            </div>
                            <div className="flex-grow">
                              <h3 className="font-medium text-gray-900">{user.nickName || user.firstName || 'Anonymous User'}</h3>
                              <p className="text-sm text-gray-500 truncate">
                                {user.email || user.username || 'No contact info'}
                              </p>
                              <p className="text-sm text-gray-500">
                                {user.status === 'online' ? '🟢 Online' : '⚫ Offline'}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Create Post Modal */}
      <CreatePostModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onPostCreated={async () => {
          await fetchPosts();
          setIsCreateModalOpen(false);
        }}
        users={users}
      />
    </div>
  )
}