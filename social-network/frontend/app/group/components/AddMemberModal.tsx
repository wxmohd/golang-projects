'use client'

import { useState, useEffect } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input, Avatar } from "@nextui-org/react"
import { UserPlusIcon, MagnifyingGlassIcon, CheckCircleIcon } from "@heroicons/react/24/outline"
import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

// Helper function to get full avatar URL
const getAvatarUrl = (avatarPath: string | undefined) => {
  if (!avatarPath) return null;
  if (avatarPath === '') return null;
  
  // If it's already a full URL, return as is
  if (avatarPath.startsWith('http')) return avatarPath;
  
  // Extract just the filename from the path
  const filename = avatarPath.split('/').pop();
  
  // Always construct URL with uploads/avatars path
  return `${BASE_URL}/uploads/avatars/${filename}`;
};

interface User {
  userId: number;
  nickName: string;
  avatar?: string;
  status?: string;
}

interface GroupMember {
  id: number;
  nickname: string;
  avatar?: string;
  role: string;
}

interface AddMemberModalProps {
  isOpen: boolean
  onClose: () => void
  groupId: number
  onMemberAdded: () => void
}

export default function AddMemberModal({ isOpen, onClose, groupId, onMemberAdded }: AddMemberModalProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [users, setUsers] = useState<User[]>([])
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [filteredUsers, setFilteredUsers] = useState<User[]>([])

  // Fetch all users and group members when modal opens
  useEffect(() => {
    if (isOpen) {
      fetchUsers()
      fetchGroupMembers()
    }
  }, [isOpen, groupId])

  // Filter users based on search query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredUsers([])
      return
    }

    // Filter users who match the search query
    const filtered = users.filter(user => 
      user.nickName.toLowerCase().includes(searchQuery.toLowerCase())
    )
    setFilteredUsers(filtered)
  }, [searchQuery, users])

  const fetchUsers = async () => {
    try {
      const response = await axios.get<{success: boolean, users: User[]}>(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      })
      
      if (response.data.success && Array.isArray(response.data.users)) {
        const validUsers = response.data.users.filter(user => user && typeof user.userId === 'number')
        setUsers(validUsers)
      }
    } catch (err) {
      console.error('Failed to fetch users:', err)
      setError('Error fetching users')
    }
  }

  const fetchGroupMembers = async () => {
    try {
      const response = await axios.get<{success: boolean, members: GroupMember[]}>(`${BASE_URL}/api/groups/${groupId}/members`, {
        withCredentials: true
      })
      
      if (response.data.success && Array.isArray(response.data.members)) {
        setGroupMembers(response.data.members)
      }
    } catch (err) {
      console.error('Failed to fetch group members:', err)
      setError('Error fetching group members')
    }
  }

  // Check if user is already a member
  const isUserMember = (userId: number): boolean => {
    return groupMembers.some(member => member.id === userId);
  }

  // Invite user to group
  const inviteUser = async (userId: number) => {
    setIsLoading(true)
    setError('')
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/invite`, {
        groupId,
        inviteeId: userId
      }, {
        withCredentials: true
      })
      
      if (response.data.success) {
        onMemberAdded() // Refresh member list
        setSearchQuery('') // Clear search
        setFilteredUsers([]) // Clear results
      } else if (response.data.error) {
        setError(response.data.error)
      }
    } catch (err: any) {
      if (err.response && err.response.data && err.response.data.error) {
        setError(err.response.data.error)
      } else {
        setError('Error inviting user')
      }
      console.error('Error inviting user:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // Clear state when modal closes
  const handleClose = () => {
    setSearchQuery('')
    setFilteredUsers([])
    setError('')
    onClose()
  }

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={handleClose}
      size="lg"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          Add Members
        </ModalHeader>
        <ModalBody>
          <div className="flex gap-2">
            <Input
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              startContent={<MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />}
            />
          </div>

          {error && (
            <div className="text-danger text-sm mt-2">{error}</div>
          )}

          <div className="mt-4 space-y-2">
            {filteredUsers.map(user => {
              const isMember = isUserMember(user.userId);
              return (
                <div key={user.userId} className="flex items-center justify-between p-2 rounded-lg border border-gray-200">
                  <div className="flex items-center gap-2">
                    <Avatar
                      src={getAvatarUrl(user.avatar) || undefined}
                      name={user.nickName}
                      size="sm"
                    />
                    <span>{user.nickName}</span>
                  </div>
                  {isMember ? (
                    <Button
                      color="success"
                      variant="flat"
                      startContent={<CheckCircleIcon className="h-5 w-5" />}
                      isDisabled
                    >
                      Already a member
                    </Button>
                  ) : (
                    <Button
                      color="primary"
                      variant="light"
                      startContent={<UserPlusIcon className="h-5 w-5" />}
                      onPress={() => inviteUser(user.userId)}
                      isLoading={isLoading}
                    >
                      Invite
                    </Button>
                  )}
                </div>
              );
            })}
            {searchQuery && filteredUsers.length === 0 && (
              <div className="text-center text-gray-500 py-4">
                No users found
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="danger" variant="light" onPress={handleClose}>
            Close
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
