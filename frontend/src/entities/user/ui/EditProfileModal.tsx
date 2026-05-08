import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
    Camera,
    LinkSimple,
    MapPin,
    TextAlignLeft,
    User as UserIcon,
    X
} from '@phosphor-icons/react';
import { useAuth } from '@entities/session/model';
import { User } from '@entities/user/model';
import { identityApi } from '@entities/user/api';
import { formatIdentityHandle, getImageUrl } from '@shared/lib';
import { Avatar, BaseModal, LocationPicker, socialToast, type LocationResult } from '@shared/ui';

interface EditProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    user: User;
    onUpdate: (updatedUser: User) => void;
    zIndex?: number;
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose, user, onUpdate, zIndex }) => {
    const { updateUser } = useAuth();
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const coverInputRef = useRef<HTMLInputElement>(null);
    const [loading, setLoading] = useState(false);
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [coverPreview, setCoverPreview] = useState<string | null>(null);
    const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
    const [showLocationResults, setShowLocationResults] = useState(false);
    const [formData, setFormData] = useState({
        fullName: '',
        bio: '',
        website: '',
        location: '',
        headline: '',
    });

    useEffect(() => {
        if (!isOpen || !user) return;
        setLoading(false);
        setFormData({
            fullName: user.fullName || '',
            bio: user.bio || '',
            website: user.website || '',
            location: user.location || '',
            headline: user.headline || '',
        });
        setAvatarFile(null);
        setAvatarPreview(getImageUrl(user.avatar));
        setCoverFile(null);
        setCoverPreview(getImageUrl(user.coverPhoto));
    }, [isOpen, user]);

    useEffect(() => {
        if (!isOpen) {
            setLoading(false);
            setShowLocationResults(false);
        }
    }, [isOpen]);

    useEffect(() => {
        return () => {
            if (avatarPreview?.startsWith('blob:')) {
                URL.revokeObjectURL(avatarPreview);
            }
            if (coverPreview?.startsWith('blob:')) {
                URL.revokeObjectURL(coverPreview);
            }
        };
    }, [avatarPreview, coverPreview]);

    const handleInputChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = event.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (avatarPreview?.startsWith('blob:')) {
            URL.revokeObjectURL(avatarPreview);
        }

        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
    };

    const handleCoverChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (coverPreview?.startsWith('blob:')) {
            URL.revokeObjectURL(coverPreview);
        }

        setCoverFile(file);
        setCoverPreview(URL.createObjectURL(file));
    };

    const handleLocationSelect = (result: LocationResult | null) => {
        setFormData(prev => ({ ...prev, location: result ? result.shortName : '' }));
        setShowLocationResults(false);
    };

    const handleLocationResultsFetch = (results: LocationResult[]) => {
        setLocationResults(results);
        setShowLocationResults(results.length > 0);
    };

    const handleSubmit = async () => {
        if (loading) return;
        if (formData.fullName.trim().length < 2) {
            socialToast.error('Name must be at least 2 characters');
            return;
        }

        const savingToastId = socialToast.profileSaving();
        setLoading(true);
        onClose();

        try {
            const payload = {
                ...formData,
                avatar: avatarFile || undefined,
                coverPhoto: coverFile || undefined,
            };
            const response = await identityApi.updateProfile(payload);
            if (!response.success || !response.data) {
                throw new Error(response.message || 'Update failed');
            }

            const updatedUser = (response.data as any).user || (response.data as User);
            updateUser(updatedUser);
            onUpdate(updatedUser);
            socialToast.profileUpdated(savingToastId);
        } catch (error) {
            const responseData = (error as any)?.response?.data;
            const message = responseData?.message || responseData?.error?.message || 'Could not update profile';
            socialToast.profileUpdateFailed(message, savingToastId);
        } finally {
            setLoading(false);
        }
    };

    if (!user) return null;

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={onClose}
            zIndex={zIndex}
            maxWidth="620px"
            closeOnOutsideClick={!loading}
            backdropStyle="dim"
            animationType="fadeScale"
            className="flex max-h-[92vh] flex-col overflow-hidden rounded-[16px] bg-white text-[#0f1419]"
        >
            <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#eff3f4] bg-white/95 px-4 backdrop-blur-md">
                <div className="flex min-w-0 items-center gap-5">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#0f1419] transition-colors hover:bg-[#eff3f4] disabled:opacity-50"
                        title="Close"
                    >
                        <X size={22} weight="bold" />
                    </button>
                    <div className="min-w-0">
                        <h2 className="text-[20px] font-black leading-tight">Edit profile</h2>
                        <p className="truncate text-[13px] font-medium text-[#536471]">{formatIdentityHandle(user)}</p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={loading}
                    className="h-9 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#272c30] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {loading ? 'Saving' : 'Save'}
                </button>
            </header>

            <div className="flex-1 overflow-y-auto bg-white">
                <section className="relative">
                    <div className="h-[178px] bg-[#f7f9f9]">
                        {coverPreview ? (
                            <img src={coverPreview} alt="" className="h-full w-full object-cover" />
                        ) : (
                            <div className="h-full w-full bg-[linear-gradient(135deg,#f7f9f9_0%,#eff3f4_52%,#ffffff_100%)]" />
                        )}
                        <button
                            type="button"
                            onClick={() => coverInputRef.current?.click()}
                            className="absolute inset-0 flex items-center justify-center bg-black/20 text-white transition-colors hover:bg-black/35"
                            title="Change cover"
                        >
                            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55">
                                <Camera size={24} weight="bold" />
                            </span>
                        </button>
                        <input
                            ref={coverInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleCoverChange}
                            className="hidden"
                        />
                    </div>

                    <div className="px-4">
                        <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            className="-mt-[66px] block rounded-full border-4 border-white bg-white"
                            title="Change avatar"
                        >
                            <span className="group relative block">
                                <Avatar
                                    src={avatarPreview || undefined}
                                    username={user.username}
                                    seed={user.uuid}
                                    size={132}
                                    className="rounded-full bg-[#eff3f4]"
                                    loading="eager"
                                />
                                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100">
                                    <Camera size={28} weight="bold" />
                                </span>
                            </span>
                        </button>
                        <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleAvatarChange}
                            className="hidden"
                        />
                    </div>
                </section>

                <section className="space-y-4 px-4 pb-6 pt-5">
                    <FieldShell label="Name" count={`${formData.fullName.length}/100`} icon={<UserIcon size={18} />}>
                        <input
                            name="fullName"
                            value={formData.fullName}
                            onChange={handleInputChange}
                            maxLength={100}
                            placeholder="Your name"
                            className="w-full bg-transparent text-[18px] font-semibold text-[#0f1419] outline-none placeholder:text-[#536471]"
                        />
                    </FieldShell>

                    <FieldShell label="Bio" count={`${formData.bio.length}/500`} icon={<TextAlignLeft size={18} />}>
                        <textarea
                            name="bio"
                            value={formData.bio}
                            onChange={handleInputChange}
                            maxLength={500}
                            placeholder="Tell people about yourself"
                            className="min-h-[118px] w-full resize-none bg-transparent text-[16px] font-medium leading-relaxed text-[#0f1419] outline-none placeholder:text-[#536471]"
                        />
                    </FieldShell>

                    <FieldShell label="Headline" icon={<UserIcon size={18} />}>
                        <input
                            name="headline"
                            value={formData.headline}
                            onChange={handleInputChange}
                            maxLength={255}
                            placeholder="Creator, developer, founder..."
                            className="w-full bg-transparent text-[16px] font-medium text-[#0f1419] outline-none placeholder:text-[#536471]"
                        />
                    </FieldShell>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <FieldShell label="Location" icon={<MapPin size={18} />}>
                            <LocationPicker
                                value={formData.location}
                                onChange={handleLocationSelect}
                                onResultsFetch={handleLocationResultsFetch}
                                variant="borderless"
                                placeholder="City or country"
                            />
                        </FieldShell>

                        <FieldShell label="Website" icon={<LinkSimple size={18} />}>
                            <input
                                name="website"
                                value={formData.website}
                                onChange={handleInputChange}
                                maxLength={255}
                                placeholder="https://example.com"
                                className="w-full bg-transparent text-[16px] font-medium text-[#0f1419] outline-none placeholder:text-[#536471]"
                            />
                        </FieldShell>
                    </div>
                </section>
            </div>

            <AnimatePresence>
                {showLocationResults && (
                    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4">
                        <button
                            type="button"
                            className="absolute inset-0 bg-black/40"
                            onClick={() => setShowLocationResults(false)}
                            aria-label="Close location results"
                        />
                        <div className="relative flex max-h-[360px] w-full max-w-[380px] flex-col overflow-hidden rounded-[16px] border border-[#eff3f4] bg-white shadow-2xl">
                            <div className="flex h-14 items-center justify-between border-b border-[#eff3f4] px-4">
                                <span className="text-[15px] font-black">Choose location</span>
                                <button
                                    type="button"
                                    onClick={() => setShowLocationResults(false)}
                                    className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#eff3f4]"
                                >
                                    <X size={18} weight="bold" />
                                </button>
                            </div>
                            <div className="overflow-y-auto">
                                {locationResults.map((result) => (
                                    <button
                                        key={result.placeId}
                                        type="button"
                                        onClick={() => handleLocationSelect(result)}
                                        className="flex w-full items-center gap-3 border-b border-[#eff3f4] px-4 py-3 text-left last:border-b-0 hover:bg-[#f7f9f9]"
                                    >
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                                            <MapPin size={19} weight="bold" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-[15px] font-bold text-[#0f1419]">{result.shortName}</span>
                                            <span className="mt-0.5 block truncate text-[13px] font-medium text-[#536471]">
                                                {result.displayName.split(',').slice(0, 3).join(',')}
                                            </span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>
        </BaseModal>
    );
};

const FieldShell: React.FC<{
    label: string;
    count?: string;
    icon?: React.ReactNode;
    children: React.ReactNode;
}> = ({ label, count, icon, children }) => (
    <label className="block rounded-[8px] border border-[#cfd9de] bg-white px-4 py-3 transition-colors focus-within:border-[#0f1419]">
        <span className="mb-2 flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-[13px] font-bold text-[#536471]">
                {icon}
                <span>{label}</span>
            </span>
            {count && <span className="text-[12px] font-semibold text-[#536471]">{count}</span>}
        </span>
        {children}
    </label>
);

export default EditProfileModal;
