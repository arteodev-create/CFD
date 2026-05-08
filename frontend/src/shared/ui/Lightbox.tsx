import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Maximize2, Minimize2, Download, Share2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { getImageUrl } from '@shared/lib';

interface LightboxProps {
    isOpen: boolean;
    onClose: () => void;
    mediaUrls: string[];
    initialIndex?: number;
    pageUrlBuilder?: (index: number) => string;
    shareUrl?: string;
    onIndexChange?: (index: number) => void;
}

const Lightbox: React.FC<LightboxProps> = ({
    isOpen,
    onClose,
    mediaUrls,
    initialIndex = 0,
    pageUrlBuilder,
    shareUrl,
    onIndexChange
}) => {
    const resolvedMediaUrls = mediaUrls
        .map((url) => getImageUrl(url) || url)
        .filter(Boolean);
    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [isZoomed, setIsZoomed] = useState(false);
    const [dragStartX, setDragStartX] = useState<number | null>(null);

    useEffect(() => {
        if (isOpen) {
            setCurrentIndex(initialIndex);
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    }, [isOpen, initialIndex]);

    useEffect(() => {
        if (!isOpen || !pageUrlBuilder) return;
        const nextUrl = pageUrlBuilder(currentIndex);
        if (nextUrl && `${window.location.pathname}${window.location.search}` !== nextUrl) {
            window.history.replaceState(window.history.state, '', nextUrl);
        }
    }, [currentIndex, isOpen, pageUrlBuilder]);

    useEffect(() => {
        if (!isOpen) return;
        onIndexChange?.(currentIndex);
    }, [currentIndex, isOpen, onIndexChange]);

    const handleNext = (e: React.MouseEvent) => {
        e.stopPropagation();
        setCurrentIndex((prev) => (prev + 1) % resolvedMediaUrls.length);
        setIsZoomed(false);
    };

    const handlePrev = (e: React.MouseEvent) => {
        e.stopPropagation();
        setCurrentIndex((prev) => (prev - 1 + resolvedMediaUrls.length) % resolvedMediaUrls.length);
        setIsZoomed(false);
    };

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
            if (event.key === 'ArrowRight' && resolvedMediaUrls.length > 1) {
                setCurrentIndex((prev) => (prev + 1) % resolvedMediaUrls.length);
                setIsZoomed(false);
            }
            if (event.key === 'ArrowLeft' && resolvedMediaUrls.length > 1) {
                setCurrentIndex((prev) => (prev - 1 + resolvedMediaUrls.length) % resolvedMediaUrls.length);
                setIsZoomed(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, resolvedMediaUrls.length, onClose]);

    const currentUrl = resolvedMediaUrls[currentIndex];
    const handleDownload = (event: React.MouseEvent) => {
        event.stopPropagation();
        const link = document.createElement('a');
        link.href = currentUrl;
        link.download = `arteo-media-${currentIndex + 1}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
    };

    const handleShare = async (event: React.MouseEvent) => {
        event.stopPropagation();
        const urlToShare = pageUrlBuilder ? pageUrlBuilder(currentIndex) : shareUrl || currentUrl;
        try {
            if (navigator.share) {
                await navigator.share({ url: urlToShare, title: 'Arteo media' });
            } else {
                await navigator.clipboard.writeText(urlToShare);
            }
        } catch {
            await navigator.clipboard?.writeText(urlToShare).catch(() => undefined);
        }
    };

    if (!isOpen || typeof document === 'undefined' || resolvedMediaUrls.length === 0) return null;

    return createPortal(
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/95 backdrop-blur-xl"
                onClick={onClose}
            >
                {/* Header Controls */}
                <div className="absolute top-0 inset-x-0 p-6 flex items-center justify-between z-10">
                    <div className="text-white/60 text-sm font-bold tracking-tighter">
                        {currentIndex + 1} <span className="opacity-30">/</span> {resolvedMediaUrls.length}
                    </div>
                    <div className="flex items-center gap-4">
                        <button
                            onClick={handleShare}
                            className="p-2 text-white/50 hover:text-white transition-colors"
                            aria-label="Share media"
                        >
                            <Share2 size={22} />
                        </button>
                        <button
                            onClick={handleDownload}
                            className="p-2 text-white/50 hover:text-white transition-colors"
                            aria-label="Download media"
                        >
                            <Download size={22} />
                        </button>
                        <button 
                            onClick={(e) => { e.stopPropagation(); setIsZoomed(!isZoomed); }}
                            className="p-2 text-white/50 hover:text-white transition-colors"
                        >
                            {isZoomed ? <Minimize2 size={24} /> : <Maximize2 size={24} />}
                        </button>
                        <button 
                            onClick={(e) => { e.stopPropagation(); onClose(); }}
                            className="p-3 bg-white/5 hover:bg-white/10 text-white rounded-full transition-all active:scale-95"
                        >
                            <X size={24} />
                        </button>
                    </div>
                </div>

                {/* Navigation Buttons */}
                {resolvedMediaUrls.length > 1 && (
                    <>
                        <button 
                            onClick={handlePrev}
                            className="absolute left-6 p-4 bg-white/5 hover:bg-white/10 text-white rounded-full transition-all z-10"
                        >
                            <ChevronLeft size={32} />
                        </button>
                        <button 
                            onClick={handleNext}
                            className="absolute right-6 p-4 bg-white/5 hover:bg-white/10 text-white rounded-full transition-all z-10"
                        >
                            <ChevronRight size={32} />
                        </button>
                    </>
                )}

                {/* Main Content */}
                <motion.div
                    key={currentUrl}
                    initial={{ opacity: 0, scale: 0.9, y: 20 }}
                    animate={{ 
                        opacity: 1, 
                        scale: isZoomed ? 1.5 : 1, 
                        y: 0 
                    }}
                    exit={{ opacity: 0, scale: 0.9, y: 20 }}
                    transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                    className="relative cursor-default"
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => setDragStartX(e.clientX)}
                    onPointerUp={(e) => {
                        if (dragStartX === null || resolvedMediaUrls.length <= 1) return;
                        const delta = e.clientX - dragStartX;
                        if (Math.abs(delta) > 60) {
                            if (delta < 0) setCurrentIndex((prev) => (prev + 1) % resolvedMediaUrls.length);
                            else setCurrentIndex((prev) => (prev - 1 + resolvedMediaUrls.length) % resolvedMediaUrls.length);
                            setIsZoomed(false);
                        }
                        setDragStartX(null);
                    }}
                >
                    <img 
                        src={currentUrl} 
                        alt={`Media ${currentIndex}`}
                        className="max-w-[90vw] max-h-[85vh] object-contain rounded-[8px] shadow-none"
                    />
                </motion.div>
            </motion.div>
        </AnimatePresence>,
        document.body
    );
};

export default Lightbox;
