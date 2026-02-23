'use client'

import { useState, useEffect } from 'react'
import axios from 'axios'
import toast, { Toaster } from 'react-hot-toast'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface CreatePostModalProps {
  isOpen: boolean
  onClose: () => void
  onPostCreated?: () => Promise<void>
  users?: any[]
}

export default function CreatePostModal({ isOpen, onClose, onPostCreated }: CreatePostModalProps) {
  const [content, setContent] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [privacy, setPrivacy] = useState<'public' | 'almost-private' | 'private'>('public')
  const [selectedFollowers, setSelectedFollowers] = useState<number[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [users, setUsers] = useState<any[]>([])
  const wordLimit = 150;

  const getWordCount = (text: string) => {
    return text.trim().split(/\s+/).filter(word => word.length > 0).length;
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    const wordCount = getWordCount(newContent);
    if (wordCount <= wordLimit) {
      setContent(newContent);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImage(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const resetForm = () => {
    setContent('')
    setImage(null)
    setPreview(null)
    setPrivacy('public')
    setSelectedFollowers([])
    setIsSubmitting(false)
  }

  const fetchUsers = async () => {
    try {
      console.log('Fetching users...');
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      console.log('Raw API response:', response.data);
      if (response.data && response.data.users) {
        console.log('Received users data:', response.data.users);
        // Keep existing status if available, otherwise default to offline
        const mappedUsers = response.data.users.map((user: any) => ({
          ...user,
          status: user.status || 'offline'
        }));
        console.log('Mapped users:', mappedUsers);
        setUsers(mappedUsers);
      }
    } catch (err) {
      console.error('Error fetching users:', err);
      toast.error('Failed to fetch users');
    }
  };

  useEffect(() => {
    if (isOpen && privacy === 'private') {
      fetchUsers();
    }
  }, [isOpen, privacy]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) {
      toast.error('Please enter some content for your post')
      return
    }

    const wordCount = getWordCount(content);
    if (wordCount > wordLimit) {
      toast.error(`Post cannot exceed ${wordLimit} words`);
      return;
    }

    if (privacy === 'private' && selectedFollowers.length === 0) {
      toast.error('Please select at least one follower for a private post')
      return
    }

    setIsSubmitting(true)

    try {
      const postData = {
        content: content,
        privacyLevel: privacy,
        catCont: [],
        selectedFollowers: privacy === 'private' ? selectedFollowers : undefined
      }

      const response = await axios.post(
        `${BASE_URL}/api/posts/create`,
        postData,
        {
          withCredentials: true
        }
      )

      if (response.data.success && response.data.postId) {
        if (image) {
          const formData = new FormData()
          formData.append('image', image)
          formData.append('postId', response.data.postId.toString())

          try {
            const imageResponse = await axios.post(
              `${BASE_URL}/api/posts/upload-image`,
              formData,
              {
                withCredentials: true,
                headers: {
                  'Content-Type': 'multipart/form-data',
                },
              }
            )

            if (!imageResponse.data.success) {
              toast.error('Error uploading image: ' + imageResponse.data.error)
            }
          } catch (imageErr: any) {
            console.error('Error uploading image:', imageErr)
            toast.error('Failed to upload image: ' + (imageErr.response?.data?.error || imageErr.message))
          }
        }
        
        toast.success('Post created successfully!')
        // Call onPostCreated after both post and image upload are complete
        if (onPostCreated) {
          await onPostCreated()
        }
        onClose()
        resetForm()
      } else {
        toast.error(response.data.error || 'Failed to create post')
      }
    } catch (err: any) {
      console.error('Error creating post:', err)
      toast.error('Failed to create post: ' + (err.response?.data?.error || err.message))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-xl">
        <div className="p-6 flex flex-col flex-1 overflow-hidden">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-semibold bg-gradient-to-r from-orange-500 to-pink-500 bg-clip-text text-transparent">Create Post</h2>
            <button 
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              disabled={isSubmitting}
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-6 flex-1 overflow-y-auto custom-scrollbar">
            <div className="relative">
              <textarea
                className="w-full p-4 border border-gray-200 rounded-xl mb-4 min-h-[120px] focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-gray-700 placeholder-gray-400 resize-none"
                placeholder="What's on your mind?"
                value={content}
                onChange={handleContentChange}
                disabled={isSubmitting}
              />
              <div className="text-sm text-gray-500 text-right mt-1">
                {getWordCount(content)}/{wordLimit} words
              </div>
            </div>
            
            <div className="space-y-3">
              <label className="block text-sm font-medium text-gray-700">
                Privacy Settings
              </label>
              <select
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value as any)}
                className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-orange-500 bg-white"
                disabled={isSubmitting}
              >
                <option value="public">🌎 Public - Everyone can see</option>
                <option value="almost-private">👥 Almost Private - Only followers can see</option>
                <option value="private">🔒 Private - Selected followers only</option>
              </select>

              {privacy === 'private' && users.length > 0 && (
                <div className="mt-3 border border-gray-200 rounded-xl p-3 max-h-40 overflow-y-auto custom-scrollbar">
                  {users.map((user) => {
                    console.log('Rendering user:', user);
                    return (
                      <label key={user.userId} className="flex items-center space-x-3 p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedFollowers.includes(user.userId)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedFollowers([...selectedFollowers, user.userId])
                            } else {
                              setSelectedFollowers(selectedFollowers.filter(id => id !== user.userId))
                            }
                          }}
                          disabled={isSubmitting}
                          className="w-4 h-4 text-orange-500 border-gray-300 rounded focus:ring-orange-500"
                        />
                        <div className="flex flex-col">
                          <span className="text-black font-medium">
                            {user.firstName || user.nickname || user.username || 'Unknown User'}
                          </span>
                          {user.username && <span className="text-gray-500 text-sm">@{user.username}</span>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            
            <div className="space-y-3">
              <label className="block text-sm font-medium text-gray-700">
                Add Image
              </label>
              <div className="relative">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  disabled={isSubmitting}
                  className="block w-full text-sm text-gray-500
                    file:mr-4 file:py-2.5 file:px-4
                    file:rounded-full file:border-0
                    file:text-sm file:font-medium
                    file:bg-gradient-to-r file:from-orange-500 file:to-pink-500 file:text-white
                    hover:file:opacity-90
                    disabled:opacity-50
                    cursor-pointer"
                />
              </div>
              {preview && (
                <div className="mt-3 relative rounded-xl overflow-hidden">
                  <img src={preview} alt="Preview" className="w-full h-40 object-contain bg-gray-50 rounded-xl" />
                  <button
                    type="button"
                    onClick={() => {
                      setImage(null)
                      setPreview(null)
                    }}
                    className="absolute top-2 right-2 bg-black/50 backdrop-blur-sm text-white rounded-full p-1.5 hover:bg-black/70 transition-colors"
                    disabled={isSubmitting}
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-3 sticky bottom-0 pt-4 bg-white border-t mt-6">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-orange-500 to-pink-500 rounded-full hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 disabled:opacity-50"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}