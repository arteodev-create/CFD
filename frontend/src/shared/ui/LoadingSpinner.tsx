import React from 'react';
import { cn } from '@shared/lib';

interface LoadingSpinnerProps {
    size?: 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
    label?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ 
    size = 'md', 
    className
}) => {
    const sizeMap = {
        sm: 'h-5 w-5',
        md: 'h-7 w-7',
        lg: 'h-8 w-8',
        xl: 'h-9 w-9'
    };

    const barMap = {
        sm: 'h-[30%] w-[11%] rounded-full',
        md: 'h-[31%] w-[11%] rounded-full',
        lg: 'h-[31%] w-[11%] rounded-full',
        xl: 'h-[31%] w-[11%] rounded-full'
    };

    const bars = Array.from({ length: 12 });

    return (
        <div className={cn("flex flex-col items-center justify-center py-12", className)}>
            <div
                className={cn("relative", sizeMap[size])}
                role="status"
                aria-label="Loading"
            >
                <style>{`
                    @keyframes arteo-spinner-fade {
                        0% { opacity: 1; }
                        100% { opacity: 0.18; }
                    }
                `}</style>
                {bars.map((_, index) => (
                    <span
                        key={index}
                        className={cn(
                            "absolute left-1/2 top-1/2 block origin-[50%_155%] bg-[#0f1419]",
                            barMap[size]
                        )}
                        style={{
                            transform: `translate(-50%, -155%) rotate(${index * 30}deg)`,
                            animation: 'arteo-spinner-fade 1s linear infinite',
                            animationDelay: `${-(12 - index) / 12}s`,
                            opacity: Math.max(0.18, (index + 1) / 12)
                        }}
                    />
                ))}
            </div>
        </div>
    );
};
