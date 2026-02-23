'use client'

import { useState } from 'react'
import { Input, Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@nextui-org/react"

interface InviteMembersProps {
  groupId: string
  isOpen: boolean
  onClose: () => void
}

export default function InviteMembers({ groupId, isOpen, onClose }: InviteMembersProps) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`http://localhost:8080/api/groups/${groupId}/invite`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email }),
      })

      if (response.ok) {
        onClose()
        setEmail('')
      } else {
        const data = await response.json()
        setError(data.message || 'Failed to send invitation')
      }
    } catch (err) {
      setError('An error occurred while sending the invitation')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalContent>
        <form onSubmit={handleInvite}>
          <ModalHeader>Invite Members</ModalHeader>
          <ModalBody>
            <div className="space-y-4">
              <Input
                label="Email"
                placeholder="Enter member's email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
              />
              {error && <p className="text-red-500 text-sm">{error}</p>}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button color="danger" variant="light" onPress={onClose}>
              Cancel
            </Button>
            <Button color="primary" type="submit" isLoading={isLoading}>
              Send Invitation
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}