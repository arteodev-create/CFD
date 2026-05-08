import React from 'react';
import { cn } from '@shared/lib';
import { LoadingSpinner } from './LoadingSpinner';

interface PageLoaderProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  delayMs?: number;
}

export const PageLoader: React.FC<PageLoaderProps> = ({ className, size = 'lg', delayMs = 600 }) => {
  const [show, setShow] = React.useState(delayMs <= 0);

  React.useEffect(() => {
    if (delayMs <= 0) {
      setShow(true);
      return;
    }

    const timer = window.setTimeout(() => setShow(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!show) {
    return <div className={cn('min-h-[60vh] w-full bg-white', className)} />;
  }

  return (
    <div className={cn('flex min-h-[60vh] w-full items-center justify-center bg-white', className)}>
      <LoadingSpinner size={size} />
    </div>
  );
};
