import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'Developers';
const subtitle = 'Build with Arteo feed algorithms, ranking plugins, public social routes, and identity-aware product primitives.';

const Developers: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="Developer platform"
    keywords="Arteo developers, feed algorithms, social plugins, ranking plugins, creator tools"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: 'Arteo Developers',
      description: subtitle,
      url: 'https://arteosocial.com/developers',
      publisher: {
        '@type': 'Organization',
        name: 'Arteo Social'
      }
    }}
    sections={[
      {
        id: 'platform',
        title: 'Platform surfaces',
        content: 'Arteo exposes product surfaces for profiles, posts, media, feeds, plugins, algorithms, search, and topic discovery. Developer work should fit these existing social workflows.'
      },
      {
        id: 'feeds',
        title: 'Feed algorithms',
        content: 'Developers can create ranking logic that changes how Home and discovery feeds weigh freshness, topics, author diversity, media, safety, and user feedback.'
      },
      {
        id: 'plugins',
        title: 'Plugins',
        content: 'Plugin Studio and Feed Studio are the main tools for experimenting with reusable blocks. Keep plugins narrow, explainable, and easy to inspect.'
      },
      {
        id: 'routes',
        title: 'Public routes and SEO',
        content: 'Profiles and posts use public, readable routes so content can be shared cleanly. Developer features should preserve canonical URLs, metadata, and accessibility.'
      },
      {
        id: 'guidelines',
        title: 'Guidelines',
        content: 'Prefer transparent ranking, stable inputs, clear errors, and reversible user actions. Avoid hidden behavior that makes feeds or identity feel unpredictable.'
      }
    ]}
  />
);

export default Developers;
