import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'Privacy Policy';
const subtitle = 'Learn what Arteo collects, how account and post data is used, and the controls available for privacy, security, and profile visibility.';

const Privacy: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="Privacy"
    updatedAt="Last updated May 2026"
    keywords="Arteo privacy policy, Arteo data, social privacy, account security, profile privacy"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description: subtitle,
      url: 'https://arteosocial.com/privacy',
      about: 'Privacy policy for Arteo Social'
    }}
    sections={[
      {
        id: 'overview',
        title: 'Overview',
        content: 'Arteo collects the information needed to run accounts, profiles, posts, media, feeds, safety controls, and authentication. We keep privacy information plain so users can understand what powers the product.'
      },
      {
        id: 'data',
        title: 'Information we process',
        content: 'Account and product data may include your username, email, profile details, uploaded media, posts, replies, interactions, saved items, device/session metadata, and basic service logs.',
        items: [
          'Profile information you choose to publish',
          'Posts, media, replies, quotes, polls, and interaction records',
          'Authentication, session, safety, and abuse-prevention signals'
        ]
      },
      {
        id: 'use',
        title: 'How data is used',
        content: 'Data is used to operate Arteo, personalize feeds, maintain account security, prevent spam, improve product reliability, and show public content through profile and post pages.'
      },
      {
        id: 'controls',
        title: 'Your controls',
        content: 'You can update profile details, manage sessions, change account privacy options, remove posts, and adjust how you participate in feeds and public discovery.'
      },
      {
        id: 'contact',
        title: 'Contact',
        content: 'For privacy questions, use official Arteo support channels. Include the account username and enough context for the team to review the request.'
      }
    ]}
  />
);

export default Privacy;
