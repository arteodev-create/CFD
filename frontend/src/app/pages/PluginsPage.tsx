import React from 'react';
import { PluginsList } from '@features/plugin';
import PageHeader from '@widgets/layout/PageHeader';
import { SEO } from '@shared/ui';

const PluginsPage: React.FC = () => (
  <>
    <SEO
      title="Plugin Library"
      description="Browse Arteo plugins for feed ranking blocks, discovery signals, moderation helpers, and creator workflow extensions."
      keywords="Arteo plugins, plugin library, feed ranking blocks, social platform plugins, creator tools"
      noIndex
    />
    <PluginsList
      renderHeader={({ title, showBackButton }) => (
        <PageHeader title={title} showBackButton={showBackButton} />
      )}
    />
  </>
);

export default PluginsPage;
