'use client';

import { useState, useEffect } from 'react';
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input } from "@nextui-org/react";
import axios from 'axios';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface CreateEventModalProps {
    isOpen: boolean;
    onClose: () => void;
    groupId: number;
    onEventCreated: () => void;
}

export default function CreateEventModal({ isOpen, onClose, groupId, onEventCreated }: CreateEventModalProps) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [dateTime, setDateTime] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [minDateTime, setMinDateTime] = useState('');

    useEffect(() => {
        const now = new Date();
        // Format to YYYY-MM-DDThh:mm
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');

        setMinDateTime(`${year}-${month}-${day}T${hours}:${minutes}`);
    }, []);

    const handleSubmit = async () => {
        // Validate inputs
        if (!title.trim()) {
            setError('Event title is required');
            return;
        }

        if (!dateTime) {
            setError('Event date and time are required');
            return;
        }

        const eventDate = new Date(dateTime);
        const now = new Date();

        if (eventDate <= now) {
            setError('Event date must be in the future');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const response = await axios.post(`${BASE_URL}/api/groups/events/create`, {
                groupId,
                title,
                description,
                dateTime: eventDate.toISOString()
            }, { withCredentials: true });

            // Check if response contains data
            if (response.data && response.data.success) {
                // Reset form fields
                setTitle('');
                setDescription('');
                setDateTime('');
                setError('');
                
                // Notify parent component and close modal
                onEventCreated();
                onClose();
            } else {
                // Handle error from API response
                const errorMessage = response.data?.message || 'Failed to create event';
                setError(errorMessage);
                console.error('API Error:', errorMessage);
            }
        } catch (err: any) {
            // Improved error logging
            console.error('Error creating event:', err);
            const errorMessage = err.response?.data?.message || err.message || 'An error occurred while creating the event';
            setError(errorMessage);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">Create Group Event</ModalHeader>
                <ModalBody>
                    {error && (
                        <div className="text-red-500 text-sm mb-4">{error}</div>
                    )}
                    <Input
                        label="Event Title"
                        placeholder="Enter event title"
                        value={title}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                    />
                    <div className="space-y-1">
                        <label className="text-sm font-medium text-foreground">
                            Description
                        </label>
                        <textarea
                            placeholder="Enter event description"
                            value={description}
                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
                            rows={5}
                            className="w-full rounded-md border border-default-200 bg-background p-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            style={{ resize: 'none' }}
                        />
                    </div>
                    <Input
                        type="datetime-local"
                        label="Date and Time"
                        value={dateTime}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDateTime(e.target.value)}
                        min={minDateTime}
                    />
                </ModalBody>
                <ModalFooter>
                    <Button color="danger" variant="light" onPress={onClose}>
                        Cancel
                    </Button>
                    <Button color="primary" onPress={handleSubmit} isLoading={isLoading}>
                        Create Event
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
