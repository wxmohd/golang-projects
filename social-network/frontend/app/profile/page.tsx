'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './profile.module.css';
import modalStyles from './modal.module.css';
import followRequestStyles from './followRequests.module.css';
import { BellIcon } from '@heroicons/react/24/solid';
import { CalendarIcon, UserPlusIcon, ArrowRightOnRectangleIcon, HomeIcon, MagnifyingGlassIcon, ChatBubbleLeftRightIcon, HeartIcon, PlusIcon, UserIcon, SunIcon, MoonIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';
import axios from 'axios';
import { showInfo, showSuccess, showError } from '../../utils/toast';
import * as Separator from '@radix-ui/react-separator';
import * as Avatar from '@radix-ui/react-avatar';
import * as Tabs from '@radix-ui/react-tabs';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || BASE_URL.replace('http://', 'ws://').replace('https://', 'wss://');

console.log('BASE_URL:', BASE_URL);
console.log('WS_URL:', WS_URL);

interface User {
  id: number;
  nickname: string;
  avatar?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
}

interface ApiResponse {
  success: boolean;
  followers?: User[];
  following?: User[];
  error?: string;
}

interface FollowRequest {
  id: number;
  followerId?: number;
  followerUsername?: string;
  follower_id?: number;
  username?: string;
  avatar?: string;
  createdAt?: string;
  created_at?: string;
  status?: string;
}

interface UserProfile {
  userID: string;
  username: string;
  firstName: string;
  lastName: string;
  bio: string;
  gender: string;
  avatar: string;
  followersCount: number;
  followingCount: number;
  isCurrentUser: boolean;
  profileVisibility: 'public' | 'private';
  verified?: boolean;
}

interface Post {
  post_id: number;
  user_id: number;
  post_content: string;
  post_created_at: string;
  privacy_level: string;
  nickname: string;
  avatar: string;
  like_count: number;
  dislike_count: number;
  user_liked: boolean;
  user_disliked: boolean;
  image_path: string | null;
  comment_count?: number;
  comments?: any[];
  username?: string;
}

interface FollowNotification {
  id: number;
  type: string;
  userId: number;
  senderId: number;
  senderUsername: string;
  senderAvatar?: string;
  createdAt: string;
  read: boolean;
  status: 'pending' | 'accepted' | 'rejected';
  message?: string;
  requestId?: number;
}

interface Comment {
  comment_id: number;
  id?: number;
  username: string;
  created_at: string;
  comment_content: string;
  content?: string;
  like_count?: number;
  dislike_count?: number;
  user_liked?: boolean;
  user_disliked?: boolean;
  user_id?: number;
  avatar?: string | null;
  commentId?: string | number;
  createdAt?: string;
  likeCount?: number;
  dislikeCount?: number;
  isLiked?: boolean;
  isDisliked?: boolean;
}

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";
  
const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatarPath.startsWith('http://') || avatarPath.startsWith('https://')) {
    return avatarPath;
  }
  
  // Remove any leading slashes to prevent double slashes
  const cleanPath = avatarPath.replace(/^\/+/, '');
  
  // Handle different path formats
  if (cleanPath.includes('uploads/avatars/')) {
    // Path already has the uploads/avatars structure
    return `${BASE_URL}/${cleanPath}`;
  } else if (cleanPath.startsWith('avatars/')) {
    // Path has avatars/ prefix but missing uploads/
    return `${BASE_URL}/uploads/${cleanPath}`;
  } else {
    // Path is just the filename
    return `${BASE_URL}/uploads/avatars/${cleanPath}`;
  }
};

// Function to get avatar URL from path
const getAvatarFromPath = (avatar: string | undefined | null) => {
  if (!avatar) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatar.startsWith('http')) return avatar;
  
  // Clean up any double slashes in the path
  const cleanPath = avatar.replace(/\/+/g, '/').replace(/^\//g, '');
  
  // Make sure we have the correct path structure
  if (cleanPath.includes('uploads/avatars/')) {
    return `${BASE_URL}/${cleanPath}`;
  } else if (cleanPath.startsWith('avatars/')) {
    return `${BASE_URL}/uploads/${cleanPath}`;
  } else {
    return `${BASE_URL}/uploads/avatars/${cleanPath}`;
  }
};

// Function to get comment avatar URL with proper path handling
const getCommentAvatarUrl = (avatar: string | null) => {
  if (!avatar) return DEFAULT_AVATAR;
  if (avatar.startsWith('http')) return avatar;
  return `${BASE_URL}/${avatar}`;
};

// Modal component with shadcn UI styling
const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 dark:bg-opacity-70 backdrop-blur-sm">
      <div className="relative w-full max-w-6xl max-h-[90vh] bg-white dark:bg-gray-800 rounded-xl shadow-2xl overflow-hidden transform transition-all duration-300 border border-gray-100 dark:border-gray-700">
        <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
        <div className="relative">
          <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-800 dark:to-gray-900">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h2>
            <button
              onClick={onClose}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 p-2"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-1 overflow-y-auto max-h-[70vh]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};


export default function ProfilePage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [postsError, setPostsError] = useState('');
  const [activeTab, setActiveTab] = useState<'posts' | 'liked'>('posts');
  const [showModal, setShowModal] = useState(false);
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [isLoadingFollowers, setIsLoadingFollowers] = useState(false);
  const [isLoadingFollowing, setIsLoadingFollowing] = useState(false);
  const [currentUserId, setCurrentUserId] = useState('');
  const [currentUserNickname, setCurrentUserNickname] = useState('');
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [postComments, setPostComments] = useState<Comment[]>([]);
  const [commentInputs, setCommentInputs] = useState<{ [key: number]: string }>({});
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [theme, setTheme] = useState('light');
  const socketRef = useRef<WebSocket | null>(null);

  // Toggle theme function
  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    
    // Update localStorage and apply theme
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
      document.documentElement.style.setProperty('--color-text-light', '#ffffff');
      document.documentElement.style.setProperty('--color-primary', '#3b82f6');
      document.documentElement.style.setProperty('--color-border', '#333333');
      document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
      document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
      document.documentElement.style.setProperty('--color-card-bg', '#1e1e1e');
      document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.3)');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
      document.documentElement.style.setProperty('--color-text-light', '#262626');
      document.documentElement.style.setProperty('--color-primary', '#0095f6');
      document.documentElement.style.setProperty('--color-border', '#dbdbdb');
      document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
      document.documentElement.style.setProperty('--color-text-primary', '#262626');
      document.documentElement.style.setProperty('--color-card-bg', '#ffffff');
      document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.1)');
    }
  };

  // Initialize theme from localStorage on component mount
  useEffect(() => {
    // Check if window is defined (client-side)
    if (typeof window !== 'undefined') {
      // Get theme from localStorage or use system preference
      const savedTheme = localStorage.getItem('theme');
      const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      
      // Apply theme
      if (savedTheme === 'dark' || (!savedTheme && systemPrefersDark)) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme', 'dark');
        setTheme('dark');
        document.documentElement.style.setProperty('--color-bg-dark', '#1a1a1a');
        document.documentElement.style.setProperty('--color-text-light', '#ffffff');
        document.documentElement.style.setProperty('--color-primary', '#3b82f6');
        document.documentElement.style.setProperty('--color-border', '#333333');
        document.documentElement.style.setProperty('--color-bg-secondary', '#121212');
        document.documentElement.style.setProperty('--color-text-primary', '#ffffff');
        document.documentElement.style.setProperty('--color-card-bg', '#1e1e1e');
        document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.3)');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme', 'light');
        setTheme('light');
        document.documentElement.style.setProperty('--color-bg-dark', '#ffffff');
        document.documentElement.style.setProperty('--color-text-light', '#262626');
        document.documentElement.style.setProperty('--color-primary', '#0095f6');
        document.documentElement.style.setProperty('--color-border', '#dbdbdb');
        document.documentElement.style.setProperty('--color-bg-secondary', '#fafafa');
        document.documentElement.style.setProperty('--color-text-primary', '#262626');
        document.documentElement.style.setProperty('--color-card-bg', '#ffffff');
        document.documentElement.style.setProperty('--color-shadow', 'rgba(0, 0, 0, 0.1)');
      }
    }
  }, []);

  // Fetch user profile data
  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        // Get current user ID from localStorage
        const userId = localStorage.getItem('userId');
        if (!userId) {
          setError('User not authenticated');
          setIsLoading(false);
          router.replace('/login');
          return;
        }

        setCurrentUserId(userId);

        // Fetch user profile data
        const response = await fetch(`${BASE_URL}/api/user/profile`, {
          method: 'GET',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          if (response.status === 401) {
            router.replace('/login');
            return;
          }
          throw new Error('Failed to fetch profile');
        }

        const data = await response.json();
        console.log('Profile data:', data);

        if (data.success) {
          // Check the structure of the response data
          const userData = data.user || data.profile || data;
          
          const userProfileData = {
            userID: String(userData.userID || userData.id || userId),
            username: userData.username || '',
            firstName: userData.firstName || userData.first_name || '',
            lastName: userData.lastName || userData.last_name || '',
            bio: userData.bio || '',
            gender: userData.gender || '',
            avatar: userData.avatar || '',
            followersCount: userData.followersCount || userData.followers_count || 0,
            followingCount: userData.followingCount || userData.following_count || 0,
            isCurrentUser: true,
            profileVisibility: userData.profileVisibility || userData.profile_visibility || 'public',
            verified: userData.verified || false
          };
          
          setUserProfile(userProfileData);
          setCurrentUser(userProfileData); // Set current user from the profile data

          // Also set the current user nickname if available
          if (userData.nickname) {
            setCurrentUserNickname(userData.nickname);
          }
        } else {
          throw new Error(data.error || 'Failed to fetch profile');
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
        setError('Failed to load profile. Please try again later.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserProfile();
    
    // Add event listener for refreshProfile event
    const handleRefreshProfile = () => {
      console.log('Received refreshProfile event, refreshing profile data');
      fetchUserProfile();
      fetchFollowersAndFollowing();
      fetchPosts();
    };
    
    window.addEventListener('refreshProfile', handleRefreshProfile);
    
    return () => {
      window.removeEventListener('refreshProfile', handleRefreshProfile);
    };
  }, [router]);

  // Function to fetch followers and following data
  const fetchFollowersAndFollowing = async () => {
    if (!userProfile?.userID) return;
    
    setIsLoadingFollowers(true);
    setIsLoadingFollowing(true);
    
    try {
      console.log('Fetching followers and following for user ID:', userProfile.userID);
      
      // Use axios instead of fetch for consistency with other components
      const followersResponse = await axios.get(`${BASE_URL}/api/followers`, {
        withCredentials: true,
        params: { userId: userProfile.userID }
      });

      const followingResponse = await axios.get(`${BASE_URL}/api/following`, {
        withCredentials: true,
        params: { userId: userProfile.userID }
      });

      console.log('Followers response:', followersResponse.data);
      console.log('Following response:', followingResponse.data);

      // Check different possible response structures
      if (followersResponse.data.success) {
        // Check if followers are in 'followers' or 'users' field
        const followersList = followersResponse.data.followers || 
                             followersResponse.data.users || 
                             [];
        setFollowers(followersList);
      } else if (Array.isArray(followersResponse.data)) {
        // Direct array response
        setFollowers(followersResponse.data);
      }
      
      setIsLoadingFollowers(false);

      if (followingResponse.data.success) {
        // Check if following are in 'following' or 'users' field
        const followingList = followingResponse.data.following || 
                             followingResponse.data.users || 
                             [];
        setFollowing(followingList);
      } else if (Array.isArray(followingResponse.data)) {
        // Direct array response
        setFollowing(followingResponse.data);
      }
      
      setIsLoadingFollowing(false);
    } catch (error) {
      console.error('Error fetching followers/following:', error);
      setIsLoadingFollowers(false);
      setIsLoadingFollowing(false);
    }
  };

  // Set up event listeners for follow-related events
  useEffect(() => {
    if (!userProfile?.userID) return;
    
    // Fetch followers and following data
    fetchFollowersAndFollowing();

    // Create a function to handle follow/unfollow events
    const handleFollowEvent = (event: Event) => {
      console.log('Follow event detected:', event.type);
      
      // Refresh followers and following data
      fetchFollowersAndFollowing();
      
      // If this is a custom event with follower details, update UI accordingly
      const customEvent = event as CustomEvent;
      if (customEvent.detail && customEvent.detail.followerId) {
        console.log('Follow event details:', customEvent.detail);
        
        // Update UI based on event type
        if (event.type === 'followRequestAccepted') {
          setFollowers(prev => [...prev, customEvent.detail]);
          toast.success('Follow request accepted');
        } else if (event.type === 'followRequestRejected') {
          toast.success('Follow request rejected');
        } else if (event.type === 'userUnfollowed') {
          setFollowers(prev => prev.filter(follower => follower.id !== customEvent.detail.followerId));
        }
      }
    };

    // Listen for custom events for follow/unfollow actions
    window.addEventListener('followStatusChanged', handleFollowEvent);
    window.addEventListener('followRequestAccepted', handleFollowEvent);
    window.addEventListener('followRequestRejected', handleFollowEvent);
    window.addEventListener('userUnfollowed', handleFollowEvent);

    return () => {
      // Clean up event listeners
      window.removeEventListener('followStatusChanged', handleFollowEvent);
      window.removeEventListener('followRequestAccepted', handleFollowEvent);
      window.removeEventListener('followRequestRejected', handleFollowEvent);
      window.removeEventListener('userUnfollowed', handleFollowEvent);
    };
  }, [userProfile?.userID]);

  // Set up WebSocket connection for real-time updates
  useEffect(() => {
    if (!userProfile?.userID) return;

    console.log('Connecting to WebSocket in ProfilePage...');
    
    // Create a WebSocket connection with the correct endpoint
    const ws = new WebSocket(`${WS_URL}/ws`);
    
    socketRef.current = ws;

    ws.onopen = () => {
      console.log('WebSocket connection established for profile updates');
      
      // Send identify message with user ID
      const userId = localStorage.getItem('userId');
      if (userId) {
        console.log('Sending identify message with userId:', userId);
        ws.send(JSON.stringify({
          type: 'identify',
          content: {
            userId: userId,
            component: 'ProfilePage',
            profileId: userProfile.userID
          }
        }));
      } else {
        console.warn('No userId found in localStorage for WebSocket identification');
      }
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        console.log('Received WebSocket event in ProfilePage:', data);
        
        // Check if the message is related to follow status changes
        if (data.type === 'follow' || data.type === 'unfollow' || 
            data.type === 'follow_request' || data.type === 'follow_accepted') {
          console.log('Received follow-related WebSocket event:', data);
          if (userProfile?.userID) {
            fetchFollowersAndFollowing();
          }
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onclose = (event) => {
      console.log('WebSocket connection closed:', event);
    };

    return () => {
      // Clean up WebSocket connection
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [userProfile?.userID]);

  // Helper function to format dates safely
  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return 'Invalid date';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return 'Invalid date';
      return date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (e) {
      console.error('Error formatting date:', e);
      return 'Invalid date';
    }
  };

  // Helper function to check if user can view content
  const canViewContent = () => {
    if (!userProfile) return false;
    // In profile page, this is always the current user
    return true;
  };

  // Function to fetch posts
  const fetchPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view posts');
        setPosts([]);
        return;
      }
      
      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }
      
      console.log(`Fetching posts for user ID:`, userProfile.userID);
      
      const response = await fetch(`${BASE_URL}/api/user/posts?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch posts`);
      }

      const data = await response.json();
      console.log(`Posts data:`, data);
      
      if (data.success) {
        setPosts(data.posts || []);
      } else {
        setPostsError(data.error || `Failed to fetch posts`);
      }
    } catch (error) {
      console.error(`Error fetching posts:`, error);
      setPostsError(`Failed to fetch posts`);
    }
  };

  // Function to fetch liked posts
  const fetchLikedPosts = async () => {
    try {
      // Check if user has permission to view posts
      if (!canViewContent()) {
        console.log('User does not have permission to view liked posts');
        setLikedPosts([]);
        return;
      }

      if (!userProfile || !userProfile.userID) {
        console.log('User profile or user ID not available');
        return;
      }

      console.log(`Fetching liked posts for user ID:`, userProfile.userID);
      
      // Use the dedicated liked posts endpoint
      const response = await fetch(`${BASE_URL}/api/user/liked-posts?userId=${userProfile.userID}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        console.error(`Failed to fetch liked posts, status: ${response.status}`);
        throw new Error(`Failed to fetch liked posts`);
      }

      const data = await response.json();
      console.log(`Liked posts data:`, data);
      
      if (data.success && Array.isArray(data.posts)) {
        setLikedPosts(data.posts);
      } else {
        console.error(`Failed to fetch liked posts: ${data.error || 'Unknown error'}`);
        setPostsError(data.error || `Failed to fetch liked posts`);
        setLikedPosts([]);
      }
    } catch (error) {
      console.error(`Error fetching liked posts:`, error);
      setPostsError(`Failed to fetch liked posts`);
      setLikedPosts([]);
    }
  };

  useEffect(() => {
    if (selectedPost) {
      console.log('Selected post changed, fetching comments for post ID:', selectedPost.post_id);
      fetchPostComments(selectedPost.post_id);
    }
  }, [selectedPost?.post_id]);

  useEffect(() => {
    if (posts.length > 0) {
      // Fetch comments for each post
      posts.forEach(post => {
        if (post.post_id && (!post.comments || post.comments.length === 0)) {
          fetchPostComments(post.post_id);
        }
      });
    }
  }, [posts.length]);

  useEffect(() => {
    if (showPostModal && commentInputRef.current) {
      commentInputRef.current.focus();
    }
  }, [showPostModal, commentInputs]);

  // Get comment ID helper function
  const getCommentId = (comment: any) => {
    return comment.comment_id || comment.id;
  };

  // Toggle post like function
  const togglePostLike = () => {
    if (!selectedPost) return;
    handleLikeDislike(selectedPost.post_id, 'like');
  };
  
  const togglePostDislike = () => {
    if (!selectedPost) return;
    handleLikeDislike(selectedPost.post_id, 'dislike');
  };
  
  // Function to handle like/dislike actions for posts
  const handleLikeDislike = async (postId: number, action: 'like' | 'dislike') => {
    try {
      const response = await fetch(`${BASE_URL}/api/posts/${action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          postId
        }),
      });
  
      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to update like/dislike');
      }
  
      // Update the selected post if it matches the one being liked/disliked
      if (selectedPost && selectedPost.post_id === postId) {
        if (action === 'like') {
          setSelectedPost({
            ...selectedPost,
            user_liked: !selectedPost.user_liked,
            user_disliked: false,
            like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count + 1,
            dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count
          });
        } else {
          setSelectedPost({
            ...selectedPost,
            user_disliked: !selectedPost.user_disliked,
            user_liked: false,
            dislike_count: selectedPost.user_disliked ? selectedPost.dislike_count - 1 : selectedPost.dislike_count + 1,
            like_count: selectedPost.user_liked ? selectedPost.like_count - 1 : selectedPost.like_count
          });
        }
      }
  
      // Refresh posts after like/dislike
      const fetchPosts = async () => {
        if (!userProfile?.userID) return;
  
        try {
          const endpoint = activeTab === 'posts' 
            ? `${BASE_URL}/api/user/posts?userId=${userProfile.userID}` 
            : `${BASE_URL}/api/posts/liked/${userProfile.userID}`;
  
          const response = await fetch(endpoint, {
            credentials: 'include'
          });
  
          if (!response.ok) {
            if (response.status === 401) {
              router.replace('/login');
              return;
            }
            throw new Error(`Failed to fetch ${activeTab}`);
          }
  
          const data = await response.json();
  
          if (data.success) {
            const posts = data.posts || [];
            if (activeTab === 'posts') {
              setPosts(posts);
              setPostsError(posts.length === 0 ? "No posts made yet" : '');
            } else {
              setLikedPosts(posts);
            }
          } else {
            throw new Error(data.error || `Failed to fetch ${activeTab}`);
          }
        } catch (error) {
          console.error(`Error fetching ${activeTab}:`, error);
          setPostsError((error as Error).message);
          if (activeTab === 'posts') {
            setPosts([]);
          } else {
            setLikedPosts([]);
          }
        }
      };
  
      fetchPosts();
    } catch (error) {
      console.error('Error updating like/dislike:', error);
    }
  };
  
  const toggleComments = async (postId: number, event: React.MouseEvent) => {
    event.stopPropagation(); // Prevent post click event
    
    // Toggle the visibility state
    // setPostsWithCommentsVisible(prev => {
    //   const newState = { ...prev };
    //   newState[postId] = !prev[postId];
    //   return newState;
    // });
    
    // If we're showing comments and they haven't been loaded yet, fetch them
    const post = posts.find(p => p.post_id === postId) || likedPosts.find(p => p.post_id === postId);
    if (post && !post.comments) {
      try {
        const response = await fetch(`${BASE_URL}/api/comments?postId=${postId}`, {
          method: 'GET',
          credentials: 'include',
        });
        
        if (response.ok) {
          const data = await response.json();
          
          // Update the post with comments
          const updatedPosts = posts.map(p => {
            if (p.post_id === postId) {
              return { ...p, comments: data.comments || [] };
            }
            return p;
          });
          setPosts(updatedPosts);
          
          // Also update liked posts if necessary
          const updatedLikedPosts = likedPosts.map(p => {
            if (p.post_id === postId) {
              return { ...p, comments: data.comments || [] };
            }
            return p;
          });
          setLikedPosts(updatedLikedPosts);
        }
      } catch (error) {
        console.error('Error fetching comments:', error);
      }
    }
  };
  
  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedPost || !commentInputs[selectedPost.post_id]?.trim()) return;
    
    setIsSubmittingComment(true);
    
    try {
      const response = await axios.post(
        `${BASE_URL}/api/comments/create`,
        {
          postId: Number(selectedPost.post_id),
          content: commentInputs[selectedPost.post_id].trim(),
        },
        {
          withCredentials: true,
        }
      );
      
      if (response.status === 201 || response.data.success) {
        // Clear input but maintain the reference to the input field
        setCommentInputs(prev => ({ ...prev, [selectedPost.post_id]: '' }));
        
        // Show success message
        showSuccess('Comment added successfully');
        
        // Fetch the latest comments
        fetchPostComments(selectedPost.post_id);
      }
    } catch (err) {
      console.error('Error submitting comment:', err);
      showError('Failed to submit comment. Please try again.');
    } finally {
      setIsSubmittingComment(false);
    }
  };
  
  const getWordCount = (text: string): number => {
    return text.trim().split(/\s+/).length;
  };

  // Function to fetch comments for a selected post
  const fetchPostComments = async (postId: number) => {
    try {
      console.log('Fetching comments for post:', postId);
      
      // Use template string to add the postId directly to the URL
      const response = await axios.get(`${BASE_URL}/api/comments?postId=${postId}`, {
        withCredentials: true
      });
      
      console.log('Comments API response:', response.data);
      
      // Handle different response formats from the API
      let commentsData = [];
      if (response.data.success && Array.isArray(response.data.comments)) {
        commentsData = response.data.comments;
      } else if (Array.isArray(response.data)) {
        commentsData = response.data;
      } else if (response.data.success && response.data.comments) {
        commentsData = response.data.comments;
      }
      
      console.log('Parsed comments data:', commentsData);
      
      // Normalize comment data to ensure consistent field names
      const normalizedComments = commentsData.map(comment => ({
        id: comment.id || comment.comment_id || comment.commentId,
        comment_id: comment.comment_id || comment.id || comment.commentId,
        commentId: comment.commentId || comment.comment_id || comment.id,
        username: comment.username || 'Anonymous',
        created_at: comment.created_at || comment.createdAt || new Date().toISOString(),
        createdAt: comment.createdAt || comment.created_at || new Date().toISOString(),
        content: comment.content || comment.comment_content,
        comment_content: comment.comment_content || comment.content,
        like_count: comment.like_count || comment.likeCount || 0,
        likeCount: comment.likeCount || comment.like_count || 0,
        dislike_count: comment.dislike_count || comment.dislikeCount || 0,
        dislikeCount: comment.dislikeCount || comment.dislike_count || 0,
        user_liked: comment.user_liked || comment.isLiked || false,
        isLiked: comment.isLiked || comment.user_liked || false,
        user_disliked: comment.user_disliked || comment.isDisliked || false,
        isDisliked: comment.isDisliked || comment.user_disliked || false,
        user_id: comment.user_id || 0,
        avatar: comment.avatar || null
      }));
      
      // Update the selected post with the fetched comments
      setSelectedPost(prevPost => {
        if (prevPost && prevPost.post_id === postId) {
          return {
            ...prevPost,
            comments: normalizedComments,
            comment_count: normalizedComments.length
          };
        }
        return prevPost;
      });
      
      // Also update the post in the posts array
      setPosts(prevPosts => prevPosts.map(post => {
        if (post.post_id === postId) {
          return {
            ...post,
            comments: normalizedComments,
            comment_count: normalizedComments.length
          };
        }
        return post;
      }));
      
      // Update in liked posts if present
      setLikedPosts(prevPosts => prevPosts.map(post => {
        if (post.post_id === postId) {
          return {
            ...post,
            comments: normalizedComments,
            comment_count: normalizedComments.length
          };
        }
        return post;
      }));
      
      setPostComments(normalizedComments);
    } catch (error) {
      console.error('Error fetching comments:', error);
      showError('Failed to load comments');
    }
  };

  useEffect(() => {
    if (userProfile?.userID) {
      if (activeTab === 'posts') {
        fetchPosts();
      } else if (activeTab === 'liked') {
        fetchLikedPosts();
      }
    }
  }, [activeTab, userProfile?.userID]);

  const PostModal = () => {
    if (!selectedPost) return null;

    return (
      <Modal isOpen={showPostModal} onClose={closePostModal} title="Post Details">
        <div className={`flex flex-col h-full max-w-7xl w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-xl overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 ${selectedPost.image_path ? 'md:flex-row' : ''}`}>
          {/* Post content - Image or Text */}
          {selectedPost.image_path ? (
            // If there's an image, show it in the left column (3/5 width)
            <div className="w-full md:w-3/5 bg-gray-900 flex items-center justify-center relative overflow-hidden">
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
              
              <Image
                src={`${BASE_URL}/${selectedPost.image_path}`}
                alt="Post"
                width={1080}
                height={1080}
                className="w-full h-auto object-cover"
              />
            </div>
          ) : (
            // If it's a text-only post, show a Twitter-like header with user info and post content
            <div className="w-full bg-white dark:bg-gray-800 p-6 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-start space-x-3 mb-4">
                <div className="flex-shrink-0">
                  <Image
                    src={getAvatarFromPath(selectedPost.avatar)}
                    alt={selectedPost.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                
                <div>
                  <p className="font-medium text-sm">{selectedPost.nickname || 'Anonymous User'}</p>
                  <p className="text-xs text-gray-500">
                    {new Date(selectedPost.post_created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white leading-relaxed whitespace-pre-wrap break-words">
                {selectedPost.post_content}
              </div>
            </div>
          )}

          {/* Right side - Comments and Interactions */}
          <div className={`w-full ${selectedPost.image_path ? 'md:w-2/5' : ''} flex flex-col max-h-[80vh]`}>
            {/* Post Header - Only show for image posts since text posts already have the header */}
            {selectedPost.image_path && (
              <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
                <div className="flex items-center space-x-3">
                  <div className="relative h-8 w-8 flex-shrink-0">
                    <Image
                      src={getAvatarFromPath(selectedPost.avatar)}
                      alt={selectedPost.nickname || 'User'}
                      width={32}
                      height={32}
                      className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                    />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedPost.nickname || 'User'}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">@{selectedPost.username || selectedPost.nickname}</span>
                  </div>
                </div>
              </div>
            )}

          {/* Comments Section */}
          <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex-1 overflow-y-auto">
            <h3 className="font-medium text-gray-900 dark:text-white mb-4">Comments</h3>
            <div className="space-y-4 max-h-60 overflow-y-auto">
              {selectedPost.comments && selectedPost.comments.length > 0 ? (
                selectedPost.comments.map((comment) => (
                  <div key={comment.id || comment.comment_id || comment.commentId} className="bg-white dark:bg-gray-700 p-4 rounded-lg shadow-sm group hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600">
                    <div className="flex items-center space-x-3 mb-2">
                      <div className="w-8 h-8 rounded-full overflow-hidden">
                        {comment.avatar ? (
                          <Image
                            src={getCommentAvatarUrl(comment.avatar)}
                            alt={comment.username || 'User'}
                            width={32}
                            height={32}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                            <span className="text-sm font-semibold text-white">
                              {(comment.username || 'U').charAt(0).toUpperCase()}
                            </span>
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{comment.username || 'Anonymous User'}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(comment.created_at || comment.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <p className="text-gray-800 ml-11 break-all whitespace-normal overflow-wrap-anywhere max-w-full">
                      {comment.content || comment.comment_content}
                    </p>
                    <div className="flex items-center space-x-4 mt-3 ml-11">
                      <button 
                        onClick={() => toggleCommentLike(getCommentId(comment))}
                        className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                          comment.user_liked || comment.isLiked
                            ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                            : 'text-gray-500 hover:bg-gray-100'
                        }`}
                        aria-label={(comment.user_liked || comment.isLiked) ? 'Unlike comment' : 'Like comment'}
                      >
                        <span className="text-xl">{(comment.user_liked || comment.isLiked) ? '❤️' : '🤍'}</span>
                        <span className="font-medium">{comment.like_count || comment.likeCount || 0}</span>
                      </button>
                      <button 
                        onClick={() => toggleCommentDislike(getCommentId(comment))}
                        className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm transition-colors duration-200 ${
                          comment.user_disliked || comment.isDisliked
                            ? 'text-gray-700 bg-gray-100 hover:bg-gray-200' 
                            : 'text-gray-500 hover:bg-gray-100'
                        }`}
                        aria-label={(comment.user_disliked || comment.isDisliked) ? 'Remove dislike' : 'Dislike comment'}
                      >
                        <span className="text-xl">{(comment.user_disliked || comment.isDisliked) ? '👎' : '👎🏻'}</span>
                        <span className="font-medium">{comment.dislike_count || comment.dislikeCount || 0}</span>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  No comments yet. Be the first to comment!
                </div>
              )}
            </div>
          </div>

          {/* Post Actions */}
          <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
            <div className="flex space-x-6">
              <button
                onClick={() => handlePostLike(selectedPost.post_id)}
                className={`flex items-center space-x-1 hover:text-red-500 dark:hover:text-red-500 transition-colors interactive-element ${selectedPost.user_liked ? 'text-red-500 dark:text-red-400' : 'text-gray-600 dark:text-gray-300'}`}
              >
                <span className="text-xl">{selectedPost.user_liked ? '❤️' : '🤍'}</span>
                <span>{selectedPost.like_count}</span>
              </button>

              <button
                onClick={() => handlePostDislike(selectedPost.post_id)}
                className={`flex items-center space-x-1 hover:text-gray-700 dark:hover:text-gray-400 transition-colors interactive-element ${selectedPost.user_disliked ? 'text-gray-700 dark:text-gray-400' : 'text-gray-600 dark:text-gray-300'}`}
              >
                <span className="text-xl">{selectedPost.user_disliked ? '👎' : '👎🏻'}</span>
                <span>{selectedPost.dislike_count}</span>
              </button>
            </div>
            <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
              <span className="font-medium">{selectedPost.like_count} likes</span>
              <span className="mx-2">·</span>
              <span className="font-medium">{selectedPost.dislike_count} dislikes</span>
            </div>
          </div>

          {/* Comment Input */}
          <form onSubmit={handleCommentSubmit} className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
            <div className="flex items-center space-x-2">
              <div className="relative h-8 w-8 flex-shrink-0">
                <Image
                  src={currentUser?.avatar ? getAvatarFromPath(currentUser.avatar) : DEFAULT_AVATAR}
                  alt="Your avatar"
                  width={32}
                  height={32}
                  className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  unoptimized={true}
                />
              </div>
              <input
                type="text"
                name="comment"
                placeholder="Add a comment..."
                ref={commentInputRef}
                value={selectedPost ? (commentInputs[selectedPost.post_id] || '') : ''}
                onChange={(e) => {
                  if (!selectedPost) return;
                  
                  const newValue = e.target.value;
                  // Use functional update to ensure we don't lose state
                  setCommentInputs(prev => ({
                    ...prev,
                    [selectedPost.post_id]: newValue.slice(0, 150) // Limit to 150 characters
                  }));
                }}
                className="flex-1 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:text-white"
              />
              <button
                type="submit"
                disabled={!selectedPost || !(commentInputs[selectedPost.post_id]?.trim()) || isSubmittingComment || (selectedPost && commentInputs[selectedPost.post_id]?.length > 150)}
                className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white px-4 py-2 rounded-full disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm interactive-element"
              >
                {isSubmittingComment ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path>
                  </svg>
                )}
              </button>
            </div>
            {selectedPost && commentInputs[selectedPost.post_id]?.length > 0 && (
              <div className="mt-2 text-xs text-right text-gray-500 dark:text-gray-400">
                {commentInputs[selectedPost.post_id]?.length}/150 characters
              </div>
            )}
          </form>
        </div>
        </div>
      </Modal>
    );
  };

  const renderContent = () => {
    if (activeTab === 'posts') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {posts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarFromPath(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || 'User'}
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">@{post.username || post.nickname}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostLike(post.post_id);
                    }}
                    className={`flex items-center space-x-2 ${
                      post.user_liked ? 'text-red-500' : 'text-gray-500 hover:text-red-500'
                    } transition-colors`}
                  >
                    <span className="text-xl">{post.user_liked ? '❤️' : '🤍'}</span>
                    <span>{post.like_count || 0}</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostDislike(post.post_id);
                    }}
                    className={`flex items-center space-x-2 ${
                      post.user_disliked ? 'text-gray-700' : 'text-gray-500 hover:text-gray-700'
                    } transition-colors`}
                  >
                    <span className="text-xl">{post.user_disliked ? '👎' : '👎🏻'}</span>
                    <span>{post.dislike_count || 0}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
          {posts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="bg-gray-100 dark:bg-gray-800 rounded-full p-4 mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-gray-400 dark:text-gray-500" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.904 0 .715.211 1.413.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path>
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">No posts yet</h3>
              <p className="text-gray-500 dark:text-gray-400">Your posts will appear here</p>
            </div>
          )}
        </div>
      );
    } else if (activeTab === 'liked') {
      return (
        <div className="flex flex-col items-center max-w-2xl mx-auto px-4 space-y-6">
          {likedPosts.map((post) => (
            <div 
              key={post.post_id} 
              className="w-full max-w-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 cursor-pointer post-container"
              onClick={() => handlePostClick(post)}
            >
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              <div className="flex items-center space-x-3 p-4 border-b border-gray-100 dark:border-gray-700">
                <div className="relative h-10 w-10">
                  <Image
                    src={getAvatarFromPath(post.avatar)}
                    alt={post.nickname || 'User'}
                    width={40}
                    height={40}
                    className="rounded-full border-2 border-white dark:border-gray-800 shadow-sm"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex items-center">
                    <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
                      {post.nickname || 'User'}
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">@{post.username || post.nickname}</p>
                </div>
              </div>
              
              <div className="p-4 text-gray-800 dark:text-white">
                {post.post_content}
              </div>
              
              {post.image_path && (
                <div className="relative w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
                  <Image
                    src={`${BASE_URL}/${post.image_path}`}
                    alt="Post"
                    width={1080}
                    height={1080}
                    className="w-full h-auto object-cover"
                  />
                </div>
              )}
              
              <div className="flex justify-between items-center p-4 bg-gray-50 dark:bg-gray-800 backdrop-blur-sm">
                <div className="flex space-x-4">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostLike(post.post_id);
                    }}
                    className={`flex items-center space-x-2 ${
                      post.user_liked ? 'text-red-500' : 'text-gray-500 hover:text-red-500'
                    } transition-colors`}
                  >
                    <span className="text-xl">{post.user_liked ? '❤️' : '🤍'}</span>
                    <span>{post.like_count || 0}</span>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePostDislike(post.post_id);
                    }}
                    className={`flex items-center space-x-2 ${
                      post.user_disliked ? 'text-gray-700' : 'text-gray-500 hover:text-gray-700'
                    } transition-colors`}
                  >
                    <span className="text-xl">{post.user_disliked ? '👎' : '👎🏻'}</span>
                    <span>{post.dislike_count || 0}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
          {likedPosts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="bg-gray-100 dark:bg-gray-800 rounded-full p-4 mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-gray-400 dark:text-gray-500" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.904 0 .715.211 1.413.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path>
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">No liked posts yet</h3>
              <p className="text-gray-500 dark:text-gray-400">Posts you like will appear here</p>
            </div>
          )}
        </div>
      );
    } else {
      return null;
    }
  };

  if (isLoading) {
    return <div className="flex justify-center items-center h-64 dark:text-gray-200">
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
    </div>;
  }

  if (error) {
    return <div className={styles.error}>{error}</div>;
  }

  if (!userProfile) {
    return <div className={styles.error}>Profile not found</div>;
  }

  // Add a test button to send a follow event for debugging
  const testFollowEvent = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      console.log('Testing follow event...');
      // Send a test follow event
      const testEvent = {
        type: 'follow',
        content: {
          followerUserId: parseInt(currentUserId),
          followerUsername: 'Current User',
          targetUserId: parseInt(currentUserId) + 1, // Some other user ID
          targetUsername: 'Test User',
          status: 'pending',
          timestamp: Date.now()
        }
      };
      
      socketRef.current.send(JSON.stringify(testEvent));
      console.log('Sent test event:', testEvent);
    } else {
      console.log('WebSocket not connected, cannot send test event');
      showError('WebSocket not connected');
    }
  };

  const handlePostClick = (post: Post) => {
    setSelectedPost(post);
    setShowPostModal(true);
  };

  const closePostModal = () => {
    setShowPostModal(false);
    setSelectedPost(null);
  };

  const handleFollowRequest = async () => {
    try {
      const response = await fetch(`${BASE_URL}/api/follow`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          targetUserId: userProfile.userID,
        }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        throw new Error('Failed to send follow request');
      }

      const data = await response.json();

      if (data.success) {
        setFollowStatus('pending');
        showSuccess('Follow request sent successfully');
      } else {
        throw new Error(data.error || 'Failed to send follow request');
      }
    } catch (error) {
      console.error('Error sending follow request:', error);
      showError('Failed to send follow request');
    }
  };

  const handleFollowersClick = () => {
    setActiveTab('followers');
    setShowModal(true);
  };

  const handleFollowingClick = () => {
    setActiveTab('following');
    setShowModal(true);
  };

  const toggleCommentLike = async (commentId: number) => {
    try {
      // Make sure we have the selected post ID
      if (!selectedPost) return;
      
      // Find the current comment to check its state
      const comment = selectedPost.comments?.find(c => getCommentId(c) === commentId);
      if (!comment) return;
      
      // If already liked, we want to remove the like (not toggle to dislike)
      const isRemovingLike = comment.user_liked || comment.isLiked;
      
      const response = await axios.post(`${BASE_URL}/api/comments/like`, {
        commentId: commentId,
        postId: selectedPost.post_id,
        remove: isRemovingLike
      }, { withCredentials: true });
      
      if (response.status === 200) {
        // Update UI optimistically
        const updateCommentInState = (comment: any) => {
          if (getCommentId(comment) === commentId) {
            return {
              ...comment,
              like_count: isRemovingLike ? Math.max(0, (comment.like_count || 0) - 1) : (comment.like_count || 0) + 1,
              likeCount: isRemovingLike ? Math.max(0, (comment.likeCount || 0) - 1) : (comment.likeCount || 0) + 1,
              user_liked: !isRemovingLike,
              isLiked: !isRemovingLike,
              // Only remove dislike if adding a like
              dislike_count: !isRemovingLike && (comment.user_disliked || comment.isDisliked) ? 
                Math.max(0, (comment.dislike_count || 0) - 1) : (comment.dislike_count || 0),
              dislikeCount: !isRemovingLike && (comment.user_disliked || comment.isDisliked) ? 
                Math.max(0, (comment.dislikeCount || 0) - 1) : (comment.dislikeCount || 0),
              user_disliked: !isRemovingLike ? false : comment.user_disliked,
              isDisliked: !isRemovingLike ? false : comment.isDisliked
            };
          }
          return comment;
        };
        
        // Update in all relevant state variables
        setSelectedPost(prevPost => prevPost ? {...prevPost, comments: prevPost.comments?.map(updateCommentInState)} : prevPost);
        setPosts(prevPosts => prevPosts.map(post => 
          post.post_id === selectedPost.post_id 
            ? {...post, comments: post.comments?.map(updateCommentInState)} 
            : post
        ));
        setLikedPosts(prevPosts => prevPosts.map(post => 
          post.post_id === selectedPost.post_id 
            ? {...post, comments: post.comments?.map(updateCommentInState)} 
            : post
        ));
      }
    } catch (error) {
      console.error('Error toggling comment like:', error);
      toast.error('Failed to update like. Please try again.');
    }
  };
  
  const toggleCommentDislike = async (commentId: number) => {
    try {
      // Make sure we have the selected post ID
      if (!selectedPost) return;
      
      // Find the current comment to check its state
      const comment = selectedPost.comments?.find(c => getCommentId(c) === commentId);
      if (!comment) return;
      
      // If already disliked, we want to remove the dislike (not toggle to like)
      const isRemovingDislike = comment.user_disliked || comment.isDisliked;
      
      const response = await axios.post(`${BASE_URL}/api/comments/dislike`, {
        commentId: commentId,
        postId: selectedPost.post_id,
        remove: isRemovingDislike
      }, { withCredentials: true });
      
      if (response.status === 200) {
        // Update UI optimistically
        const updateCommentInState = (comment: any) => {
          if (getCommentId(comment) === commentId) {
            return {
              ...comment,
              dislike_count: isRemovingDislike ? Math.max(0, (comment.dislike_count || 0) - 1) : (comment.dislike_count || 0) + 1,
              dislikeCount: isRemovingDislike ? Math.max(0, (comment.dislikeCount || 0) - 1) : (comment.dislikeCount || 0) + 1,
              user_disliked: !isRemovingDislike,
              isDisliked: !isRemovingDislike,
              // Only remove like if adding a dislike, not when removing a dislike
              like_count: !isRemovingDislike && (comment.user_liked || comment.isLiked) ? 
                Math.max(0, (comment.like_count || 0) - 1) : (comment.like_count || 0),
              likeCount: !isRemovingDislike && (comment.user_liked || comment.isLiked) ? 
                Math.max(0, (comment.likeCount || 0) - 1) : (comment.likeCount || 0),
              user_liked: !isRemovingDislike ? false : comment.user_liked,
              isLiked: !isRemovingDislike ? false : comment.isLiked
            };
          }
          return comment;
        };
        
        // Update in all relevant state variables
        setSelectedPost(prevPost => prevPost ? {...prevPost, comments: prevPost.comments?.map(updateCommentInState)} : prevPost);
        setPosts(prevPosts => prevPosts.map(post => 
          post.post_id === selectedPost.post_id 
            ? {...post, comments: post.comments?.map(updateCommentInState)} 
            : post
        ));
        setLikedPosts(prevPosts => prevPosts.map(post => 
          post.post_id === selectedPost.post_id 
            ? {...post, comments: post.comments?.map(updateCommentInState)} 
            : post
        ));
      }
    } catch (error) {
      console.error('Error toggling comment dislike:', error);
      toast.error('Failed to update dislike. Please try again.');
    }
  };

  const openCommentPopup = (post: Post) => {
    setSelectedPost(post);
    setShowPostModal(true);
  };

  const closeCommentPopup = () => {
    setShowPostModal(false);
  };

  // Function to handle post like
  const handlePostLike = async (postId: number) => {
    try {
      const response = await axios.post(
        `${BASE_URL}/api/posts/like`,
        { postId },
        { withCredentials: true }
      );
      
      if (response.data.success) {
        // Update posts state with the updated like status
        setPosts(prevPosts =>
          prevPosts.map(post => {
            if (post.post_id === postId) {
              return {
                ...post,
                like_count: response.data.likeCount,
                dislike_count: response.data.dislikeCount,
                user_liked: response.data.userLiked,
                user_disliked: response.data.userDisliked
              };
            }
            return post;
          })
        );
        
        // Update liked posts state if needed
        setLikedPosts(prevPosts =>
          prevPosts.map(post => {
            if (post.post_id === postId) {
              return {
                ...post,
                like_count: response.data.likeCount,
                dislike_count: response.data.dislikeCount,
                user_liked: response.data.userLiked,
                user_disliked: response.data.userDisliked
              };
            }
            return post;
          })
        );
        
        // Update selected post if it's the one being liked
        if (selectedPost && selectedPost.post_id === postId) {
          setSelectedPost({
            ...selectedPost,
            like_count: response.data.likeCount,
            dislike_count: response.data.dislikeCount,
            user_liked: response.data.userLiked,
            user_disliked: response.data.userDisliked
          });
        }
      }
    } catch (error) {
      console.error('Error liking post:', error);
      showError('Failed to like post');
    }
  };
  
  // Function to handle post dislike
  const handlePostDislike = async (postId: number) => {
    try {
      const response = await axios.post(
        `${BASE_URL}/api/posts/dislike`,
        { postId },
        { withCredentials: true }
      );
      
      if (response.data.success) {
        // Update posts state with the updated dislike status
        setPosts(prevPosts =>
          prevPosts.map(post => {
            if (post.post_id === postId) {
              return {
                ...post,
                like_count: response.data.likeCount,
                dislike_count: response.data.dislikeCount,
                user_liked: response.data.userLiked,
                user_disliked: response.data.userDisliked
              };
            }
            return post;
          })
        );
        
        // Update liked posts state if needed
        setLikedPosts(prevPosts =>
          prevPosts.map(post => {
            if (post.post_id === postId) {
              return {
                ...post,
                like_count: response.data.likeCount,
                dislike_count: response.data.dislikeCount,
                user_liked: response.data.userLiked,
                user_disliked: response.data.userDisliked
              };
            }
            return post;
          })
        );
        
        // Update selected post if it's the one being disliked
        if (selectedPost && selectedPost.post_id === postId) {
          setSelectedPost({
            ...selectedPost,
            like_count: response.data.likeCount,
            dislike_count: response.data.dislikeCount,
            user_liked: response.data.userLiked,
            user_disliked: response.data.userDisliked
          });
        }
      }
    } catch (error) {
      console.error('Error disliking post:', error);
      showError('Failed to dislike post');
    }
  };

  return (
    <div className={`${styles.container} ${theme === 'dark' ? 'dark' : ''}`}>
      <main className={styles.main}>
        {isLoading ? (
          <div className="flex justify-center items-center h-64 dark:text-gray-200">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
          </div>
        ) : error ? (
          <div className={styles.error}>{error}</div>
        ) : userProfile ? (
          <div className={styles.profileContainer}>
            {/* Profile Header with styling copied from [username]/page.tsx */}
            <div className="w-full bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-800 rounded-xl shadow-lg overflow-hidden transition-all duration-300 border border-gray-100 dark:border-gray-700 mb-6 transform hover:shadow-xl dark:shadow-black/40 profile-header">
              {/* Background pattern/decoration */}
              <div className="absolute inset-0 bg-pattern opacity-5 dark:opacity-10"></div>
              
              {/* Profile banner */}
              <div className="h-40 bg-gradient-to-r from-blue-400 to-indigo-500 dark:from-blue-700 dark:to-indigo-900 relative overflow-hidden">
                <div className="absolute inset-0 bg-grid-pattern opacity-10 dark:opacity-30"></div>
              </div>
              
              <div className="flex flex-col md:flex-row p-6 gap-6 relative">
                {/* Avatar section - positioned to overlap the banner */}
                <div className="flex justify-center md:justify-start -mt-16 md:-mt-20 z-10 relative">
                  <div className="relative w-32 h-32 rounded-full border-4 border-white dark:border-gray-700 overflow-hidden shadow-lg">
                    <Image
                      src={getAvatarFromPath(userProfile?.avatar)} 
                      alt={`${userProfile?.firstName} ${userProfile?.lastName}`} 
                      className="w-full h-full object-cover"
                      width={128} height={128}
                    />
                    {userProfile?.verified && (
                      <div className="absolute bottom-0 right-0 bg-blue-500 dark:bg-blue-600 p-1 rounded-full border-2 border-white dark:border-gray-900">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1.5 0 010 2.586l-8 8a1.5 1.5 0 01-2.586 0l-4-4a1.5 1.5 0 012.586-2.586L8 12.586l7.293-7.293a1.5 1.5 0 011.414 0z" />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Profile info section */}
                <div className="flex-1 flex flex-col mt-4 md:mt-0">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                    <div className="flex flex-col">
                      <div className="flex items-center">
                        <h1 className="text-2xl font-bold text-gray-800 dark:text-white">
                          {userProfile?.firstName} {userProfile?.lastName}
                        </h1>
                      </div>
                      <p className="text-gray-500 dark:text-gray-400 mt-1">@{userProfile?.username}</p>
                    </div>
                    
                    {/* Edit Profile button - only shown on own profile */}
                    <div className="mt-3 md:mt-0">
                      <Link
                        href="/profile/edit"
                        className="px-6 py-2 rounded-full transition-all duration-200 font-medium bg-gray-200 hover:bg-gray-300 text-gray-700 dark:bg-gray-600 dark:hover:bg-gray-500 dark:text-gray-200"
                      >
                        Edit Profile
                      </Link>
                    </div>
                  </div>
                  
                  {/* Bio section */}
                  <div className="mb-4 text-gray-700 dark:text-gray-300">
                    <p>{userProfile?.bio}</p>
                  </div>
                  
                  {/* Stats section with interactive hover effects */}
                  <div className="flex justify-around p-3 bg-white dark:bg-gray-800 rounded-lg shadow-sm">
                    <div className="flex flex-col items-center transition-transform duration-200 hover:scale-110">
                      <span className="font-semibold text-gray-800 dark:text-white text-xl">{posts.length}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Posts</span>
                    </div>
                    
                    <div 
                      className="flex flex-col items-center transition-transform duration-200 hover:scale-110 cursor-pointer"
                      onClick={handleFollowersClick}
                    >
                      <span className="font-semibold text-gray-800 dark:text-white text-xl">{followers.length}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Followers</span>
                    </div>
                    
                    <div 
                      className="flex flex-col items-center transition-transform duration-200 hover:scale-110 cursor-pointer"
                      onClick={handleFollowingClick}
                    >
                      <span className="font-semibold text-gray-800 dark:text-white text-xl">{following.length}</span>
                      <span className="text-sm text-gray-500 dark:text-gray-400">Following</span>
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Tabs */}
              <div className="w-full bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
                <div className="flex">
                  <button
                    onClick={() => {
                      setActiveTab('posts');
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative tab-button ${activeTab === 'posts' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.904 0 .715.211 1.413.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path>
                      </svg>
                      <span className={activeTab === 'posts' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Posts</span>
                    </div>
                    {activeTab === 'posts' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab('liked');
                    }}
                    className={`flex-1 py-4 px-4 text-center font-medium transition-colors duration-200 relative tab-button ${activeTab === 'liked' ? 'text-gray-800 dark:text-white border-b-2 border-blue-500 dark:border-blue-500 active' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'}`}
                  >
                    <div className="flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 24 24" fill="currentColor">
                        <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
                      </svg>
                      <span className={activeTab === 'liked' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}>Liked</span>
                    </div>
                    {activeTab === 'liked' && (
                      <div className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-500 dark:bg-blue-400"></div>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {showModal && (activeTab === 'followers' || activeTab === 'following') && (
                <Modal
                  isOpen={showModal}
                  onClose={() => {
                    setShowModal(false);
                    setActiveTab('posts');
                  }}
                  title={activeTab === 'followers' ? 'Followers' : 'Following'}
                >
                  <div className="space-y-3 p-4">
                    {(activeTab === 'followers' ? followers : following).length === 0 ? (
                      <div className="py-8 text-center">
                        <div className="mx-auto w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-gray-400 dark:text-gray-500" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.904 0 .715.211 1.413.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path>
                          </svg>
                        </div>
                        <p className="text-gray-500 dark:text-gray-400 font-medium">
                          {activeTab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                        </p>
                      </div>
                    ) : (
                      (activeTab === 'followers' ? followers : following).map((user) => (
                        <Link 
                          key={user.id} 
                          href={String(user.id) === currentUserId ? '/profile' : `/${user.username}`}
                          className="flex items-center p-3 bg-white dark:bg-gray-700 rounded-xl shadow-sm hover:shadow-md transition-all duration-200 border border-gray-100 dark:border-gray-600 group hover:bg-blue-50 dark:hover:bg-gray-600"
                        >
                          <div className="flex-shrink-0">
                            <div className="relative w-12 h-12 rounded-full border-2 border-white dark:border-gray-900 shadow-sm">
                              <Image
                                src={getAvatarFromPath(user.avatar || '')}
                                alt={`${user.nickname || user.username}'s avatar`}
                                fill
                                className="object-cover rounded-full"
                              />
                            </div>
                          </div>
                          
                          <div className="ml-3 flex-1">
                            <div className="flex flex-col">
                              <div className="flex items-center">
                                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                                  {user.nickname || user.username}
                                </h3>
                              </div>
                              <p className="text-xs text-gray-500 dark:text-gray-400">
                                @{user.username}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </Modal>
              )}
              {renderContent()}
            </div>
          </div>
        ) : null}
      </main>
      
      {/* Post Modal */}
      <PostModal />
    </div>
  );
}