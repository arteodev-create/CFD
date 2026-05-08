import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MODAL_IDS } from '@constants/modalIds';
import { useModal } from '../../../contexts/ModalContext';

export const useAuthRequiredModal = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { openModal } = useModal();

  return useCallback(() => {
    openModal(MODAL_IDS.CONFIRM, {
      title: t('auth.required.title'),
      description: t('auth.required.description'),
      cancelText: t('common.cancel'),
      actions: [
        {
          label: t('auth.login'),
          variant: 'primary',
          onClick: () => navigate('/flow/login')
        },
        {
          label: t('auth.register'),
          variant: 'primary',
          onClick: () => navigate('/flow/register')
        }
      ]
    });
  }, [navigate, openModal, t]);
};
