const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DEFAULT_COUNT = 1000;
const MAX_COUNT = 1000;
const DOMAIN = 'arteosocial.com';
const PASSWORD = 'Arteo@2026';

const uuid = (group, index) => `${group}-0000-0000-0000-${String(index).padStart(12, '0')}`;
const slugify = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

const AUTHORS = [
  ['arteolab', 'Arteo Lab', 'Product'],
  ['linhmelody', 'Linh Melody', 'Music'],
  ['minhvox', 'Minh Vox', 'Music'],
  ['hatranglive', 'Ha Trang Live', 'Music'],
  ['quangstriker', 'Quang Striker', 'Football'],
  ['anhtactics', 'Anh Tactics', 'Football'],
  ['duykeeper', 'Duy Keeper', 'Training'],
  ['maicafe', 'Mai Cafe', 'Daily Life'],
  ['namdaily', 'Nam Daily', 'Work'],
  ['hoabooks', 'Hoa Books', 'Books'],
  ['khanhphoto', 'Khanh Photo', 'Photography'],
  ['nhiux', 'Nhi UX', 'Design'],
  ['tuanfounder', 'Tuan Founder', 'Startups'],
  ['irisaidev', 'Iris AI Dev', 'AI'],
  ['lamchef', 'Lam Chef', 'Food'],
  ['thaoaway', 'Thao Away', 'Travel'],
  ['binhlocal', 'Binh Local', 'Local'],
  ['sonlearning', 'Son Learning', 'Learning'],
  ['vyculture', 'Vy Culture', 'Culture'],
  ['kaigames', 'Kai Games', 'Gaming'],
  ['haifinance', 'Hai Finance', 'Finance'],
  ['ngocmaker', 'Ngoc Maker', 'Photography'],
  ['phuongnews', 'Phuong News', 'Culture'],
  ['longrunner', 'Long Runner', 'Training']
];

const TOPICS = [
  {
    name: 'Music',
    tags: ['music', 'songwriting', 'live'],
    image: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a late-night chorus', 'a small venue setlist', 'a rough vocal demo', 'a band practice note'],
    lessons: ['keep the emotional hook simple', 'leave room for silence', 'test the song with real listeners', 'protect the first good idea']
  },
  {
    name: 'Football',
    tags: ['football', 'training', 'tactics',
    ],
    image: 'https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a pressing pattern', 'a striker run', 'a training drill', 'a midfield overload'],
    lessons: ['scan before receiving', 'make the simple pass early', 'coach the trigger clearly', 'measure recovery runs too']
  },
  {
    name: 'Daily Life',
    tags: ['daily', 'routine', 'home'],
    image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a quiet morning routine', 'a walk after work', 'a small cafe table', 'a note from the commute'],
    lessons: ['make space before reacting', 'notice the boring signal', 'keep the day readable', 'write one useful line']
  },
  {
    name: 'Books',
    tags: ['books', 'reading', 'notes'],
    image: 'https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a chapter margin note', 'a reading list', 'a question from a book', 'a paragraph worth saving'],
    lessons: ['summarize before judging', 'quote less and explain more', 'connect the idea to work', 'reread the confusing page']
  },
  {
    name: 'Photography',
    tags: ['photo', 'street', 'media'],
    image: 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80',
    subjects: ['street light at sunset', 'a portrait test', 'a rainy window frame', 'a gallery crop decision'],
    lessons: ['protect the subject', 'avoid over-cropping the story', 'let shadows keep detail', 'choose one strong frame']
  },
  {
    name: 'Startups',
    tags: ['startup', 'product', 'launch'],
    image: 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a launch checklist', 'a retention review', 'a founder update', 'a support inbox pattern'],
    lessons: ['ship the smallest complete loop', 'listen to repeated complaints', 'measure the boring path', 'remove a confusing button']
  },
  {
    name: 'Design',
    tags: ['design', 'ux', 'interface'],
    image: 'https://images.unsplash.com/photo-1586717791821-3f44a563fa4c?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a profile header', 'a modal confirmation', 'a feed dropdown', 'a loading state'],
    lessons: ['make the default obvious', 'use space to reduce doubt', 'keep actions close to context', 'show state without drama']
  },
  {
    name: 'AI',
    tags: ['ai', 'ranking', 'systems'],
    image: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a feed ranking rule', 'a white-box recommendation', 'a model evaluation', 'a safety guardrail'],
    lessons: ['publish the signal being used', 'cap popularity so it does not dominate', 'add exploration deliberately', 'explain why a post appeared']
  },
  {
    name: 'Food',
    tags: ['food', 'kitchen', 'recipe'],
    image: 'https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a weeknight recipe', 'a market ingredient', 'a service prep note', 'a kitchen timing mistake'],
    lessons: ['season in layers', 'write the timing down', 'taste before adding more', 'keep the plate honest']
  },
  {
    name: 'Travel',
    tags: ['travel', 'city', 'places'],
    image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a small street in a new city', 'a train station delay', 'a local breakfast spot', 'a map saved for later'],
    lessons: ['leave one unscheduled hour', 'ask people who live there', 'save practical details', 'notice the second street']
  },
  {
    name: 'Local',
    tags: ['local', 'community', 'city'],
    image: 'https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a neighborhood event', 'a local repair shop', 'a street notice', 'a community group update'],
    lessons: ['name the place clearly', 'add the time and cost', 'credit the people doing work', 'keep local context discoverable']
  },
  {
    name: 'Learning',
    tags: ['learning', 'study', 'notes'],
    image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a study plan', 'a failed practice test', 'a small concept map', 'a skill review'],
    lessons: ['practice retrieval early', 'track what still feels slow', 'explain the idea out loud', 'turn notes into questions']
  },
  {
    name: 'Work',
    tags: ['work', 'team', 'focus'],
    image: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a meeting note', 'a handoff checklist', 'a focus block', 'a team decision log'],
    lessons: ['write decisions where people can find them', 'make ownership explicit', 'reduce status theater', 'protect deep work']
  },
  {
    name: 'Culture',
    tags: ['culture', 'film', 'community'],
    image: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a weekend film', 'a small exhibition', 'a playlist memory', 'a local story'],
    lessons: ['do not force everything into a trend', 'describe the human detail', 'make room for slower taste', 'save what deserves a second look']
  },
  {
    name: 'Gaming',
    tags: ['gaming', 'patchnotes', 'community'],
    image: 'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a patch note', 'a ranked match review', 'a build guide', 'a community tournament'],
    lessons: ['separate balance from frustration', 'show the clip and the reasoning', 'write reproducible bug reports', 'reward useful guides']
  },
  {
    name: 'Finance',
    tags: ['finance', 'markets', 'money'],
    image: 'https://images.unsplash.com/photo-1520607162513-77705c0f0d4a?auto=format&fit=crop&w=1200&q=80',
    subjects: ['a monthly budget review', 'a market note', 'a risk checklist', 'a long-term savings plan'],
    lessons: ['state the time horizon', 'separate facts from guesses', 'include the downside case', 'avoid heat without context']
  }
];

const OPENERS = [
  'Quick field note:',
  'This is worth writing down:',
  'Small observation from today:',
  'A useful rule I keep coming back to:',
  'I changed my mind on this:',
  'A calmer version of the idea:',
  'One detail people skip:',
  'What made this better:'
];

const EVIDENCE = [
  'The useful signal was not the loudest metric; it was the repeated pattern across several small moments.',
  'When I tested it with real people, the gap showed up in the first minute, not after a long explanation.',
  'The best version removed one confusing step and made the next action obvious.',
  'I wrote the assumption down first, then checked whether the result actually matched it.',
  'The mistake was treating speed as the only goal instead of asking whether the outcome was understandable.',
  'The strongest replies came from people who had context, not from people reacting to the headline.'
];

const CLOSERS = [
  'That is the kind of post I want to see more often here.',
  'Fast is good, but clear and accountable is better.',
  'Saving this because it will matter again next week.',
  'The next test is whether this still works when the feed gets busy.',
  'Not everything needs to go viral to be useful.',
  'Good recommendations should make the timeline feel less random, not more noisy.'
];

function pick(list, index, salt = 0) {
  return list[(index * 7 + salt * 13) % list.length];
}

function buildContent(topic, index) {
  const subject = pick(topic.subjects, index, 1);
  const lesson = pick(topic.lessons, index, 2);
  const secondLesson = pick(topic.lessons, index, 5);
  const opener = pick(OPENERS, index, 3);
  const evidence = pick(EVIDENCE, index, 4);
  const closer = pick(CLOSERS, index, 6);
  const variant = index % 5;

  if (variant === 0) {
    return [
      `${opener} ${subject} only became useful after I wrote the constraint down.`,
      '',
      `The practical rule: ${lesson}. Then check it against the real behavior, not the version we hoped for.`,
      '',
      `${evidence} ${closer}`,
      '',
      topic.tags.map(tag => `#${tag}`).join(' ')
    ].join('\n');
  }

  if (variant === 1) {
    return [
      `${subject} reminded me that quality is usually a sequence, not a single trick.`,
      '',
      `1. Start with the real problem.`,
      `2. Keep one measurable signal.`,
      `3. Use ${lesson} as the operating rule.`,
      `4. Revisit the result when new context arrives.`,
      '',
      `${closer} ${topic.tags.map(tag => `#${tag}`).join(' ')}`
    ].join('\n');
  }

  if (variant === 2) {
    return `${opener} ${subject}. The first draft looked fine, but it became stronger after one edit: ${lesson}. ${evidence} ${topic.tags.map(tag => `#${tag}`).join(' ')}`;
  }

  if (variant === 3) {
    return [
      `The underrated part of ${subject}: ${secondLesson}.`,
      '',
      `People often optimize the visible part first. I would rather make the hidden rule clear, then let the surface get simpler.`,
      '',
      `${closer} ${topic.tags.map(tag => `#${tag}`).join(' ')}`
    ].join('\n');
  }

  return [
    `${opener} ${subject} should answer three questions: what changed, why it matters, and what could be wrong.`,
    '',
    `For this one, the answer was: ${lesson}.`,
    '',
    `${evidence}`,
    '',
    `${closer} ${topic.tags.map(tag => `#${tag}`).join(' ')}`
  ].join('\n');
}

function buildPost(index, topics, topicByName, authors) {
  const topic = topics[index % topics.length];
  const author = authors[(index * 5 + Math.floor(index / topics.length)) % authors.length];
  const createdAt = minutesAgo(6 + index * 11);
  const likeCount = 8 + ((index * 17) % 160);
  const repostCount = 1 + ((index * 11) % 46);
  const replyCount = 2 + ((index * 7) % 58);
  const bookmarkCount = 3 + ((index * 13) % 90);
  const quoteCount = (index * 3) % 12;
  const viewCount = 300 + likeCount * 28 + repostCount * 51 + replyCount * 19 + bookmarkCount * 33;
  const hasMedia = index % 3 === 0 || index % 11 === 0;
  const mediaShapes = [
    { width: 1200, height: 800 },
    { width: 900, height: 1200 },
    { width: 1600, height: 900 }
  ];
  const mediaShape = mediaShapes[index % mediaShapes.length];

  return {
    uuid: uuid('43000000', index + 1),
    userId: author.uuid,
    type: 'POST',
    content: buildContent(topic, index),
    topic: topic.name,
    topicId: topicByName.get(topic.name)?.uuid,
    location: author.location || 'Ho Chi Minh City',
    status: 'PUBLISHED',
    visibility: 'PUBLIC',
    trendingScore: likeCount * 1.2 + repostCount * 2.4 + replyCount * 1.5 + bookmarkCount * 2 + Math.max(0, 240 - index * 0.2),
    createdAt,
    updatedAt: createdAt,
    stats: {
      postId: uuid('43000000', index + 1),
      likeCount,
      repostCount,
      quoteCount,
      replyCount,
      bookmarkCount,
      viewCount
    },
    media: hasMedia ? [{
      uuid: uuid('43100000', index + 1),
      postId: uuid('43000000', index + 1),
      type: 'IMAGE',
      url: topic.image,
      thumbnailUrl: topic.image,
      mimeType: 'image/jpeg',
      width: mediaShape.width,
      height: mediaShape.height,
      displayOrder: 0
    }] : [],
    hashtags: topic.tags
  };
}

async function ensureTopics() {
  for (const topic of TOPICS) {
    await prisma.topic.upsert({
      where: { name: topic.name },
      update: { slug: slugify(topic.name) },
      create: { name: topic.name, slug: slugify(topic.name) }
    });
  }

  return prisma.topic.findMany();
}

async function ensureAuthors() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  for (let index = 0; index < AUTHORS.length; index += 1) {
    const [username, fullName, category] = AUTHORS[index];
    await prisma.user.upsert({
      where: { username_identityDomain: { username, identityDomain: DOMAIN } },
      update: {
        fullName,
        professionalCategory: category,
        status: 'ACTIVE',
        deletedAt: null
      },
      create: {
        uuid: uuid('73000000', index + 1),
        username,
        identityDomain: DOMAIN,
        email: `${username}@arteo.seed`,
        password: passwordHash,
        fullName,
        bio: `Seed author for ${category} posts on Arteo.`,
        professionalCategory: category,
        headline: `${category} notes`,
        location: index % 3 === 0 ? 'Ho Chi Minh City' : index % 3 === 1 ? 'Da Nang' : 'Ha Noi',
        isVerified: index < 8,
        emailVerified: true,
        status: 'ACTIVE'
      }
    });
  }

  return prisma.user.findMany({
    where: {
      OR: AUTHORS.map(([username]) => ({ username, identityDomain: DOMAIN }))
    }
  });
}

async function deletePreviousQualityPosts() {
  const postIds = Array.from({ length: MAX_COUNT }, (_, index) => uuid('43000000', index + 1));
  const { count } = await prisma.post.deleteMany({
    where: { uuid: { in: postIds } }
  });
  return count;
}

async function upsertHashtags(posts) {
  const tagNames = [...new Set(posts.flatMap(post => post.hashtags))];

  for (const name of tagNames) {
    await prisma.hashtag.upsert({
      where: { name },
      update: { lastUsed: new Date() },
      create: { name, useCount: 0 }
    });
  }

  return prisma.hashtag.findMany({ where: { name: { in: tagNames } } });
}

async function createQualityPosts(count) {
  const topicRows = await ensureTopics();
  const topicByName = new Map(topicRows.map(topic => [topic.name, topic]));
  const authorRows = await ensureAuthors();
  const authorByUsername = new Map(authorRows.map(author => [author.username, author]));
  const authors = AUTHORS.map(([username]) => authorByUsername.get(username)).filter(Boolean);
  const posts = Array.from({ length: count }, (_, index) => buildPost(index, TOPICS, topicByName, authors));
  const hashtags = await upsertHashtags(posts);
  const hashtagByName = new Map(hashtags.map(hashtag => [hashtag.name, hashtag]));

  await prisma.post.createMany({
    data: posts.map(({ stats, media, hashtags: _hashtags, ...post }) => post),
    skipDuplicates: true
  });

  await prisma.postStat.createMany({
    data: posts.map(post => post.stats),
    skipDuplicates: true
  });

  const mediaRows = posts.flatMap(post => post.media);
  if (mediaRows.length) {
    await prisma.postMedia.createMany({ data: mediaRows, skipDuplicates: true });
  }

  const postHashtags = posts.flatMap(post =>
    post.hashtags
      .map(name => hashtagByName.get(name))
      .filter(Boolean)
      .map(hashtag => ({ postId: post.uuid, hashtagId: hashtag.uuid }))
  );
  await prisma.postHashtag.createMany({ data: postHashtags, skipDuplicates: true });

  await Promise.all(TOPICS.map(topic => prisma.topic.update({
    where: { name: topic.name },
    data: {
      postCount: posts.filter(post => post.topic === topic.name).length
    }
  })));

  await Promise.all(hashtags.map(hashtag => prisma.hashtag.update({
    where: { uuid: hashtag.uuid },
    data: {
      useCount: postHashtags.filter(row => row.hashtagId === hashtag.uuid).length,
      lastUsed: new Date()
    }
  })));

  return posts;
}

async function main() {
  const countArg = process.argv.find(arg => arg.startsWith('--count='));
  const count = Math.min(Math.max(Number(countArg?.split('=')[1] || DEFAULT_COUNT), 1), MAX_COUNT);
  const deletedSeedPosts = await deletePreviousQualityPosts();
  const posts = await createQualityPosts(count);
  const mediaCount = posts.reduce((total, post) => total + post.media.length, 0);
  const countBy = (items, getKey) => items.reduce((acc, item) => {
    const key = getKey(item) || 'unknown';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
  const topicDistribution = countBy(posts, post => post.topic);
  const authorDistribution = countBy(posts, post => post.userId);
  const distributionRange = (distribution) => {
    const values = Object.values(distribution);
    return { min: Math.min(...values), max: Math.max(...values) };
  };

  console.log(JSON.stringify({
    deletedSeedPosts,
    createdQualityPosts: posts.length,
    mediaPosts: mediaCount,
    mediaRatio: Number((mediaCount / Math.max(posts.length, 1)).toFixed(3)),
    topics: TOPICS.length,
    authors: AUTHORS.length,
    topicDistributionRange: distributionRange(topicDistribution),
    authorDistributionRange: distributionRange(authorDistribution),
    firstPost: {
      uuid: posts[0].uuid,
      topic: posts[0].topic,
      preview: posts[0].content.slice(0, 180)
    }
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
