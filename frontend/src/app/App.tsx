import React from 'react';
import { Toaster } from 'sonner';
import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './ErrorBoundary';
import { SocialToastViewport } from '@shared/ui';

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AppRoutes />
      <SocialToastViewport />
      <Toaster
        className="arteo-social-toaster"
        position="bottom-left"
        offset={24}
        visibleToasts={2}
        toastOptions={{
          classNames: {
            toast: 'min-h-[44px] w-fit min-w-0 rounded-[4px] border-0 bg-black px-4 py-3 text-white shadow-[0_10px_28px_rgba(0,0,0,0.28)]',
            title: 'text-[14px] font-black text-white',
            description: 'text-[13px] font-medium text-[#cfd9de]',
            actionButton: 'ml-auto bg-transparent px-1 py-0 text-[14px] font-black text-white hover:underline',
            cancelButton: 'bg-transparent px-1 py-0 text-[14px] font-black text-white hover:underline',
            icon: 'text-white',
          },
        }}
      />
    </ErrorBoundary>
  );
};

export default App;
