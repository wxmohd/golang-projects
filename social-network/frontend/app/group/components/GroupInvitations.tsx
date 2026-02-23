'use client'

import { useState, useEffect } from 'react'
import { Card, CardBody, Button, Spinner } from "@nextui-org/react"
import axios from 'axios'
import { toast } from 'react-hot-toast'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface GroupInvitation {
  id: number
  groupId: number
  groupTitle: string
  inviterId: number
  inviterNickname: string
  createdAt: string
}

interface Props {
  onInvitationAccepted?: () => void
}

export default function GroupInvitations({ onInvitationAccepted }: Props) {
  const [invitations, setInvitations] = useState<GroupInvitation[]>([])
  const [loading, setLoading] = useState(true)
  const [responding, setResponding] = useState<Record<number, boolean>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    fetchInvitations()
    
    // Add event listener for new notifications
    const handleNewNotification = (event: CustomEvent) => {
      const data = event.detail;
      if (data.type === 'groupInvitation') {
        fetchInvitations();
      }
    };
    
    // Add event listener for refreshInvitations
    const handleRefreshInvitations = () => {
      console.log('Refreshing invitations due to event');
      fetchInvitations();
    };
    
    window.addEventListener('newNotification', handleNewNotification as EventListener);
    window.addEventListener('refreshInvitations', handleRefreshInvitations);
    
    return () => {
      window.removeEventListener('newNotification', handleNewNotification as EventListener);
      window.removeEventListener('refreshInvitations', handleRefreshInvitations);
    };
  }, [])

  const fetchInvitations = async () => {
    try {
      setLoading(true)
      setError('')
      const response = await axios.get(`${BASE_URL}/api/groups/invitations`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        setInvitations(response.data.invitations || [])
      } else {
        setError(response.data.error || 'Failed to fetch invitations')
      }
    } catch (err) {
      console.error('Error fetching invitations:', err)
      setError('Failed to fetch invitations')
    } finally {
      setLoading(false)
    }
  }

  const handleInvitation = async (invitationId: number, response: 'accept' | 'reject') => {
    try {
      setResponding(prev => ({ ...prev, [invitationId]: true }))
      
      const res = await axios.post(
        `${BASE_URL}/api/groups/invitations/respond`,
        {
          invitationId,
          response
        },
        { withCredentials: true }
      )

      if (res.data.success) {
        toast.success(`Successfully ${response}ed invitation`)
        
        // Get the invitation details from our local state
        const invitation = invitations.find(inv => inv.id === invitationId);
        
        if (invitation) {
          // Dispatch a custom event for local UI updates
          if (response === 'accept') {
            // Create and dispatch a custom event for the accepted invitation
            const acceptEvent = new CustomEvent('invitationAcceptedLocally', {
              detail: {
                invitationId,
                groupId: invitation.groupId,
                groupTitle: invitation.groupTitle,
                memberCount: res.data.memberCount || 0
              }
            });
            window.dispatchEvent(acceptEvent);
          } else {
            // Create and dispatch a custom event for the rejected invitation
            const rejectEvent = new CustomEvent('invitationRejectedLocally', {
              detail: {
                invitationId,
                groupId: invitation.groupId,
                groupTitle: invitation.groupTitle
              }
            });
            window.dispatchEvent(rejectEvent);
          }
        }
        
        // Remove the invitation from the list immediately for better UX
        setInvitations(prev => prev.filter(inv => inv.id !== invitationId));
        
        if (response === 'accept' && onInvitationAccepted) {
          onInvitationAccepted()
        }
      } else {
        toast.error(res.data.error || `Failed to ${response} invitation`)
      }
    } catch (err) {
      console.error('Error responding to invitation:', err)
      toast.error(`Failed to ${response} invitation`)
    } finally {
      setResponding(prev => ({ ...prev, [invitationId]: false }))
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center p-4">
        <Spinner />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center p-4 text-danger">
        <p>{error}</p>
        <Button 
          color="primary"
          variant="light"
          size="sm"
          className="mt-2"
          onPress={fetchInvitations}
        >
          Retry
        </Button>
      </div>
    )
  }

  if (invitations.length === 0) {
    return (
      <div className="text-center p-4">
        <p className="text-gray-500">No pending invitations</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold mb-4">Pending Invitations</h2>
      {invitations.map((invitation) => (
        <Card key={invitation.id} className="w-full">
          <CardBody className="flex flex-row justify-between items-center p-4">
            <div>
              <p className="font-medium">{invitation.groupTitle}</p>
              <p className="text-sm text-gray-500">
                Invited by {invitation.inviterNickname}
              </p>
              <p className="text-xs text-gray-400">
                {new Date(invitation.createdAt).toLocaleDateString()}
              </p>
            </div>
            <div className="space-x-2">
              <Button
                color="success"
                size="sm"
                isLoading={responding[invitation.id]}
                onPress={() => handleInvitation(invitation.id, 'accept')}
              >
                Accept
              </Button>
              <Button
                color="danger"
                size="sm"
                isLoading={responding[invitation.id]}
                onPress={() => handleInvitation(invitation.id, 'reject')}
              >
                Reject
              </Button>
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  )
}
