import React from 'react';
import SimpleInfoPage from './SimpleInfoPage';

const title = 'System Status';
const subtitle = 'Current availability notes for Arteo posting, profiles, feeds, media, authentication, plugins, and realtime services.';

const Status: React.FC = () => (
  <SimpleInfoPage
    title={title}
    subtitle={subtitle}
    eyebrow="Status"
    updatedAt="Live service notes"
    keywords="Arteo status, Arteo uptime, social platform status, posting status, feed status"
    jsonLd={{
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description: subtitle,
      url: 'https://arteosocial.com/status',
      about: 'Operational status for Arteo Social'
    }}
    sections={[
      {
        id: 'current',
        title: 'Current status',
        content: 'Core Arteo services are expected to be operational: authentication, profile loading, posting, media display, Home feed, search, plugins, and public routes.',
        items: [
          'Authentication: operational',
          'Posting and media: operational',
          'Feeds and discovery: operational',
          'Profiles and public post pages: operational'
        ]
      },
      {
        id: 'incidents',
        title: 'Incidents',
        content: 'If a request fails, retry after a short delay and check whether the action depends on media upload, realtime connection, or an active session.'
      },
      {
        id: 'maintenance',
        title: 'Maintenance',
        content: 'Maintenance may temporarily affect feed refresh, uploads, verification email delivery, or realtime notifications. Arteo will publish important notices through official channels.'
      }
    ]}
  />
);

export default Status;
