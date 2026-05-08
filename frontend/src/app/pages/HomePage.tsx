import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import HomeFeed from '@features/feed/pages/Home';
import { useAuthStore } from '@entities/session/model';
import { MODAL_IDS } from '@constants/modalIds';
import { useModal } from '../../contexts/ModalContext';
import FeedHeader from '@widgets/layout/FeedHeader';
import WhoToFollow from '@widgets/layout/WhoToFollow';
import { SEO } from '@shared/ui';

const HomePage: React.FC = () => {
  const { t } = useTranslation();
  const { showRenewalNotice, setShowRenewalNotice } = useAuthStore();
  const { openModal } = useModal();

  useEffect(() => {
    if (showRenewalNotice) {
      openModal(MODAL_IDS.RENEWAL_NOTICE, {
        onClose: () => setShowRenewalNotice(false)
      });
      setShowRenewalNotice(false);
    }
  }, [showRenewalNotice, openModal, setShowRenewalNotice]);

  return (
    <>
      <SEO
        title={t('titles.home') || 'Home'}
        description="Arteo is a fast social feed for creators, communities, and algorithmic discovery."
        keywords="Arteo, social feed, creator network, algorithmic feed, social platform"
      />

      <FeedHeader />

      <HomeFeed inlineSuggestion={<WhoToFollow inFeed />} />
    </>
  );
};

export default HomePage;
