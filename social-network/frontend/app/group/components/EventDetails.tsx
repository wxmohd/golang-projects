'use client';

import { useState, useEffect } from 'react';
import { Card, CardBody, CardHeader, CardFooter, Button, Spinner } from "@nextui-org/react";
import { Chip } from "@nextui-org/chip";
import { Separator } from "@radix-ui/react-separator";
import { CalendarIcon, UserGroupIcon, CheckIcon, XMarkIcon, ClockIcon, UserIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import toast from 'react-hot-toast';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface EventDetailsProps {
  eventId: number;
  groupId: number;
  socket?: WebSocket | null;
}

interface EventDetail {
  eventId: number;
  title: string;
  description: string;
  eventDate: string;
  createdAt: string;
  creatorName: string;
  creatorId: number;
  goingCount: number;
  notGoingCount: number;
  userResponse: string;
  attendees: Array<{
    userId: number;
    nickname: string;
    avatar?: string;
    response: string;
  }>;
}

export default function EventDetails({ eventId, groupId, socket }: EventDetailsProps) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [responding, setResponding] = useState(false);

  useEffect(() => {
    fetchEventDetails();
  }, [eventId, groupId]);

  // Handle WebSocket messages for real-time updates
  useEffect(() => {
    if (!socket) return;

    const handleWebSocketMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        console.log('EventDetails WebSocket message received:', data);
        
        // Handle group events
        if (data.type === 'groupEvent') {
          const { eventType, groupId: eventGroupId } = data.content;
          
          // Only process events for the current group
          if (parseInt(eventGroupId) !== groupId) {
            console.log('Ignoring event for different group', eventGroupId, 'current:', groupId);
            return;
          }
          
          console.log('Processing event:', eventType);
          
          switch (eventType) {
            case 'eventResponse':
              // Only process events related to the current event
              if (data.content.eventId !== eventId) return;
              
              // Get current user ID
              const currentUserId = parseInt(localStorage.getItem('userId') || '0');
              const responseUserId = data.content.userId;
              
              if (currentUserId === responseUserId) {
                console.log('Current user responded to event, refreshing details');
                // If it's the current user's response, refresh everything
                fetchEventDetails();
              } else {
                console.log('Another user responded to event, updating counts only');
                // If it's another user, just update the counts without changing the current user's response
                const { goingCount, notGoingCount } = data.content;
                setEvent(prev => {
                  if (!prev) return prev;
                  return {
                    ...prev,
                    goingCount,
                    notGoingCount,
                    // Don't change the current user's response
                  };
                });
                
                // Still fetch the full details to update the attendees list
                fetchEventDetails();
              }
              break;
              
            case 'memberLeft':
              // If the current user left, we don't need to do anything here
              // as the parent component will handle the redirect
              // For other users, we'll just refresh the event details to get updated data
              const { userId: leftUserId } = data.content;
              const currUserId = parseInt(localStorage.getItem('userId') || '0');
              
              if (leftUserId !== currUserId) {
                console.log('Another member left, refreshing event details');
                fetchEventDetails();
              } else {
                console.log('Current user left, parent component will handle redirect');
              }
              break;
            case 'memberKicked':
              const kickedUserId = data.content.userId;
              const userIdFromStorage = localStorage.getItem('userId');
              const isCurrentUserKicked = userIdFromStorage && parseInt(userIdFromStorage) === kickedUserId;
              
              // If the current user is the one who was kicked from this group
              if (isCurrentUserKicked && data.content.groupId === groupId) {
                console.log('Current user was kicked from this group in EventDetails');
                // The redirect will be handled by the parent component
              }
              break;
          }
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    };

    socket.addEventListener('message', handleWebSocketMessage);
    
    return () => {
      socket.removeEventListener('message', handleWebSocketMessage);
    };
  }, [socket, groupId, eventId]);

  const fetchEventDetails = async () => {
    if (!eventId || !groupId) return;
    
    try {
      setLoading(true);
      const response = await axios.get(`${BASE_URL}/api/group/events/${eventId}`, {
        params: { groupId },
        withCredentials: true
      });

      if (response.data.success) {
        setEvent(response.data.event);
      } else {
        setError(response.data.error || 'Failed to fetch event details');
      }
    } catch (err) {
      console.error('Error fetching event details:', err);
      setError('Failed to fetch event details');
    } finally {
      setLoading(false);
    }
  };

  const handleResponse = async (status: 'going' | 'not_going') => {
    if (!event) return;
    
    try {
      setResponding(true);
      const response = await axios.post(`${BASE_URL}/api/group/events/respond`, {
        eventId,
        groupId,
        status
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        // If the status is 'none', it means the response was removed (toggled off)
        if (response.data.status === 'none' || (event.userResponse === status)) {
          toast.success(`Response removed`);
        } else {
          toast.success(`You are ${status === 'going' ? 'attending' : 'not attending'} this event`);
        }
        fetchEventDetails(); // Refresh event details
      } else {
        toast.error(response.data.error || 'Failed to update response');
      }
    } catch (err) {
      console.error('Error updating response:', err);
      toast.error('Failed to update response');
    } finally {
      setResponding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-8">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardBody>
          <p className="text-danger">{error}</p>
        </CardBody>
      </Card>
    );
  }

  if (!event) {
    return (
      <Card>
        <CardBody>
          <p>Event not found</p>
        </CardBody>
      </Card>
    );
  }

  const eventDate = new Date(event.eventDate);
  const isUpcoming = eventDate > new Date();

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col items-start gap-1 pb-0">
        <h2 className="text-xl font-bold">{event.title}</h2>
        <div className="flex items-center gap-2 text-gray-500">
          <UserIcon className="h-4 w-4" />
          <span>Created by {event.creatorName}</span>
        </div>
      </CardHeader>
      
      <Separator className="my-3" />
      
      <CardBody className="py-2">
        <div className="space-y-4">
          <p className="text-gray-700">{event.description}</p>
          
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-primary" />
              <span className="font-medium">
                {eventDate.toLocaleDateString(undefined, { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <ClockIcon className="h-5 w-5 text-primary" />
              <span className="font-medium">
                {eventDate.toLocaleTimeString(undefined, { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </span>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-3 mt-4">
            <Chip 
              color="success" 
              variant="flat" 
              startContent={<CheckIcon className="h-4 w-4" />}
            >
              {event.goingCount} Going
            </Chip>
            <Chip 
              color="danger" 
              variant="flat" 
              startContent={<XMarkIcon className="h-4 w-4" />}
            >
              {event.notGoingCount} Not Going
            </Chip>
          </div>
        </div>
      </CardBody>
      
      <Separator />
      
      <CardFooter className="flex justify-between">
        <div className="text-sm text-gray-500">
          {isUpcoming ? 'Upcoming event' : 'Past event'}
        </div>
        
        {isUpcoming && (
          <div className="flex gap-2">
            <Button
              color={event.userResponse === 'going' ? 'success' : 'default'}
              variant={event.userResponse === 'going' ? 'solid' : 'light'}
              startContent={<CheckIcon className="h-4 w-4" />}
              onPress={() => handleResponse('going')}
              isLoading={responding}
              isDisabled={responding}
            >
              {event.goingCount > 0 && `${event.goingCount} `}Going
            </Button>
            <Button
              color={event.userResponse === 'not_going' ? 'danger' : 'default'}
              variant={event.userResponse === 'not_going' ? 'solid' : 'light'}
              startContent={<XMarkIcon className="h-4 w-4" />}
              onPress={() => handleResponse('not_going')}
              isLoading={responding}
              isDisabled={responding}
            >
              {event.notGoingCount > 0 && `${event.notGoingCount} `}Not Going
            </Button>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}