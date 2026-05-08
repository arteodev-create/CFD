import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'Terms of Service';
const subtitle = 'These terms explain the basic rules for using Arteo Social, creating an account, posting content, and participating in feeds and communities.';

const Terms: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="Terms"
    updatedAt="Last updated May 2026"
    keywords="Arteo terms, Arteo Social terms of service, social network rules, user agreement"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description: subtitle,
      url: 'https://arteosocial.com/terms',
      about: 'Terms of Service for Arteo Social'
    }}
    sections={[
      {
        id: 'acceptance',
        title: 'Using Arteo',
        content: 'By creating an account or using Arteo, you agree to use the service responsibly and follow the product rules, safety expectations, and account requirements described here.'
      },
      {
        id: 'account',
        title: 'Accounts',
        content: 'You are responsible for the activity under your account. Use accurate registration information, keep your credentials secure, and review active sessions if account access looks unfamiliar.',
        items: [
          'Do not impersonate another person or organization',
          'Do not sell or transfer access in a way that harms the platform',
          'Keep recovery and verification information current'
        ]
      },
      {
        id: 'content',
        title: 'Content and conduct',
        content: 'You keep responsibility for what you post. Arteo may limit, remove, or reduce distribution of content that is illegal, abusive, spammy, deceptive, or harmful to platform integrity.'
      },
      {
        id: 'platform',
        title: 'Platform features',
        content: 'Feeds, plugins, media, search, topic detection, and realtime features may change as Arteo improves. Some surfaces may be experimental and can be updated, paused, or removed.'
      },
      {
        id: 'contact',
        title: 'Questions',
        content: 'For questions about these terms, contact Arteo through official support channels with your username and a clear description of the issue.'
      }
    ]}
  />
);

export default Terms;
