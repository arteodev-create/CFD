export type SocialToastType = 'default' | 'loading' | 'success' | 'error';

export interface SocialToastPayload {
  id?: string | number;
  message: string;
  type?: SocialToastType;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void | Promise<void>;
  };
}

const emit = (payload: SocialToastPayload) => {
  if (typeof window === 'undefined') return payload.id || Date.now();
  const id = payload.id || `social-toast-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.dispatchEvent(new CustomEvent('arteo:social-toast', {
    detail: {
      type: 'show',
      toast: {
        duration: 2200,
        type: 'default',
        ...payload,
        id,
      },
    },
  }));
  return id;
};

export const socialToast = {
  liked: () => emit({ message: 'Liked', type: 'success' }),
  unliked: () => emit({ message: 'Like removed' }),
  reposted: () => emit({ message: 'Reposted', type: 'success' }),
  unreposted: () => emit({ message: 'Repost removed' }),
  bookmarked: () => emit({ message: 'Saved', type: 'success' }),
  unbookmarked: () => emit({ message: 'Removed from saved' }),
  postCreated: () => emit({ message: 'Post sent', type: 'success' }),
  posting: () => emit({ message: 'Posting...', type: 'loading', duration: Infinity }),
  posted: (toastId?: string | number, onView?: () => void) => emit({
    id: toastId,
    message: 'Posted',
    type: 'success',
    duration: 5000,
    action: onView ? {
      label: 'Xem',
      onClick: onView,
    } : undefined,
  }),
  postFailed: (message: string, onEdit?: () => void | Promise<void>, toastId?: string | number) => emit({
    id: toastId,
    message,
    type: 'error',
    duration: onEdit ? 6000 : 3800,
    action: onEdit ? {
      label: 'Edit',
      onClick: onEdit,
    } : undefined,
  }),
  postUpdated: () => emit({ message: 'Post updated', type: 'success' }),
  replyCreated: () => emit({ message: 'Reply sent', type: 'success' }),
  quoteCreated: () => emit({ message: 'Quote posted', type: 'success' }),
  linkCopied: () => emit({ message: 'Link copied', type: 'success' }),
  hidden: (onUndo?: () => void | Promise<void>) => emit({
    message: 'Post hidden',
    duration: onUndo ? 5000 : 2200,
    action: onUndo ? { label: 'Undo', onClick: onUndo } : undefined,
  }),
  feedbackSaved: (onUndo?: () => void | Promise<void>) => emit({
    message: 'Feedback saved',
    duration: onUndo ? 5000 : 2200,
    action: onUndo ? { label: 'Undo', onClick: onUndo } : undefined,
  }),
  muted: () => emit({ message: 'Muted', type: 'success' }),
  blocked: () => emit({ message: 'Blocked', type: 'success' }),
  reported: () => emit({ message: 'Report sent', type: 'success' }),
  profileSaving: () => emit({ message: 'Saving profile...', type: 'loading', duration: Infinity }),
  profileUpdated: (toastId?: string | number) => emit({
    id: toastId,
    message: 'Profile updated',
    type: 'success',
  }),
  profileUpdateFailed: (message: string, toastId?: string | number) => emit({
    id: toastId,
    message,
    type: 'error',
    duration: 3800,
  }),
  error: (message = 'Something went wrong', toastId?: string | number) => emit({
    id: toastId,
    message,
    type: 'error',
    duration: 3200,
  }),
};
