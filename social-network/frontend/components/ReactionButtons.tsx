import React from 'react';
import { Button } from "@nextui-org/react";
import { ThumbsUp, ThumbsDown } from 'lucide-react';

interface ReactionButtonsProps {
    likes: number;
    dislikes: number;
    userReaction: string | null;
    onReact: (type: 'like' | 'dislike') => Promise<void>;
    className?: string;
}

export default function ReactionButtons({ 
    likes, 
    dislikes, 
    userReaction, 
    onReact,
    className = ''
}: ReactionButtonsProps) {
    return (
        <div className={`flex gap-2 ${className}`}>
            <Button
                isIconOnly
                size="sm"
                variant={userReaction === 'like' ? 'solid' : 'light'}
                color={userReaction === 'like' ? 'primary' : 'default'}
                onClick={() => onReact('like')}
                className="flex items-center gap-1"
            >
                <div className="flex items-center gap-1">
                    <ThumbsUp size={16} />
                    <span>{likes}</span>
                </div>
            </Button>
            <Button
                isIconOnly
                size="sm"
                variant={userReaction === 'dislike' ? 'solid' : 'light'}
                color={userReaction === 'dislike' ? 'danger' : 'default'}
                onClick={() => onReact('dislike')}
                className="flex items-center gap-1"
            >
                <div className="flex items-center gap-1">
                    <ThumbsDown size={16} />
                    <span>{dislikes}</span>
                </div>
            </Button>
        </div>
    );
}
