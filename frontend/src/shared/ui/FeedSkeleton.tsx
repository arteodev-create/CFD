import React from 'react';
import { cn } from '@shared/lib';

interface FeedSkeletonProps {
  count?: number;
  className?: string;
  mediaEvery?: number;
}

export const FeedSkeleton: React.FC<FeedSkeletonProps> = ({ count = 4, className, mediaEvery = 2 }) => (
  <div className={cn('w-full bg-white', className)} aria-label="Loading content">
    {Array.from({ length: count }).map((_, index) => (
      <div key={index} className="flex gap-3 border-b border-[#eff3f4] px-4 py-4">
        <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#eff3f4]" />
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex items-center gap-2">
            <div className="h-3.5 w-28 animate-pulse rounded-full bg-[#eff3f4]" />
            <div className="h-3.5 w-20 animate-pulse rounded-full bg-[#eff3f4]" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded-full bg-[#eff3f4]" />
            <div className="h-3.5 w-4/5 animate-pulse rounded-full bg-[#eff3f4]" />
          </div>
          {mediaEvery > 0 && index % mediaEvery === 0 && (
            <div className="mt-4 aspect-[1.91/1] w-full animate-pulse rounded-[12px] bg-[#eff3f4]" />
          )}
          <div className="mt-4 flex gap-10">
            <div className="h-3 w-10 animate-pulse rounded-full bg-[#eff3f4]" />
            <div className="h-3 w-10 animate-pulse rounded-full bg-[#eff3f4]" />
            <div className="h-3 w-10 animate-pulse rounded-full bg-[#eff3f4]" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export default FeedSkeleton;
