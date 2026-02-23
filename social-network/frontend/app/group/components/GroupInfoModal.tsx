'use client'

import { useState, useEffect } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, Button, Avatar } from "@nextui-org/react"
import { Chip } from "@nextui-org/chip"
import { Separator } from "@radix-ui/react-separator"
import { UserPlusIcon, ChatBubbleLeftIcon, PlusIcon } from "@heroicons/react/24/outline"
import axios from 'axios'
import { useRouter } from 'next/navigation'
import AddMemberModal from './AddMemberModal'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface Member {
  id: number
  nickname: string
  avatar?: string
  role: string
}

interface Group {
  id: number
  title: string
  description: string
  creatorId: number
  members: number
  createdAt: string
  avatar?: string
}

interface GroupInfoModalProps {
  isOpen: boolean
  onClose: () => void
  group: Group | null
  currentUserId: number | null
}

export default function GroupInfoModal({ isOpen, onClose, group, currentUserId }: GroupInfoModalProps) {
  const router = useRouter()
  const [members, setMembers] = useState<Member[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)

  useEffect(() => {
    if (isOpen && group) {
      fetchMembers()
    }
  }, [isOpen, group])

  const fetchMembers = async () => {
    if (!group) return
    
    setIsLoading(true)
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/${group.id}/members`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        setMembers(response.data.members)
      }
    } catch (err) {
      console.error('Error fetching members:', err)
    } finally {
      setIsLoading(false)
    }
  }

  if (!group) return null

  return (
    <>
      <Modal 
        isOpen={isOpen} 
        onClose={onClose}
        size="xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <h2 className="text-xl font-bold">{group.title}</h2>
            <p className="text-sm text-gray-500">{group.description}</p>
            <div className="flex items-center gap-2 text-sm text-gray-500 mt-1">
              <span className="flex items-center gap-1">
                <UserPlusIcon className="w-4 h-4" />
                {group.members} members
              </span>
              <span>•</span>
              <span>Created on {new Date(group.createdAt).toLocaleDateString()}</span>
            </div>
          </ModalHeader>
          <ModalBody className="p-6">
            {/* Action Buttons */}
            <div className="flex gap-2 mb-6">
              <Button
                color="primary"
                startContent={<PlusIcon className="w-4 h-4" />}
                className="flex-1"
              >
                Create Post
              </Button>
              {group.creatorId === currentUserId && (
                <Button
                  color="primary"
                  variant="bordered"
                  startContent={<UserPlusIcon className="w-4 h-4" />}
                  className="flex-1"
                  onPress={() => setShowAddMember(true)}
                >
                  Invite Members
                </Button>
              )}
              <Button
                color="primary"
                startContent={<ChatBubbleLeftIcon className="w-4 h-4" />}
                className="flex-1"
                onPress={() => {
                  onClose();
                  router.push(`/chat/group/${group.id}`);
                }}
              >
                Open Chat
              </Button>
            </div>

            {/* Members Section */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Members</h3>
                {group.creatorId === currentUserId && (
                  <Button
                    size="sm"
                    variant="light"
                    color="primary"
                    onPress={() => setShowAddMember(true)}
                  >
                    Add Member
                  </Button>
                )}
              </div>
              {isLoading ? (
                <div className="text-gray-500">Loading members...</div>
              ) : members.length === 0 ? (
                <div className="text-gray-500">No members yet</div>
              ) : (
                <div className="space-y-3">
                  {members.map((member) => (
                    <div key={member.id} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Avatar 
                          src={member.avatar} 
                          name={member.nickname}
                          size="sm"
                        />
                        <div>
                          <p className="font-medium">{member.nickname}</p>
                          <p className="text-xs text-gray-500">{member.role}</p>
                        </div>
                      </div>
                      {member.id === group.creatorId && (
                        <Chip size="sm" color="primary">Creator</Chip>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Separator className="my-6" />

            {/* Posts Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Posts</h3>
              <div className="text-gray-500 text-center py-4">
                No posts yet. Create the first post!
              </div>
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      <AddMemberModal
        isOpen={showAddMember}
        onClose={() => setShowAddMember(false)}
        groupId={group.id}
        onMemberAdded={fetchMembers}
      />
    </>
  )
}