'use client'

import { Card, CardBody, Button, Input } from "@nextui-org/react";
import { useState, useEffect } from "react";
import axios from "axios";
import { HeartIcon, ChatBubbleLeftIcon, HandThumbDownIcon } from "@heroicons/react/24/outline";

interface Comment {
    id: number;
    userId: number;
    content: string;
    createdAt: string;
    nickname: string;
    avatar?: string;
    likes: number;
    dislikes: number;
    userReaction: string | null;
}

interface Post {
    id: number;
    userId: number;
    content: string;
    createdAt: string;
    nickname: string;
    avatar?: string;
    likes: number;
    dislikes: number;
    userReaction: string | null;
    comments?: Comment[];
    groupId: number;
}

interface GroupPostsProps {
    posts: Post[];
    currentUserId: number | null;
    onPostsChange: () => void;
    groupId: number;
    socket: WebSocket | null;
}

interface ReactionButtonsProps {
    likes: number;
    dislikes: number;
    userReaction: string | null;
    onReact: (type: 'like' | 'dislike') => Promise<void>;
    className?: string;
}

const ReactionButtons = ({ likes, dislikes, userReaction, onReact, className = '' }: ReactionButtonsProps) => {
    const handleReaction = async (type: 'like' | 'dislike') => {
        try {
            await onReact(type);
        } catch (error) {
            console.error('Error handling reaction:', error);
        }
    };

    return (
        <div className={`flex items-center gap-4 ${className}`}>
            <Button
                size="sm"
                variant={userReaction === 'like' ? 'solid' : 'light'}
                color={userReaction === 'like' ? 'primary' : 'default'}
                onPress={() => handleReaction('like')}
                className="flex items-center gap-1"
                isDisabled={false}
                startContent={<HeartIcon className="w-5 h-5" />}
            >
                {likes}
            </Button>
            <Button
                size="sm"
                variant={userReaction === 'dislike' ? 'solid' : 'light'}
                color={userReaction === 'dislike' ? 'danger' : 'default'}
                onPress={() => handleReaction('dislike')}
                className="flex items-center gap-1"
                isDisabled={false}
                startContent={<HandThumbDownIcon className="w-5 h-5" />}
            >
                {dislikes}
            </Button>
        </div>
    );
};

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export default function GroupPosts({ posts, currentUserId, onPostsChange, groupId, socket }: GroupPostsProps) {
    const [localPosts, setLocalPosts] = useState<Post[]>(posts);
    const [expandedComments, setExpandedComments] = useState<Record<number, boolean>>({});
    const [commentInputs, setCommentInputs] = useState<Record<number, string>>({});
    const [submittingComment, setSubmittingComment] = useState<Record<number, boolean>>({});
    const [isLoading, setIsLoading] = useState<Record<number, boolean>>({});

    // Update local posts when props change
    useEffect(() => {
        setLocalPosts(posts);
        // Fetch comments for all posts when they are loaded
        fetchAllComments(posts);
    }, [posts]);

    // Fetch comments for all posts
    const fetchAllComments = async (postsToFetch: Post[]) => {
        try {
            const updatedPosts = await Promise.all(
                postsToFetch.map(async (post) => {
                    try {
                        const response = await axios.get(`${BASE_URL}/api/groups/comments/${post.id}`, {
                            withCredentials: true
                        });
                        
                        if (response.data.success) {
                            return {
                                ...post,
                                comments: response.data.comments || []
                            };
                        }
                        return post;
                    } catch (error) {
                        console.error(`Error fetching comments for post ${post.id}:`, error);
                        return post;
                    }
                })
            );
            
            setLocalPosts(updatedPosts);
        } catch (error) {
            console.error('Error fetching all comments:', error);
        }
    };

    // Listen for real-time updates via WebSocket
    useEffect(() => {
        if (!socket) return;

        const handleWebSocketMessage = (event: MessageEvent) => {
            const data = JSON.parse(event.data);
            
            if (data.type === 'groupPostEvent' && data.content) {
                const { eventType, groupId: eventGroupId } = data.content;
                
                // Only process events for the current group
                if (eventGroupId !== groupId) return;
                
                switch (eventType) {
                    case 'newPost':
                        handleNewPost(data.content.post);
                        break;
                    case 'newComment':
                        handleNewComment(
                            data.content.postId, 
                            data.content.comment
                        );
                        break;
                    case 'reaction':
                        handleReaction(data.content);
                        break;
                }
            }
        };

        socket.addEventListener('message', handleWebSocketMessage);

        return () => {
            socket.removeEventListener('message', handleWebSocketMessage);
        };
    }, [socket, groupId, localPosts]);

    const handleNewPost = (post: Post) => {
        setLocalPosts(prevPosts => [post, ...prevPosts]);
    };

    const handleNewComment = (postId: number, comment: Comment) => {
        // Check if this comment already exists to prevent duplicates
        setLocalPosts(prevPosts => 
            prevPosts.map(post => {
                if (post.id === postId) {
                    let updatedComments = post.comments || [];
                    
                    // Check if the comment already exists
                    const commentExists = updatedComments.some(c => c.id === comment.id);
                    
                    // Only add if it doesn't exist
                    if (!commentExists) {
                        updatedComments = [...updatedComments, comment];
                    }
                    
                    return { ...post, comments: updatedComments };
                }
                return post;
            })
        );
    };

    const handleReaction = (reactionData: any) => {
        const { targetType, targetId, likes, dislikes, userId, reactionType, action } = reactionData;
        
        if (targetType === 'post') {
            setLocalPosts(prevPosts => 
                prevPosts.map(post => {
                    if (post.id === targetId) {
                        let userReaction = post.userReaction;
                        
                        // Update the user's reaction if it's the current user
                        if (userId === currentUserId) {
                            if (action === 'removed') {
                                userReaction = null;
                            } else {
                                userReaction = reactionType;
                            }
                        }
                        
                        return { 
                            ...post, 
                            likes, 
                            dislikes,
                            userReaction
                        };
                    }
                    return post;
                })
            );
        } else if (targetType === 'comment') {
            setLocalPosts(prevPosts => 
                prevPosts.map(post => {
                    if (post.comments) {
                        const updatedComments = post.comments.map(comment => {
                            if (comment.id === targetId) {
                                let userReaction = comment.userReaction;
                                
                                // Update the user's reaction if it's the current user
                                if (userId === currentUserId) {
                                    if (action === 'removed') {
                                        userReaction = null;
                                    } else {
                                        userReaction = reactionType;
                                    }
                                }
                                
                                return { 
                                    ...comment, 
                                    likes, 
                                    dislikes,
                                    userReaction
                                };
                            }
                            return comment;
                        });
                        return { ...post, comments: updatedComments };
                    }
                    return post;
                })
            );
        }
    };

    const toggleComments = async (postId: number) => {
        // If comments are already expanded, just toggle the view
        if (expandedComments[postId]) {
            setExpandedComments(prev => ({ ...prev, [postId]: !prev[postId] }));
            return;
        }

        // Check if we already have comments for this post
        const post = localPosts.find(p => p.id === postId);
        if (post && post.comments && post.comments.length > 0) {
            // We already have comments, just expand them
            setExpandedComments(prev => ({ ...prev, [postId]: true }));
            return;
        }

        // Otherwise, fetch comments if needed
        setIsLoading(prev => ({ ...prev, [postId]: true }));
        try {
            const response = await axios.get(`${BASE_URL}/api/groups/comments/${postId}`, {
                withCredentials: true
            });

            if (response.data.success) {
                // Update the local posts with fetched comments
                setLocalPosts(prevPosts => 
                    prevPosts.map(post => {
                        if (post.id === postId) {
                            return { ...post, comments: response.data.comments };
                        }
                        return post;
                    })
                );
                
                // Expand the comments section
                setExpandedComments(prev => ({ ...prev, [postId]: true }));
            }
        } catch (error) {
            console.error('Error fetching comments:', error);
        } finally {
            setIsLoading(prev => ({ ...prev, [postId]: false }));
        }
    };

    const handleCommentChange = (postId: number, value: string) => {
        setCommentInputs(prev => ({ ...prev, [postId]: value }));
    };

    const submitComment = async (postId: number) => {
        const content = commentInputs[postId]?.trim();
        if (!content || !currentUserId) return;

        setSubmittingComment(prev => ({ ...prev, [postId]: true }));

        try {
            // Clear the input field immediately
            setCommentInputs(prev => ({ ...prev, [postId]: '' }));

            // Try to create comment via WebSocket first
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: 'groupPostEvent',
                    content: {
                        eventType: 'newComment',
                        groupId: groupId,
                        postId: postId,
                        content: content
                    }
                }));
            } else {
                // Fallback to REST API if WebSocket is not available
                const response = await axios.post(`${BASE_URL}/api/groups/comments`, {
                    postId,
                    content
                }, {
                    withCredentials: true
                });

                if (response.data.success) {
                    // Add the new comment from the server response
                    handleNewComment(postId, response.data.comment);
                }
            }
        } catch (error) {
            console.error('Error creating comment:', error);
        } finally {
            setSubmittingComment(prev => ({ ...prev, [postId]: false }));
        }
    };

    const handleReact = async (postId: number, type: 'like' | 'dislike') => {
        if (!currentUserId) return;

        try {
            // Find the post
            const post = localPosts.find(p => p.id === postId);
            if (!post) return;

            // Determine the new reaction state
            let newUserReaction: string | null = type;
            let likesChange = 0;
            let dislikesChange = 0;

            // If already liked/disliked the same way, remove the reaction
            if (post.userReaction === type) {
                newUserReaction = null;
                if (type === 'like') likesChange = -1;
                if (type === 'dislike') dislikesChange = -1;
            } 
            // If changing reaction from one type to another
            else if (post.userReaction) {
                if (post.userReaction === 'like') {
                    likesChange = -1;
                    dislikesChange = 1;
                } else {
                    likesChange = 1;
                    dislikesChange = -1;
                }
            } 
            // If adding a new reaction
            else {
                if (type === 'like') likesChange = 1;
                if (type === 'dislike') dislikesChange = 1;
            }

            // Optimistically update UI
            setLocalPosts(prevPosts => 
                prevPosts.map(p => {
                    if (p.id === postId) {
                        return { 
                            ...p, 
                            userReaction: newUserReaction,
                            likes: p.likes + likesChange,
                            dislikes: p.dislikes + dislikesChange
                        };
                    }
                    return p;
                })
            );

            // Check if WebSocket is available and connected
            if (socket && socket.readyState === WebSocket.OPEN) {
                // Send reaction via WebSocket for real-time updates
                socket.send(JSON.stringify({
                    type: 'groupPostEvent',
                    content: {
                        eventType: 'reaction',
                        groupId: groupId,
                        targetType: 'post',
                        targetId: postId,
                        reactionType: type
                    }
                }));
            } else {
                // Fallback to REST API if WebSocket is not available
                await axios.post(`${BASE_URL}/api/groups/posts/react`, {
                    postId,
                    type
                }, {
                    withCredentials: true
                });
            }
        } catch (error) {
            console.error('Error reacting to post:', error);
            // Revert the optimistic update on error
            onPostsChange();
        }
    };

    const handleCommentReact = async (commentId: number, type: 'like' | 'dislike') => {
        if (!currentUserId) return;

        try {
            // Find the comment
            let foundComment: Comment | null = null;
            let postId: number | null = null;

            // Find the post containing this comment
            for (const post of localPosts) {
                if (post.comments) {
                    const comment = post.comments.find(c => c.id === commentId);
                    if (comment) {
                        foundComment = comment;
                        postId = post.id;
                        break;
                    }
                }
            }

            if (!foundComment || !postId) return;

            // Determine the new reaction state
            let newUserReaction: string | null = type;
            let likesChange = 0;
            let dislikesChange = 0;

            // If already liked/disliked the same way, remove the reaction
            if (foundComment.userReaction === type) {
                newUserReaction = null;
                if (type === 'like') likesChange = -1;
                if (type === 'dislike') dislikesChange = -1;
            } 
            // If changing reaction from one type to another
            else if (foundComment.userReaction) {
                if (foundComment.userReaction === 'like') {
                    likesChange = -1;
                    dislikesChange = 1;
                } else {
                    likesChange = 1;
                    dislikesChange = -1;
                }
            } 
            // If adding a new reaction
            else {
                if (type === 'like') likesChange = 1;
                if (type === 'dislike') dislikesChange = 1;
            }

            // Optimistically update UI
            setLocalPosts(prevPosts => 
                prevPosts.map(post => {
                    if (post.id === postId && post.comments) {
                        const updatedComments = post.comments.map(comment => {
                            if (comment.id === commentId) {
                                return { 
                                    ...comment, 
                                    userReaction: newUserReaction,
                                    likes: comment.likes + likesChange,
                                    dislikes: comment.dislikes + dislikesChange
                                };
                            }
                            return comment;
                        });
                        return { ...post, comments: updatedComments };
                    }
                    return post;
                })
            );

            // Check if WebSocket is available and connected
            if (socket && socket.readyState === WebSocket.OPEN) {
                // Send reaction via WebSocket for real-time updates
                socket.send(JSON.stringify({
                    type: 'groupPostEvent',
                    content: {
                        eventType: 'reaction',
                        groupId: groupId,
                        targetType: 'comment',
                        targetId: commentId,
                        reactionType: type
                    }
                }));
            } else {
                // Fallback to REST API if WebSocket is not available
                await axios.post(`${BASE_URL}/api/groups/comments/react`, {
                    commentId,
                    type
                }, {
                    withCredentials: true
                });
            }
        } catch (error) {
            console.error('Error reacting to comment:', error);
            // Revert the optimistic update on error
            onPostsChange();
        }
    };

    // Helper function to format dates consistently
    const formatDate = (dateString: string) => {
        try {
            // First try parsing as ISO string
            let date = new Date(dateString);
            
            // If invalid, try parsing as Unix timestamp
            if (isNaN(date.getTime())) {
                date = new Date(parseInt(dateString) * 1000);
            }
            
            // If still invalid, return a default string
            if (isNaN(date.getTime())) {
                return 'Just now';
            }

            return date.toLocaleString('en-US', {
                month: 'numeric',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
                hour12: true
            });
        } catch (error) {
            return 'Just now';
        }
    };

    if (!localPosts || localPosts.length === 0) {
        return (
            <Card className="mt-4">
                <CardBody>No posts yet</CardBody>
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            {localPosts.map((post) => (
                <div key={`post-${post.id}`} className="bg-white rounded-lg p-4 shadow">
                    {/* Post header */}
                    <div className="flex items-center gap-2 mb-2">
                        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-gray-200 flex items-center justify-center">
                            {post.avatar ? (
                                <img 
                                    src={post.avatar.startsWith('http') ? post.avatar : 
                                        post.avatar.startsWith('/') ? `${BASE_URL}${post.avatar}` : 
                                        `${BASE_URL}/uploads/avatars/${post.avatar}`} 
                                    alt={`${post.nickname}'s avatar`} 
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        // Log the error for debugging
                                        console.error(`Failed to load avatar for ${post.nickname}:`, post.avatar);
                                        // Fallback to initial if image fails to load
                                        e.currentTarget.style.display = 'none';
                                        const parent = e.currentTarget.parentElement;
                                        if (parent) {
                                            parent.innerHTML = `
                                                <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                                    <span class="text-gray-600 text-base font-medium">
                                                        ${(post.nickname || 'A').charAt(0).toUpperCase()}
                                                    </span>
                                                </div>
                                            `;
                                        }
                                    }}
                                />
                            ) : (
                                <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                                    <span className="text-gray-600 text-base font-medium">
                                        {(post.nickname || 'A').charAt(0).toUpperCase()}
                                    </span>
                                </div>
                            )}
                        </div>
                        <div>
                            <div className="font-semibold">{post.nickname || 'Anonymous'}</div>
                            <div className="text-sm text-gray-500">
                                {formatDate(post.createdAt)}
                            </div>
                        </div>
                    </div>

                    {/* Post content */}
                    <div className="my-3 break-words break-all whitespace-normal overflow-hidden">{post.content}</div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-4 mt-4">
                        <ReactionButtons
                            likes={post.likes}
                            dislikes={post.dislikes}
                            userReaction={post.userReaction}
                            onReact={(type) => handleReact(post.id, type)}
                        />
                        <Button
                            size="sm"
                            variant="light"
                            onPress={() => toggleComments(post.id)}
                            className="flex items-center gap-1"
                        >
                            <ChatBubbleLeftIcon className="w-5 h-5" />
                            <span>{(post.comments || []).length}</span>
                        </Button>
                    </div>

                    {/* Comments section */}
                    {expandedComments[post.id] && (
                        <div className="mt-4">
                            {/* Comment input */}
                            <div className="flex gap-2 mb-4">
                                <Input
                                    value={commentInputs[post.id] || ''}
                                    onChange={(e) => handleCommentChange(post.id, e.target.value)}
                                    placeholder="Write a comment..."
                                    onKeyPress={(e) => {
                                        if (e.key === 'Enter') {
                                            submitComment(post.id);
                                        }
                                    }}
                                />
                                <Button
                                    color="primary"
                                    onPress={() => submitComment(post.id)}
                                    disabled={submittingComment[post.id]}
                                >
                                    Post
                                </Button>
                            </div>

                            {/* Comments list */}
                            <div className="space-y-3 max-w-full">
                                {(post.comments || []).map((comment: Comment) => (
                                    <div key={comment.id} className="flex items-start gap-2 w-full">
                                        <div className="w-8 h-8 rounded-full overflow-hidden border-2 border-gray-200 flex items-center justify-center flex-shrink-0">
                                            {comment.avatar ? (
                                                <img 
                                                    src={comment.avatar.startsWith('http') ? comment.avatar : 
                                                        comment.avatar.startsWith('/') ? `${BASE_URL}${comment.avatar}` : 
                                                        `${BASE_URL}/uploads/avatars/${comment.avatar}`} 
                                                    alt={`${comment.nickname}'s avatar`} 
                                                    className="w-full h-full object-cover"
                                                    onError={(e) => {
                                                        // Fallback to initial if image fails to load
                                                        e.currentTarget.style.display = 'none';
                                                        const parent = e.currentTarget.parentElement;
                                                        if (parent) {
                                                            parent.innerHTML = `
                                                                <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                                                    <span class="text-gray-600 text-sm font-medium">
                                                                        ${(comment.nickname || 'A').charAt(0).toUpperCase()}
                                                                    </span>
                                                                </div>
                                                            `;
                                                        }
                                                    }}
                                                />
                                            ) : (
                                                <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                                                    <span className="text-gray-600 text-sm font-medium">
                                                        {(comment.nickname || 'A').charAt(0).toUpperCase()}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <div className="bg-gray-100 rounded-2xl p-3 max-w-full">
                                                <p className="font-semibold text-sm">{comment.nickname || 'Anonymous'}</p>
                                                <p className="text-sm break-words break-all whitespace-normal overflow-hidden">{comment.content}</p>
                                            </div>
                                            <div className="flex items-center gap-4 mt-2">
                                                <ReactionButtons
                                                    likes={comment.likes}
                                                    dislikes={comment.dislikes}
                                                    userReaction={comment.userReaction}
                                                    onReact={(type) => handleCommentReact(comment.id, type)}
                                                    className="scale-90"
                                                />
                                                <span className="text-xs text-gray-500">
                                                    {formatDate(comment.createdAt)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(post.comments || []).length === 0 && (
                                    <div className="text-center text-gray-500">
                                        No comments yet
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
