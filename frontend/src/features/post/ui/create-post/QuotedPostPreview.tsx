import React from 'react';
import { Post } from '@entities/post/model';
import PostPreview from '../PostPreview';

interface QuotedPostPreviewProps {
    post: Post;
    onRemove?: () => void;
}

const QuotedPostPreview: React.FC<QuotedPostPreviewProps> = ({ post }) => {
    if (!post) return null;

    return (
        <div className="mt-3">
            <PostPreview post={post} type="quote" />
        </div>
    );
};

export default QuotedPostPreview;
