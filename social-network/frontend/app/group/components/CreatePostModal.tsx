'use client'

import { useState, useEffect } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from "@nextui-org/react"
import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
const MAX_WORDS = 150

interface CreatePostModalProps {
    isOpen: boolean
    onClose: () => void
    groupId: number
    onPostCreated: () => void
    socket: WebSocket | null
}

export default function CreatePostModal({ isOpen, onClose, groupId, onPostCreated, socket }: CreatePostModalProps) {
    const [content, setContent] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [wordCount, setWordCount] = useState(0)

    // Reset content and word count when modal opens
    useEffect(() => {
        if (isOpen) {
            setContent('')
            setWordCount(0)
        }
    }, [isOpen])

    const handleSubmit = async () => {
        // No need to check for event or call preventDefault since NextUI's Button onPress
        // doesn't provide a DOM event object
        
        if (!content.trim()) return

        setIsLoading(true)
        try {
            // Check if WebSocket is available and connected
            if (socket && socket.readyState === WebSocket.OPEN) {
                try {
                    // Send post via WebSocket for real-time updates
                    socket.send(JSON.stringify({
                        type: 'groupPostEvent',
                        content: {
                            eventType: 'newPost',
                            groupId: groupId,
                            content: content.trim()
                        }
                    }));
                    
                    // Important: Call onPostCreated before closing the modal
                    // This ensures posts are fetched before any navigation occurs
                    onPostCreated();
                    
                    // Clear content and close modal
                    setContent('');
                    onClose();
                } catch (wsError) {
                    console.error('WebSocket error:', wsError);
                    // Fall back to REST API if WebSocket fails
                    await fallbackToRestApi();
                }
            } else {
                // Fallback to REST API if WebSocket is not available
                await fallbackToRestApi();
            }
        } catch (error) {
            console.error('Error creating post:', error);
            alert('Failed to create post. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    // Extract the REST API call to a separate function for reuse
    const fallbackToRestApi = async () => {
        try {
            // Fix: Use the correct endpoint from main.go
            const response = await axios.post(`${BASE_URL}/api/groups/posts/create`, {
                groupId: groupId,
                content: content.trim()
            }, {
                withCredentials: true,
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (response.data.success) {
                setContent('');
                // Important: Call onPostCreated before closing the modal
                onPostCreated();
                onClose();
            } else {
                console.error('Error creating post:', response.data.error);
                alert('Failed to create post: ' + (response.data.error || 'Unknown error'));
            }
        } catch (error) {
            console.error('REST API error:', error);
            throw error; // Re-throw to be caught by the outer try-catch
        }
    };

    const countWords = (text: string): number => {
        // Trim the text and split by whitespace to count words
        return text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
    };

    const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const newContent = e.target.value;
        const newWordCount = countWords(newContent);
        
        // Only update if word count is within limit
        if (newWordCount <= MAX_WORDS) {
            setContent(newContent);
            setWordCount(newWordCount);
        } else {
            // If user exceeds the word limit, truncate to the last valid state
            // Find the position of the last word that keeps us under the limit
            const words = newContent.split(/\s+/);
            const validContent = words.slice(0, MAX_WORDS).join(' ');
            setContent(validContent);
            setWordCount(MAX_WORDS);
        }
    };

    const handleClose = () => {
        setContent('')
        setWordCount(0)
        onClose()
    }

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={handleClose}
            size="lg"
        >
            <ModalContent>
                <ModalHeader>
                    <h2 className="text-xl">Create Post</h2>
                </ModalHeader>
                <ModalBody>
                    <textarea
                        placeholder="What's on your mind?"
                        value={content}
                        onChange={handleContentChange}
                        rows={3}
                        style={{ 
                            width: '100%', 
                            padding: '1rem', 
                            fontSize: '1rem', 
                            borderRadius: '0.5rem', 
                            resize: 'none',
                            border: wordCount === MAX_WORDS ? '1px solid #f31260' : '1px solid #e5e7eb'
                        }}
                    />
                    <div className="flex justify-end mt-2">
                        <span className={`text-sm ${wordCount === MAX_WORDS ? 'text-danger' : 'text-gray-500'}`}>
                            {wordCount}/{MAX_WORDS} words
                        </span>
                    </div>
                </ModalBody>
                <ModalFooter>
                    <Button
                        color="danger"
                        variant="light"
                        onPress={handleClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        color="primary"
                        onPress={handleSubmit}
                        isLoading={isLoading}
                        isDisabled={!content.trim()}
                    >
                        Post
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    )
}
