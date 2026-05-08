const SPAM_MESSAGE_BY_CODE: Record<string, string> = {
  SPAM_CONTENT_REPETITIVE: 'Text looks too repetitive. Edit it a bit and try again.',
  SPAM_CONTENT_DENSE: 'Too many links, mentions, or hashtags in one post.',
  SPAM_CONTENT_EMPTY: 'Add text, media, a GIF, or a poll before posting.',
  SPAM_POSTING_TOO_FAST: 'You are posting too fast. Wait a moment and try again.',
  SPAM_BURST_LIMIT: 'You have posted a lot recently. Slow down for a few minutes.',
  SPAM_DUPLICATE_CONTENT: 'This looks like a duplicate of something you just posted.'
};

const SPAM_MESSAGE_BY_TEXT: Array<[RegExp, string]> = [
  [/posting too fast|too fast/i, SPAM_MESSAGE_BY_CODE.SPAM_POSTING_TOO_FAST],
  [/duplicate/i, SPAM_MESSAGE_BY_CODE.SPAM_DUPLICATE_CONTENT],
  [/too many links|mentions|hashtags/i, SPAM_MESSAGE_BY_CODE.SPAM_CONTENT_DENSE],
  [/repetitive/i, SPAM_MESSAGE_BY_CODE.SPAM_CONTENT_REPETITIVE],
  [/post limit|comment limit|rate limit|too many/i, 'You are doing that too often. Please try again in a moment.']
];

export const getPostErrorMessage = (error: any, fallback = 'Unable to send. Your draft is still saved.') => {
  const data = error?.response?.data;
  const code = data?.code || data?.error?.code;
  if (code && SPAM_MESSAGE_BY_CODE[code]) return SPAM_MESSAGE_BY_CODE[code];

  const rawMessage = data?.message || data?.error?.message || error?.message || '';
  const mapped = SPAM_MESSAGE_BY_TEXT.find(([pattern]) => pattern.test(rawMessage));
  if (mapped) return mapped[1];

  if (error?.response?.status === 429) return 'You are doing that too often. Please try again in a moment.';
  if (error?.response?.status === 409) return SPAM_MESSAGE_BY_CODE.SPAM_DUPLICATE_CONTENT;

  return rawMessage || fallback;
};
