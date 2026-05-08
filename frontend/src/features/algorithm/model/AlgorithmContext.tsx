import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { algorithmApi } from '@features/algorithm/api';
import { useAuth } from '@entities/session/model';
import { useSocket } from '@entities/session/model';

interface Algorithm {
    uuid: string;
    slug?: string;
    name: string;
    description?: string;
    isActive: boolean;
    isPublic?: boolean;
    isPinned?: boolean;
    pinOrder?: number;
}

interface AlgorithmContextType {
    algorithms: Algorithm[];
    activeAlgoUuid: string | null;
    isLoading: boolean;
    refreshAlgorithms: () => Promise<void>;
    setActiveAlgoUuid: (uuid: string | null) => void;
}

const AlgorithmContext = createContext<AlgorithmContextType | undefined>(undefined);

export const AlgorithmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { token } = useAuth();
    const hasAccessToken = Boolean(token);
    const socket = useSocket();
    const [algorithms, setAlgorithms] = useState<Algorithm[]>([]);
    const [activeAlgoUuid, setActiveAlgoUuidState] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const refreshTimerRef = useRef<number | null>(null);
    const refreshSeqRef = useRef(0);
    const pendingActiveUuidRef = useRef<string | null>(null);

    const refreshAlgorithms = useCallback(async () => {
        const requestId = refreshSeqRef.current + 1;
        refreshSeqRef.current = requestId;
        setIsLoading(true);
        if (!hasAccessToken) {
            try {
                const publicRes = await algorithmApi.getPublicAlgorithms();
                if (requestId !== refreshSeqRef.current) return;
                const publicAlgos = publicRes.success && Array.isArray(publicRes.data) ? publicRes.data : [];
                const pendingUuid = pendingActiveUuidRef.current;
                setAlgorithms(publicAlgos.map((algo: any) => ({
                    ...algo,
                    isActive: pendingUuid ? algo.uuid === pendingUuid : algo.isActive
                })));
                if (!pendingUuid) setActiveAlgoUuidState(publicAlgos[0]?.uuid || "-1");
            } catch {
                if (requestId !== refreshSeqRef.current) return;
                setAlgorithms([]);
                setActiveAlgoUuidState("-1");
            }
            if (requestId === refreshSeqRef.current) setIsLoading(false);
            return;
        }

        try {
            const publicPromise = algorithmApi.getPublicAlgorithms();
            const personalPromise = hasAccessToken
                ? algorithmApi.getAllAlgorithms().catch(() => ({ success: true, data: [] }))
                : Promise.resolve({ success: true, data: [] });
            const [personalRes, publicRes] = await Promise.all([personalPromise, publicPromise]);

            const personalAlgos = personalRes.success && Array.isArray(personalRes.data) ? personalRes.data : [];
            const publicAlgos = publicRes.success && Array.isArray(publicRes.data) ? publicRes.data : [];
            const rawAlgos = [...personalAlgos, ...publicAlgos].filter((algo, index, list) =>
                algo?.uuid && list.findIndex((item) => item?.uuid === algo.uuid) === index
            );
            if (requestId !== refreshSeqRef.current) return;

            if (rawAlgos.length > 0) {
                
                const pendingUuid = pendingActiveUuidRef.current;
                const nextAlgos = pendingUuid
                    ? rawAlgos.map((algo: any) => ({ ...algo, isActive: algo.uuid === pendingUuid }))
                    : rawAlgos;

                setAlgorithms(nextAlgos);
                const active = nextAlgos.find((a: any) => Boolean(a.isActive));
                if (active) {
                    setActiveAlgoUuidState(active.uuid);
                } else {
                    const firstAlgoUuid = rawAlgos[0].uuid;
                    setActiveAlgoUuidState(firstAlgoUuid);
                    if (hasAccessToken) {
                        algorithmApi.setActiveAlgorithm(firstAlgoUuid).catch((err: any) => {
                            console.error('[AlgorithmContext] Failed to auto-activate first algorithm:', err);
                        });
                    }
                }
            } else {
                setAlgorithms([]);
                setActiveAlgoUuidState("-1");
            }
        } catch (err: any) {
            if (requestId !== refreshSeqRef.current) return;
            console.error('[AlgorithmContext] Failed to fetch algorithms:', err);
            setActiveAlgoUuidState("-1");
        } finally {
            if (requestId === refreshSeqRef.current) setIsLoading(false);
        }
    }, [hasAccessToken]);
    useEffect(() => {
        if (!socket) return;

        const handleAlgoUpdated = () => {
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
            }

            refreshTimerRef.current = window.setTimeout(() => {
                refreshAlgorithms();
                refreshTimerRef.current = null;
            }, 250);
        };

        socket.on('ALGORITHM_UPDATED', handleAlgoUpdated);
        socket.on('ALGO_ACTIVATED', handleAlgoUpdated);
        socket.on('FEED_UPDATED', handleAlgoUpdated);

        return () => {
            socket.off('ALGORITHM_UPDATED', handleAlgoUpdated);
            socket.off('ALGO_ACTIVATED', handleAlgoUpdated);
            socket.off('FEED_UPDATED', handleAlgoUpdated);
            if (refreshTimerRef.current) {
                window.clearTimeout(refreshTimerRef.current);
                refreshTimerRef.current = null;
            }
        };
    }, [refreshAlgorithms, socket]);
    useEffect(() => {
        refreshAlgorithms();
    }, [refreshAlgorithms]);

    const setActiveAlgoUuid = useCallback((uuid: string | null) => {
        pendingActiveUuidRef.current = uuid;
        if (refreshTimerRef.current) {
            window.clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = null;
        }

        setActiveAlgoUuidState(uuid);
        setAlgorithms(prev => prev.map(algo => ({
            ...algo,
            isActive: Boolean(uuid && algo.uuid === uuid)
        })));

        if (uuid !== null && uuid !== "-1" && hasAccessToken) {
            algorithmApi.setActiveAlgorithm(uuid).then((res) => {
                const activated = res?.data;
                if (activated?.uuid) {
                    if (pendingActiveUuidRef.current && pendingActiveUuidRef.current !== activated.uuid) return;
                    setActiveAlgoUuidState(activated.uuid);
                    setAlgorithms(prev => prev.map(algo => ({
                        ...algo,
                        isActive: algo.uuid === activated.uuid
                    })));
                }
            }).catch((err: any) => {
                pendingActiveUuidRef.current = null;
                console.error('[AlgorithmContext] Failed to persist active algorithm:', err);
                refreshAlgorithms();
            }).finally(() => {
                if (pendingActiveUuidRef.current === uuid) {
                    pendingActiveUuidRef.current = null;
                }
            });
        } else {
            pendingActiveUuidRef.current = null;
        }
    }, [hasAccessToken, refreshAlgorithms]);

    const value = {
        algorithms,
        activeAlgoUuid,
        isLoading,
        refreshAlgorithms,
        setActiveAlgoUuid
    };

    return (
        <AlgorithmContext.Provider value={value}>
            {children}
        </AlgorithmContext.Provider>
    );
};

export const useAlgorithms = () => {
    const context = useContext(AlgorithmContext);
    if (context === undefined) {
        throw new Error('useAlgorithms must be used within an AlgorithmProvider');
    }
    return context;
};
