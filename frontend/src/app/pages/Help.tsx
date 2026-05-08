import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'Help Center';
const subtitle = 'Find practical support for Arteo accounts, posting, profiles, feeds, plugins, media uploads, and safety controls.';

const Help: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="Support"
    keywords="Arteo help, Arteo support, account recovery, posting help, feed help, plugin help"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: 'How do I recover my Arteo account?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Use the recovery flow from the login screen and follow the verification instructions sent to your email.'
          }
        },
        {
          '@type': 'Question',
          name: 'Why does my feed look different?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Arteo feeds can use different algorithms, topic signals, freshness windows, and diversity controls.'
          }
        }
      ]
    }}
    sections={[
      {
        id: 'account',
        title: 'Account access',
        content: 'Use login, verification, and recovery flows to restore access. If a session looks unfamiliar, review account settings and sign out of devices you do not recognize.'
      },
      {
        id: 'posting',
        title: 'Posting',
        content: 'Arteo supports posts, replies, quotes, media, GIFs, polls, location context, and thread-style posting. If a post fails, check file size, network status, and spam limits before retrying.'
      },
      {
        id: 'feeds',
        title: 'Feeds',
        content: 'Home and discovery feeds use ranking signals such as freshness, topic, media, diversity, and interaction history. You can switch feeds or refresh when results feel stale.'
      },
      {
        id: 'safety',
        title: 'Safety',
        content: 'Use report, block, mute, privacy, and session controls to manage your experience. Arteo may restrict automated or abusive behavior to keep the network usable.'
      },
      {
        id: 'contact',
        title: 'Contact support',
        content: 'When contacting support, include your username, the route or post involved, and a short description of what happened.'
      }
    ]}
  />
);

export default Help;
