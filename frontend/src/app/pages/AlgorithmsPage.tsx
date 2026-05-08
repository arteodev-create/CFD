import React from 'react';
import { AlgorithmsList } from '@features/algorithm';
import PageHeader from '@widgets/layout/PageHeader';
import { SEO } from '@shared/ui';

const AlgorithmsPage: React.FC = () => (
  <>
    <SEO
      title="Feeds"
      description="Browse Arteo feeds for discovery, freshness, creator mix, market watch, learning, and focused social timelines."
      keywords="Arteo feeds, feed ranking, social discovery, creator mix, AI feed"
      noIndex
    />
    <AlgorithmsList
      renderHeader={({ title, showBackButton }) => (
        <PageHeader title={title} showBackButton={showBackButton} />
      )}
    />
  </>
);

export default AlgorithmsPage;
