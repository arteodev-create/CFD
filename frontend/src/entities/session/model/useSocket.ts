import { useState, useEffect } from 'react';
import { getSocket } from '@services/socket';

/**
 * useSocket Hook
 * A reactive bridge to the Arteo Global Socket Singleton.
 * Ensures components re-render when the socket is initialized or updated.
 */
export const useSocket = () => {
    const [socket, setSocket] = useState(getSocket());

    useEffect(() => {
        const syncSocket = () => {
            const currentSocket = getSocket();
            setSocket((previousSocket) => previousSocket === currentSocket ? previousSocket : currentSocket);
        };

        syncSocket();

        window.addEventListener('arteo-socket-ready', syncSocket);

        return () => {
            window.removeEventListener('arteo-socket-ready', syncSocket);
        };
    }, []);

    return socket;
};
