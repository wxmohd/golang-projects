'use client';

import React, { useState, useEffect } from 'react';
import { Button, CardBody, CardHeader, Modal, ModalContent, ModalHeader, ModalBody } from "@nextui-org/react";
import { Card } from "@nextui-org/card";
import { Chip } from "@nextui-org/chip";
import { Separator } from "@radix-ui/react-separator";
import axios from 'axios';
import { CalendarIcon, UserGroupIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import EventDetails from './EventDetails';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface Event {
    eventId: number;
    title: string;
    description: string;
    eventDate: string;
    createdAt: string;
    creatorName: string;
    goingCount: number;
    notGoingCount: number;
    userResponse: string;
}

interface GroupEventsProps {
    groupId: number;
    refreshTrigger: number;
    socket: WebSocket | null;
}

export default function GroupEvents({ groupId, refreshTrigger, socket }: GroupEventsProps) {
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedEvent, setSelectedEvent] = useState<number | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [updatingEventId, setUpdatingEventId] = useState<number | null>(null);
    const [fetchAttempts, setFetchAttempts] = useState<number>(0);
    const [lastFetchTime, setLastFetchTime] = useState<number>(0);

    const fetchEvents = async (retryCount = 0) => {
        if (!groupId) return;
        
        // Prevent excessive retries within a short time period
        const now = Date.now();
        if (now - lastFetchTime < 2000 && fetchAttempts > 3) {
            console.log('Too many fetch attempts in a short time, using empty events list');
            setEvents([]);
            setLoading(false);
            return;
        }
        
        // Update fetch tracking
        setFetchAttempts(prev => prev + 1);
        setLastFetchTime(now);
        
        try {
            if (retryCount === 0) {
                setLoading(true);
            }
            
            console.log(`Fetching events for group ${groupId}`);
            
            // Use AbortController for better timeout handling
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout
            
            const response = await axios.get(`${BASE_URL}/api/group/events`, {
                params: { 
                    groupId,
                    _t: Date.now() // Add cache busting parameter
                },
                withCredentials: true,
                timeout: 8000, // Increased timeout
                signal: controller.signal
            });
            
            clearTimeout(timeoutId);

            if (response.data.success) {
                // Check if we actually got events back
                if (response.data.events && Array.isArray(response.data.events)) {
                    console.log(`Received ${response.data.events.length} events for group ${groupId}`);
                    setEvents(response.data.events);
                } else {
                    console.warn('Received success response but no events array');
                    setEvents([]);
                }
                setError(''); // Clear any previous errors
                setFetchAttempts(0); // Reset attempt counter on success
            } else {
                // If we get an error response but not unauthorized
                handleFetchError(retryCount, response.data.error || 'Failed to fetch events');
            }
        } catch (err: any) {
            console.error('Error fetching events:', err);
            
            // Check if it's an unauthorized error
            if (err.response && (err.response.status === 401 || err.response.status === 403)) {
                handleFetchError(retryCount, 'Session expired. Please refresh the page.', 2000);
            } else if (err.name === 'AbortError' || err.code === 'ECONNABORTED') {
                handleFetchError(retryCount, 'Request timed out. Please try again.', 2000);
            } else {
                handleFetchError(retryCount, 'Failed to fetch events. Please try again.');
            }
        } finally {
            if (retryCount === 0) {
                setLoading(false);
            }
        }
    };
    
    // Helper function to handle errors with exponential backoff
    const handleFetchError = (retryCount: number, errorMessage: string, baseDelay = 1000) => {
        if (retryCount < 2) { // Limit to 2 retries (3 total attempts)
            // Use exponential backoff
            const retryDelay = Math.min(baseDelay * Math.pow(2, retryCount), 5000);
            console.log(`Retrying events fetch in ${retryDelay}ms (attempt ${retryCount + 1}/3)...`);
            setTimeout(() => fetchEvents(retryCount + 1), retryDelay);
        } else {
            setError(errorMessage);
            setEvents([]);
            setLoading(false);
        }
    };

    useEffect(() => {
        if (groupId) {
            fetchEvents();
        }
    }, [groupId, refreshTrigger, socket]);

    useEffect(() => {
        if (groupId) {
            // Set up a periodic refresh every 30 seconds
            const refreshInterval = setInterval(() => {
                if (!loading) { // Only refresh if we're not already loading
                    console.log('Performing periodic events refresh');
                    fetchEvents();
                }
            }, 30000);
            
            // Also refresh immediately when the component mounts
            fetchEvents();
            
            return () => clearInterval(refreshInterval);
        }
    }, [groupId]);

    // Handle WebSocket messages for real-time updates
    useEffect(() => {
        if (!socket) return;

        const handleWebSocketMessage = (event: MessageEvent) => {
            try {
                const data = JSON.parse(event.data);
                console.log('WebSocket message in GroupEvents:', data);
                
                // Handle group events
                if (data.type === 'groupEvent') {
                    const { eventType, groupId: eventGroupId } = data.content;
                    
                    // Only process events for the current group
                    if (parseInt(eventGroupId) !== groupId) {
                        console.log('Ignoring event for different group', eventGroupId, 'current:', groupId);
                        return;
                    }
                    
                    console.log('Processing group event:', eventType, 'for group:', groupId);
                    
                    switch (eventType) {
                        case 'newEvent':
                            // Add the new event to the list
                            const newEvent = data.content.event;
                            setEvents(prevEvents => {
                                // Check if event already exists
                                const exists = prevEvents.some(e => e.eventId === newEvent.eventId);
                                if (exists) return prevEvents;
                                
                                return [...prevEvents, newEvent];
                            });
                            break;
                            
                        case 'eventResponse':
                            // Update event response counts and status
                            const { eventId, status, goingCount, notGoingCount, userId } = data.content;
                            
                            setEvents(prevEvents => 
                                prevEvents.map(event => {
                                    if (event.eventId === eventId) {
                                        // Update the event with new counts
                                        return {
                                            ...event,
                                            goingCount,
                                            notGoingCount,
                                            // Only update userResponse if this is the current user's response
                                            userResponse: userId === parseInt(localStorage.getItem('userId') || '0') 
                                                ? status 
                                                : event.userResponse
                                        };
                                    }
                                    return event;
                                })
                            );
                            break;
                            
                        case 'memberLeft':
                            // If the current user left, we don't need to do anything here
                            // as the parent component will handle the redirect
                            // For other users, we'll just refresh the events to get updated data
                            const { userId: leftUserId } = data.content;
                            const currentUserId = parseInt(localStorage.getItem('userId') || '0');
                            
                            if (leftUserId !== currentUserId) {
                                console.log('Another member left, refreshing events');
                                fetchEvents();
                            } else {
                                console.log('Current user left, parent component will handle redirect');
                            }
                            break;
                        case 'memberKicked':
                            const kickedUserId = data.content.userId;
                            const isCurrentUserKicked = localStorage.getItem('userId') && parseInt(localStorage.getItem('userId') || '0') === kickedUserId;
                            
                            // If the current user is the one who was kicked from this group
                            if (isCurrentUserKicked && data.content.groupId === groupId) {
                                console.log('Current user was kicked from this group in GroupEvents');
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
    }, [socket, groupId]);

    const handleResponse = async (eventId: number, status: string) => {
        try {
            setUpdatingEventId(eventId);
            
            // Find the current event
            const currentEvent = events.find(e => e.eventId === eventId);
            if (!currentEvent) return;
            
            // Determine if we're toggling off the current response
            const isToggling = currentEvent.userResponse === status;
            
            // Calculate the changes to going/not going counts
            let goingChange = 0;
            let notGoingChange = 0;
            
            // If user already had a response, we need to decrement that count
            if (currentEvent.userResponse === 'going') {
                goingChange = -1;
            } else if (currentEvent.userResponse === 'not_going') {
                notGoingChange = -1;
            }
            
            // Increment the count for the new response (if not toggling off)
            if (!isToggling && status === 'going') {
                goingChange += 1;
            } else if (!isToggling && status === 'not_going') {
                notGoingChange += 1;
            }
            
            // For optimistic UI update - if toggling, set to empty string (no response)
            const newStatus = isToggling ? '' : status;
            
            // Optimistically update the UI
            setEvents(prevEvents => 
                prevEvents.map(event => {
                    if (event.eventId === eventId) {
                        return {
                            ...event,
                            userResponse: newStatus,
                            goingCount: event.goingCount + goingChange,
                            notGoingCount: event.notGoingCount + notGoingChange
                        };
                    }
                    return event;
                })
            );
            
            // Send the actual request - the backend already handles toggling off
            // when the same status is sent again
            const response = await axios.post(`${BASE_URL}/api/group/events/respond`, {
                eventId,
                groupId,
                status: status // Always send the actual status, backend will handle toggling
            }, {
                withCredentials: true
            });

            if (!response.data.success) {
                throw new Error(response.data.error || 'Failed to update response');
            }
            // The WebSocket will handle any further updates if needed
        } catch (err) {
            console.error('Error updating response:', err);
            setError('Failed to update response');
            
            // Revert the optimistic update on error
            fetchEvents();
        } finally {
            setUpdatingEventId(null);
        }
    };

    const handleGoingClick = (eventId: number) => {
        handleResponse(eventId, 'going');
    };

    const handleNotGoingClick = (eventId: number) => {
        handleResponse(eventId, 'not_going');
    };

    const handleEventClick = (eventId: number) => {
        setSelectedEvent(eventId);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        // Refresh events when modal is closed to get updated responses
        fetchEvents();
    };

    if (loading) {
        return <div className="text-gray-500 p-4 flex items-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900"></div>
            Loading events...
        </div>;
    }

    if (error) {
        // Show error but also add a retry button
        return (
            <div className="p-4">
                <p className="text-red-500 mb-2">{error}</p>
                <Button 
                    size="sm" 
                    color="primary" 
                    onPress={() => {
                        setError('');
                        fetchEvents();
                    }}
                >
                    Retry
                </Button>
            </div>
        );
    }

    if (!events || events.length === 0) {
        return <div className="text-gray-500 p-4">
            <p>No events scheduled</p>
        </div>;
    }

    return (
        <div className="space-y-4">
            {events.map((event) => (
                <Card 
                    key={event.eventId} 
                    className="w-full cursor-pointer hover:shadow-md transition-shadow" 
                >
                    <CardHeader 
                        className="flex justify-between items-center"
                        onClick={() => handleEventClick(event.eventId)}
                    >
                        <div>
                            <h3 className="text-lg font-semibold">{event.title}</h3>
                            <p className="text-sm text-gray-500">Created by {event.creatorName}</p>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Chip
                                startContent={<CalendarIcon className="w-4 h-4" />}
                                variant="flat"
                                color="primary"
                            >
                                {new Date(event.eventDate).toLocaleString()}
                            </Chip>
                        </div>
                    </CardHeader>
                    <Separator />
                    <CardBody>
                        <p className="mb-4">{event.description}</p>
                        <div className="flex items-center justify-between">
                            <div className="flex space-x-4">
                                <div className="flex items-center space-x-2">
                                    <UserGroupIcon className="w-5 h-5 text-green-500" />
                                    <span>{event.goingCount} going</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <XMarkIcon className="w-5 h-5 text-red-500" />
                                    <span>{event.notGoingCount} not going</span>
                                </div>
                            </div>
                            <div className="flex gap-1 mt-2">
                                <Button
                                    size="sm"
                                    color={event.userResponse === 'going' ? 'success' : 'default'}
                                    variant={event.userResponse === 'going' ? 'solid' : 'light'}
                                    startContent={<CheckIcon className="h-4 w-4" />}
                                    onPress={() => handleGoingClick(event.eventId)}
                                    isLoading={updatingEventId === event.eventId}
                                    isDisabled={updatingEventId !== null}
                                >
                                    {event.goingCount > 0 && `${event.goingCount} `}Going
                                </Button>
                                <Button
                                    size="sm"
                                    color={event.userResponse === 'not_going' ? 'danger' : 'default'}
                                    variant={event.userResponse === 'not_going' ? 'solid' : 'light'}
                                    startContent={<XMarkIcon className="h-4 w-4" />}
                                    onPress={() => handleNotGoingClick(event.eventId)}
                                    isLoading={updatingEventId === event.eventId}
                                    isDisabled={updatingEventId !== null}
                                >
                                    {event.notGoingCount > 0 && `${event.notGoingCount} `}Not Going
                                </Button>
                            </div>
                        </div>
                    </CardBody>
                </Card>
            ))}
        </div>
    );
}