import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'About Arteo Social';
const subtitle = 'Arteo Social is an identity-first social platform for posting, profile ownership, modular feeds, and creator-led community discovery.';

const About: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="About"
    updatedAt="Updated May 2026"
    keywords="Arteo Social, Arteo, social network, creator platform, digital identity, modular feeds"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: title,
      description: subtitle,
      url: 'https://arteosocial.com/about',
      isPartOf: {
        '@type': 'WebSite',
        name: 'Arteo Social',
        url: 'https://arteosocial.com'
      },
      publisher: {
        '@type': 'Organization',
        name: 'Arteo Social',
        url: 'https://arteosocial.com'
      }
    }}
    sections={[
      {
        id: 'mission',
        title: 'Mission',
        content: 'Arteo is built for people who want a social space that feels direct, readable, and personally owned. The platform combines public conversation with profiles, media, topic discovery, and transparent feed controls.'
      },
      {
        id: 'identity',
        title: 'Identity-first accounts',
        content: 'Every Arteo account has a clear username, profile, avatar, handle, and public route. Arteo uses one primary identity domain, arteosocial.com, so user profiles and posts stay consistent across the product.',
        items: [
          'Readable handles for profiles and public posts',
          'Profile pages with bio, location, website, avatar, and cover media',
          'Account flows for registration, verification, recovery, and sessions'
        ]
      },
      {
        id: 'feeds',
        title: 'Feeds and discovery',
        content: 'Arteo supports standard feeds and modular feed algorithms. Creators and developers can experiment with ranking blocks for freshness, topic relevance, media, diversity, and safety.'
      },
      {
        id: 'principles',
        title: 'Product principles',
        content: [
          'Arteo prioritizes fast posting, readable profiles, useful discovery, and controls that stay close to the workflow.',
          'The interface is designed to feel quiet and operational, with content and identity as the first layer instead of decorative marketing surfaces.'
        ]
      }
    ]}
  />
);

export default About;
