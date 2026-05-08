const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const ARTEO_USER_UUID = '00000000-0000-0000-0000-00000000a001';
const ARTEO_AUTH_UUID = '00000000-0000-0000-0000-00000000a002';
const ARTEO_ALGO_UUID = '74000000-0000-0000-0000-00000000a100';
const PASSWORD = 'Arteo1';

const whiteBoxWeights = {
  transparency: {
    summary: 'Arteo ranks Home with visible signals instead of a hidden black-box score.',
    publicSignals: [
      'Freshness: newer posts get a modest boost, but older high-quality posts can still appear.',
      'Conversation value: replies, quotes, reposts, and likes are counted with caps so popularity does not dominate.',
      'Exploration: a small random score is added so Home can surface new posts instead of becoming fixed.',
      'Topic match: posts matching the selected feed topic are lifted.',
      'Media depth: original images, video, and link previews can receive a small boost.',
      'Save value: bookmarked or repeatedly useful posts get a quality signal.',
      'Author diversity: one author should not take over the whole page.',
      'Topic diversity: the page avoids repeating the same topic too many times.',
      'Safety and duplicate control: spam, very low-effort posts, and duplicate waves are reduced.'
    ],
    trackedForRecommendations: [
      'Follows and unfollows',
      'Posts liked, reposted, replied to, quoted, bookmarked, opened, or hidden',
      'Topics and hashtags the user engages with',
      'Authors and communities the user returns to',
      'Freshness preference inferred from recency of engaged posts',
      'Negative feedback such as report, block, mute, hide, or fast skips'
    ],
    notUsed: [
      'Private messages',
      'Raw passwords or credentials',
      'Sensitive personal attributes unless explicitly provided for product features'
    ],
    userControls: [
      'Switch Home feed algorithms',
      'Pin up to three Home feeds',
      'Remove downloaded feeds',
      'Use reports, blocks, and future hide/mute controls to lower unwanted content'
    ]
  },
  feedControls: {
    randomWindowSeconds: 20,
    hideLiked: true,
    hideBookmarked: true,
    hideReposted: true,
    hideReacted: true,
    hideCommented: true,
    hideQuoted: true,
    hideOwnPosts: true,
    randomJitterWeight: 6,
    authorPenaltyStart: 16,
    authorPenaltyStep: 10,
    topicPenaltyStart: 14,
    topicPenaltyStep: 8,
    authorLimit: 3,
    topicLimit: 4
  },
  pluginDependencies: [],
  limit_per_author: 1
};

const whiteBoxPipeline = [
  { id: 'builtin_filter_user_interactions', config: { hideLiked: true, hideBookmarked: true, hideReposted: true, hideReacted: true, hideCommented: true, hideQuoted: true, hideOwnPosts: true } },
  { id: 'builtin_freshness', config: { weight: 18 } },
  { id: 'builtin_interactions', config: { weight: 1.2 } },
  { command: 'boost', config: { target: 'media', weight: 10 } },
  { id: 'builtin_random_jitter', config: { weight: 6 } },
  { id: 'builtin_diversify', config: { limit_per_author: 1 } },
  { id: 'builtin_sort' }
];

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  const user = await prisma.user.upsert({
    where: { email: 'arteo@arteosocial.com' },
    update: {
      username: 'Arteo',
      identityDomain: 'arteosocial.com',
      actorUri: 'https://arteosocial.com/users/Arteo',
      inboxUrl: 'https://arteosocial.com/users/Arteo/inbox',
      outboxUrl: 'https://arteosocial.com/users/Arteo/outbox',
      password: passwordHash,
      supabaseAuthId: ARTEO_AUTH_UUID,
      fullName: 'Arteo',
      bio: 'Official Arteo account for platform updates, transparent ranking notes, and product guidance.',
      headline: 'Official Arteo account',
      professionalCategory: 'Platform',
      website: 'https://arteosocial.com',
      emailVerified: true,
      status: 'ACTIVE',
      role: 'system',
      isAdmin: true,
      isVerified: true,
      language: 'vi'
    },
    create: {
      uuid: ARTEO_USER_UUID,
      username: 'Arteo',
      identityDomain: 'arteosocial.com',
      actorUri: 'https://arteosocial.com/users/Arteo',
      inboxUrl: 'https://arteosocial.com/users/Arteo/inbox',
      outboxUrl: 'https://arteosocial.com/users/Arteo/outbox',
      email: 'arteo@arteosocial.com',
      password: passwordHash,
      supabaseAuthId: ARTEO_AUTH_UUID,
      fullName: 'Arteo',
      bio: 'Official Arteo account for platform updates, transparent ranking notes, and product guidance.',
      headline: 'Official Arteo account',
      professionalCategory: 'Platform',
      website: 'https://arteosocial.com',
      emailVerified: true,
      status: 'ACTIVE',
      role: 'system',
      isAdmin: true,
      isVerified: true,
      language: 'vi'
    },
    select: {
      uuid: true,
      username: true,
      email: true,
      fullName: true,
      role: true,
      isAdmin: true,
      isVerified: true,
      emailVerified: true
    }
  });

  await prisma.userAlgorithm.upsert({
    where: { uuid: ARTEO_ALGO_UUID },
    update: {
      userId: user.uuid,
      name: 'Arteo White Box',
      shortDescription: 'Transparent Home ranking inspired by major social platforms.',
      description: [
        'A white-box Home algorithm that publishes what it watches and how it recommends.',
        'It balances freshness, conversation quality, topic match, media depth, save value, author diversity, topic diversity, safety, and duplicate reduction.'
      ].join(' '),
      weights: whiteBoxWeights,
      pipeline: whiteBoxPipeline,
      isPublic: true,
      isActive: false,
      isPinned: false,
      pinOrder: 0,
      version: '1.0.0',
      tags: ['official', 'white-box', 'transparent-ranking', 'home']
    },
    create: {
      uuid: ARTEO_ALGO_UUID,
      userId: user.uuid,
      name: 'Arteo White Box',
      shortDescription: 'Transparent Home ranking inspired by major social platforms.',
      description: [
        'A white-box Home algorithm that publishes what it watches and how it recommends.',
        'It balances freshness, conversation quality, topic match, media depth, save value, author diversity, topic diversity, safety, and duplicate reduction.'
      ].join(' '),
      weights: whiteBoxWeights,
      pipeline: whiteBoxPipeline,
      isPublic: true,
      isActive: false,
      isPinned: false,
      pinOrder: 0,
      version: '1.0.0',
      tags: ['official', 'white-box', 'transparent-ranking', 'home']
    }
  });

  console.log('Seeded Arteo account and white-box algorithm:');
  console.log({
    login: {
      username: 'Arteo',
      email: 'arteo@arteosocial.com',
      password: PASSWORD
    },
    user,
    algorithm: {
      uuid: ARTEO_ALGO_UUID,
      name: 'Arteo White Box',
      isPublic: true
    }
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
