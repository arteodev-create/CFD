import React, { useState } from 'react';
import { X } from 'lucide-react';
import VideoPlayer from './VideoPlayer';
import { getImageUrl } from '@shared/lib';

interface MediaGalleryProps {
    mediaUrls?: string[];
    gifUrl?: string;
    onRemove?: (index: number) => void;
    onMediaClick?: (index: number) => void;
    preview?: boolean;
    maxHeight?: string;
}

const isVideo = (url: string) => {
    if (url.startsWith('blob:')) {
        return url.includes('video') || /\.(mp4|mov|avi|webm)$/i.test(url);
    }
    return /\.(mp4|mov|avi|webm)$/i.test(url) || url.includes('video/upload');
};

const resolveMediaUrl = (url: string | null | undefined) => {
    if (!url) return null;
    return getImageUrl(url) || url;
};

type MediaShape = 'narrow' | 'medium' | 'wide' | null;
const mediaShapeCache = new Map<string, MediaShape>();

const getMediaShape = (width: number, height: number): Exclude<MediaShape, null> => {
    const ratio = width / Math.max(1, height);
    if (ratio < 0.9) return 'narrow';
    if (ratio < 1.55) return 'medium';
    return 'wide';
};

const getSingleMediaLayout = (shape: MediaShape, video: boolean) => {
    if (video) {
        return {
            outerClassName: 'w-full max-w-full',
            frameClassName: 'aspect-video w-full'
        };
    }

    if (shape === 'narrow') {
        return {
            outerClassName: 'w-full max-w-[360px]',
            frameClassName: 'aspect-[4/5] w-full'
        };
    }

    if (shape === 'medium') {
        return {
            outerClassName: 'w-full max-w-[520px]',
            frameClassName: 'aspect-[4/3] w-full'
        };
    }

    return {
        outerClassName: 'w-full max-w-full',
        frameClassName: 'aspect-[16/9] w-full'
    };
};

const MediaItem = ({ url, index, className = "", style = {}, onClick, onRemove, preview, onImageLoad }: {
    url: string,
    index: number,
    className?: string,
    style?: React.CSSProperties,
    onClick: (index: number, e?: React.MouseEvent) => void,
    onRemove?: (index: number) => void,
    preview: boolean,
    onImageLoad?: (width: number, height: number) => void
}) => {
    const [isLoaded, setIsLoaded] = useState(false);
    const [hasError, setHasError] = useState(false);
    const resolvedUrl = resolveMediaUrl(url) || url;
    const video = isVideo(resolvedUrl);
    const defaultClassName = video ? "w-full h-full object-contain" : "w-full h-full object-cover";
    const finalClassName = className || defaultClassName;

    return (
        <div
            className="relative w-full h-full group/image overflow-hidden flex items-center justify-center cursor-pointer"
            onClick={(e) => onClick(index, e)}
        >
            {video ? (
                <VideoPlayer src={resolvedUrl} className={finalClassName} preview={preview} style={style} />
            ) : (
                <>
                    {(!isLoaded || hasError) && (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <div className="h-full w-full bg-[#f7f9f9]" />
                            {hasError && (
                                <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-[12px] font-bold text-[#536471]">
                                    Media unavailable
                                </div>
                            )}
                        </div>
                    )}
                    <img
                        src={resolvedUrl}
                        alt=""
                        className={`${finalClassName} ${isLoaded && !hasError ? 'opacity-100' : 'opacity-0'}`}
                        style={style}
                        onLoad={(event) => {
                            setIsLoaded(true);
                            setHasError(false);
                            onImageLoad?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight);
                        }}
                        onError={() => {
                            setIsLoaded(false);
                            setHasError(true);
                        }}
                    />
                </>
            )}
            {onRemove && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRemove(index);
                    }}
                    className="absolute top-2 right-2 bg-black text-white p-1.5 border border-black hover:bg-black transition-colors z-10 group-hover/image:opacity-100"
                >
                    <X className="w-4 h-4" strokeWidth={1.2} />
                </button>
            )}
        </div>
    );
};

const MediaGallery: React.FC<MediaGalleryProps> = ({
    mediaUrls = [],
    gifUrl,
    onRemove,
    onMediaClick,
    preview = false,
    maxHeight = '450px'
}) => {
    const allMedia = [...mediaUrls, gifUrl].filter((url): url is string => Boolean(resolveMediaUrl(url)));
    const firstMedia = allMedia[0];
    const [singleMediaShape, setSingleMediaShape] = useState<MediaShape>(() => (
        firstMedia ? mediaShapeCache.get(firstMedia) || null : null
    ));

    if (allMedia.length === 0) return null;

    const handleMediaClick = (index: number, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (onMediaClick) {
            onMediaClick(index);
        }
    };

    return (
        <div className="w-full h-full overflow-hidden">
            {allMedia.length === 1 && (() => {
                const video = isVideo(allMedia[0]);
                const layout = getSingleMediaLayout(singleMediaShape, video);

                return (
                <div className="relative w-full flex justify-start">
                    <div 
                        className={`relative overflow-hidden cursor-pointer group border border-[#cfd9de] rounded-2xl bg-[#f7f9f9] ${layout.outerClassName}`}
                        style={{ maxHeight }}
                    >
                        <div className={layout.frameClassName}>
                            <MediaItem
                                url={allMedia[0]}
                                index={0}
                                className="w-full h-full object-cover"
                                style={{ display: 'block' }}
                                onClick={handleMediaClick}
                                onRemove={onRemove}
                                preview={preview}
                                onImageLoad={(width, height) => {
                                    const shape = getMediaShape(width, height);
                                    mediaShapeCache.set(allMedia[0], shape);
                                    setSingleMediaShape(shape);
                                }}
                            />
                        </div>
                    </div>
                </div>
                );
            })()}

            {allMedia.length === 2 && (
                <div className="grid grid-cols-2 gap-1 h-[320px] overflow-hidden border border-[#cfd9de] rounded-2xl shadow-none">
                    <MediaItem url={allMedia[0]} index={0} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                    <MediaItem url={allMedia[1]} index={1} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                </div>
            )}

            {allMedia.length === 3 && (
                <div className="flex gap-1 w-full aspect-[3/2] overflow-hidden border border-[#cfd9de] rounded-2xl shadow-none">
                    {/* Large preview on the left: 60% width, full height */}
                    <div className="basis-[60%] h-full">
                        <MediaItem url={allMedia[0]} index={0} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                    </div>
                    {/* Right column: 40% width with two stacked previews */}
                    <div className="basis-[40%] flex flex-col gap-1 h-full">
                        <div className="h-1/2 w-full overflow-hidden">
                            <MediaItem url={allMedia[1]} index={1} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                        </div>
                        <div className="h-1/2 w-full overflow-hidden">
                            <MediaItem url={allMedia[2]} index={2} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                        </div>
                    </div>
                </div>
            )}

            {allMedia.length >= 4 && (
                <div className="grid grid-cols-2 grid-rows-2 gap-1 w-full aspect-square overflow-hidden border border-[#cfd9de] rounded-2xl shadow-none">
                    <MediaItem url={allMedia[0]} index={0} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                    <MediaItem url={allMedia[1]} index={1} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                    <MediaItem url={allMedia[2]} index={2} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                    <div className="relative w-full h-full group/more cursor-pointer" onClick={(e) => handleMediaClick(3, e)}>
                        <MediaItem url={allMedia[3]} index={3} onClick={handleMediaClick} onRemove={onRemove} preview={preview} className="w-full h-full object-cover" />
                        {allMedia.length > 4 && (
                            <div className="absolute inset-0 bg-black/50  flex flex-col items-center justify-center transition-all group-hover/more:bg-black/60">
                                <span className="text-white text-3xl font-bold">+{allMedia.length - 3}</span>
                                <span className="text-white/80 text-xs font-medium mt-1">View more</span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default MediaGallery;
