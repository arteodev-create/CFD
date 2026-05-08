import React, { useMemo } from 'react';
import { X } from '@phosphor-icons/react';
import { Grid } from '@giphy/react-components';
import { GiphyFetch } from '@giphy/js-fetch-api';

interface GifPickerPanelProps {
  onClose: () => void;
  onGifClick: (gif: any, event: any) => void;
}

const GifPickerPanel: React.FC<GifPickerPanelProps> = ({ onClose, onGifClick }) => {
  const giphyFetch = useMemo(() => new GiphyFetch('5fDQ4V4Gi641aB9uJJneSHYrpv0TKszp'), []);

  return (
    <div className="relative flex h-[420px] w-full max-w-[340px] flex-col overflow-hidden rounded-[16px] border border-[#eff3f4] bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-[#eff3f4] bg-white p-5">
        <span className="font-black text-[#0f1419]">Choose GIF</span>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#0f1419] hover:bg-[#eff3f4]"
        >
          <X size={20} weight="bold" />
        </button>
      </div>
      <div
        className="giphy-no-link flex-1 overflow-y-auto p-3"
        onClickCapture={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest('a')) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <Grid
          width={310}
          columns={2}
          fetchGifs={(offset) => giphyFetch.trending({ offset, limit: 10 })}
          onGifClick={onGifClick}
          noLink
        />
      </div>
    </div>
  );
};

export default GifPickerPanel;
