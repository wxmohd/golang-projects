'use client'

import { useState, useEffect } from 'react'
import { Card, CardBody, Button } from "@nextui-org/react"
import toast from 'react-hot-toast'

interface GroupRequest {
  id: string
  userId: string
  username: string
  groupId: string
  status: 'pending' | 'accepted' | 'rejected'
}

interface GroupRequestsProps {
  groupId: string
}

export default function GroupRequests({ groupId }: GroupRequestsProps) {
  const [requests, setRequests] = useState<GroupRequest[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [processingRequestIds, setProcessingRequestIds] = useState<string[]>([])

  useEffect(() => {
    fetchRequests()
    
    // Listen for refresh events
    const handleRefreshRequests = (event: CustomEvent) => {
      if (event.detail && event.detail.groupId === groupId) {
        fetchRequests()
      }
    }

    // Listen for WebSocket notification events that might affect requests
    const handleWebSocketNotification = (event: CustomEvent) => {
      const data = event.detail;
      
      // If this is a memberJoined notification for our group, refresh the requests
      if (data.type === 'memberJoined' && data.groupId.toString() === groupId) {
        fetchRequests();
      }
      
      // If this is a joinRequestAccepted notification for our group, refresh the requests
      if (data.type === 'joinRequestAccepted' && data.groupId.toString() === groupId) {
        fetchRequests();
      }
    };

    window.addEventListener('refreshJoinRequests', handleRefreshRequests as EventListener)
    window.addEventListener('newNotification', handleWebSocketNotification as EventListener)

    return () => {
      window.removeEventListener('refreshJoinRequests', handleRefreshRequests as EventListener)
      window.removeEventListener('newNotification', handleWebSocketNotification as EventListener)
    }
  }, [groupId])

  const fetchRequests = async () => {
    try {
      setIsLoading(true)
      const response = await fetch(`http://localhost:8080/api/groups/${groupId}/request`, {
        credentials: 'include'
      })
      if (response.ok) {
        const data = await response.json()
        setRequests(data)
      }
    } catch (err) {
      console.error('Error fetching group requests:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleRequest = async (requestId: string, action: 'accept' | 'reject') => {
    // Add the request ID to the processing list
    setProcessingRequestIds(prev => [...prev, requestId])
    
    try {
      const response = await fetch(`http://localhost:8080/api/groups/${groupId}/request/${requestId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ action }),
      })

      if (response.ok) {
        // Remove the request from the list immediately for better UX
        setRequests(prev => prev.filter(req => req.id !== requestId))
        
        // Show success message
        const actionText = action === 'accept' ? 'accepted' : 'rejected';
        const request = requests.find(req => req.id === requestId);
        const username = request ? request.username : 'User';
        
        if (action === 'accept') {
          toast.success(`${username}'s request accepted. They are now a member of the group.`);
          
          // Dispatch a custom event for local UI updates
          const joinRequestAcceptedEvent = new CustomEvent('joinRequestAcceptedLocally', {
            detail: {
              groupId,
              userId: request?.userId,
              memberCount: null // We don't know the exact count, but UI will update
            }
          });
          window.dispatchEvent(joinRequestAcceptedEvent);
          
          // Also dispatch a force UI update event to ensure immediate UI refresh
          const forceUpdateEvent = new Event('forceGroupUIUpdate');
          window.dispatchEvent(forceUpdateEvent);
        } else {
          toast.success(`${username}'s request rejected.`);
        }
        
        // Fetch requests to ensure the list is up-to-date
        // This is important to handle any race conditions with real-time updates
        setTimeout(() => {
          fetchRequests();
        }, 1000); // Small delay to allow WebSocket events to propagate
      } else {
        toast.error(`Failed to ${action} request`)
        
        // Fetch requests to ensure the list is up-to-date
        fetchRequests();
      }
    } catch (err) {
      console.error(`Error ${action}ing request:`, err)
      toast.error(`Error ${action}ing request`)
      
      // Fetch requests to ensure the list is up-to-date
      fetchRequests();
    } finally {
      // Remove the request ID from the processing list
      setProcessingRequestIds(prev => prev.filter(id => id !== requestId))
    }
  }

  if (isLoading && requests.length === 0) {
    return <p className="text-gray-500">Loading requests...</p>
  }

  if (requests.length === 0) {
    return <p className="text-gray-500">No pending requests</p>
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold mb-2">Pending Join Requests</h3>
      {requests.map((request) => (
        <Card key={request.id} className="border border-gray-200">
          <CardBody className="flex flex-row justify-between items-center p-4">
            <span className="font-medium">{request.username}</span>
            <div className="space-x-2">
              <Button
                color="success"
                size="sm"
                isLoading={processingRequestIds.includes(request.id)}
                isDisabled={processingRequestIds.includes(request.id)}
                onPress={() => handleRequest(request.id, 'accept')}
              >
                Accept
              </Button>
              <Button
                color="danger"
                size="sm"
                isLoading={processingRequestIds.includes(request.id)}
                isDisabled={processingRequestIds.includes(request.id)}
                onPress={() => handleRequest(request.id, 'reject')}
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
