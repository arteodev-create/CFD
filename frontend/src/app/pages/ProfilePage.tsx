import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  CaretRight,
  Database,
  Devices,
  GlobeHemisphereWest,
  Key,
  LockKey,
  SignOut,
  SlidersHorizontal,
  UserCircle
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ProfileContent } from '@features/profile';
import { useAuth } from '@entities/session/model';
import { IdentityService } from '@services/identity.service';
import { formatIdentityHandle, queryKeys } from '@shared/lib';
import PageHeader from '@widgets/layout/PageHeader';
import { Avatar, LoadingSpinner, SEO } from '@shared/ui';

const ProfilePage: React.FC = () => {
  return (
    <>
      <SEO
        title="Profile"
        description="View an Arteo creator profile, posts, media, replies, and social activity."
        keywords="Arteo profile, creator profile, social posts, creator network"
        type="profile"
      />
      <ProfileContent
        renderHeader={({ title, subtitle, centered, actions }) => (
          <PageHeader
            title={title}
            subtitle={subtitle}
            showBackButton
            size="small"
            centered={centered}
          >
            {actions}
          </PageHeader>
        )}
      />
    </>
  );
};

type SessionItem = {
  uuid?: string;
  sessionId?: string;
  device?: string;
  ip?: string;
  createdAt?: string;
  lastActive?: string;
  isCurrent?: boolean;
};

type ToggleKey =
  | 'arteo-setting-show-activity'
  | 'arteo-setting-email-notifications'
  | 'arteo-setting-safe-media';

type SettingsView = 'main' | 'account' | 'profile' | 'password' | 'privacy' | 'sessions' | 'notifications';

const VIEW_TITLES: Record<SettingsView, string> = {
  main: 'Settings',
  account: 'Account',
  profile: 'Profile information',
  password: 'Password',
  privacy: 'Privacy',
  sessions: 'Sessions',
  notifications: 'Notifications'
};

const useStoredToggle = (key: ToggleKey, initialValue: boolean) => {
  const [value, setValue] = React.useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? initialValue : stored === 'true';
  });

  const update = React.useCallback((next: boolean) => {
    setValue(next);
    localStorage.setItem(key, String(next));
    toast.success('Setting saved');
  }, [key]);

  return [value, update] as const;
};

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user, token, isAuthenticated, isLoading, logout, updateUser, refreshUser } = useAuth();
  const [showActivity, setShowActivity] = useStoredToggle('arteo-setting-show-activity', true);
  const [emailNotifications, setEmailNotifications] = useStoredToggle('arteo-setting-email-notifications', true);
  const [safeMedia, setSafeMedia] = useStoredToggle('arteo-setting-safe-media', true);
  const [privatePending, setPrivatePending] = React.useState(false);
  const [revokePending, setRevokePending] = React.useState<string | null>(null);
  const [revokeAllPending, setRevokeAllPending] = React.useState(false);
  const [passwordPending, setPasswordPending] = React.useState(false);
  const [passwordForm, setPasswordForm] = React.useState({ current: '', next: '', confirm: '' });
  const [profilePending, setProfilePending] = React.useState(false);
  const [profileForm, setProfileForm] = React.useState({
    fullName: '',
    bio: '',
    headline: '',
    location: '',
    website: '',
    pronouns: '',
    professionalCategory: '',
    company: '',
    birthday: '',
    skillsText: ''
  });

  const viewParam = searchParams.get('view') as SettingsView | null;
  const activeView: SettingsView = viewParam && viewParam in VIEW_TITLES ? viewParam : 'main';
  const canLoadSessions = activeView === 'sessions' && !isLoading && isAuthenticated && Boolean(token);

  React.useEffect(() => {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName || '',
      bio: user.bio || '',
      headline: user.headline || '',
      location: user.location || '',
      website: user.website || '',
      pronouns: user.pronouns || '',
      professionalCategory: user.professionalCategory || '',
      company: user.company || '',
      birthday: user.birthday ? new Date(user.birthday).toISOString().slice(0, 10) : '',
      skillsText: Array.isArray(user.skills) ? user.skills.join(', ') : ''
    });
  }, [user]);

  const openView = React.useCallback((view: SettingsView) => {
    const nextParams = new URLSearchParams(searchParams);
    if (view === 'main') {
      nextParams.delete('view');
    } else {
      nextParams.set('view', view);
    }
    setSearchParams(nextParams, { replace: false });
  }, [searchParams, setSearchParams]);

  const sessionsQuery = useQuery({
    queryKey: ['identity-sessions'],
    queryFn: async () => {
      const response = await IdentityService.getSessions();
      return (response.sessions || response.data?.sessions || []) as SessionItem[];
    },
    staleTime: 1000 * 30,
    retry: false,
    enabled: canLoadSessions
  });
  const sessionsUnauthorized = isUnauthorizedError(sessionsQuery.error);

  const handlePrivateAccount = async (checked: boolean) => {
    if (!user || privatePending) return;
    setPrivatePending(true);
    try {
      const response = await IdentityService.updateProfile({ isPrivate: checked });
      const updatedUser = (response.data as any)?.user || response.data;
      if (updatedUser) updateUser(updatedUser);
      await refreshUser().catch(() => null);
      queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(user.username) });
      toast.success(checked ? 'Account set to private' : 'Account set to public');
    } catch (error) {
      toast.error((error as any)?.response?.data?.message || 'Could not update privacy');
    } finally {
      setPrivatePending(false);
    }
  };

  const handleProfileSave = async () => {
    if (!user || profilePending) return;
    if (profileForm.fullName.trim().length < 2) {
      toast.error('Name must be at least 2 characters');
      return;
    }
    setProfilePending(true);
    try {
      const response = await IdentityService.updateProfile({
        fullName: profileForm.fullName.trim(),
        bio: profileForm.bio,
        headline: profileForm.headline,
        location: profileForm.location,
        website: profileForm.website,
        pronouns: profileForm.pronouns,
        professionalCategory: profileForm.professionalCategory,
        company: profileForm.company,
        birthday: profileForm.birthday || null,
        skills: profileForm.skillsText.split(',').map((skill) => skill.trim()).filter(Boolean).slice(0, 20)
      });
      const updatedUser = (response.data as any)?.user || response.data;
      if (updatedUser) updateUser(updatedUser);
      await refreshUser().catch(() => null);
      queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(user.username) });
      toast.success('Profile information saved');
    } catch (error) {
      toast.error((error as any)?.response?.data?.message || 'Could not update profile');
    } finally {
      setProfilePending(false);
    }
  };

  const handlePasswordChange = async () => {
    if (passwordPending) return;
    if (passwordForm.next.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    if (passwordForm.next !== passwordForm.confirm) {
      toast.error('Passwords do not match');
      return;
    }
    setPasswordPending(true);
    try {
      await IdentityService.rotateCredential(passwordForm.current, passwordForm.next);
      setPasswordForm({ current: '', next: '', confirm: '' });
      toast.success('Password changed');
      openView('account');
    } catch (error) {
      toast.error((error as any)?.response?.data?.message || 'Could not change password');
    } finally {
      setPasswordPending(false);
    }
  };

  const handleRevokeSession = async (session: SessionItem) => {
    const sessionId = session.sessionId;
    if (!sessionId || revokePending || !canLoadSessions) return;
    setRevokePending(sessionId);
    try {
      await IdentityService.revokeSession(sessionId);
      await queryClient.invalidateQueries({ queryKey: ['identity-sessions'] });
      toast.success('Session revoked');
    } catch (error) {
      if (isUnauthorizedError(error)) {
        toast.error('Session expired. Please log in again.');
        navigate('/flow/login', { replace: true });
        return;
      }
      toast.error((error as any)?.response?.data?.message || 'Could not revoke session');
    } finally {
      setRevokePending(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    const sessions = sessionsQuery.data || [];
    const revokableSessions = sessions.filter((session) => !session.isCurrent && session.sessionId);
    if (revokeAllPending || revokableSessions.length === 0 || !canLoadSessions) return;
    setRevokeAllPending(true);
    try {
      await Promise.all(revokableSessions.map((session) => IdentityService.revokeSession(String(session.sessionId))));
      await queryClient.invalidateQueries({ queryKey: ['identity-sessions'] });
      toast.success('Other sessions revoked');
    } catch (error) {
      if (isUnauthorizedError(error)) {
        toast.error('Session expired. Please log in again.');
        navigate('/flow/login', { replace: true });
        return;
      }
      toast.error((error as any)?.response?.data?.message || 'Could not revoke sessions');
    } finally {
      setRevokeAllPending(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/flow/login', { replace: true });
  };

  const copyProfileLink = async () => {
    if (!user?.username) return;
    const url = `${window.location.origin}/${user.username}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Profile link copied');
    } catch {
      toast.info(url);
    }
  };

  return (
    <>
      <SEO
        title={VIEW_TITLES[activeView]}
        description="Manage your Arteo account, profile, privacy, sessions, password, and notifications."
        canonical={`${window.location.origin}/settings`}
      />
      <PageHeader
        title={VIEW_TITLES[activeView]}
        subtitle={activeView === 'main' ? 'Account controls' : undefined}
        showBackButton={activeView !== 'main'}
        onBackClick={activeView === 'main' ? undefined : () => openView(activeView === 'profile' || activeView === 'password' ? 'account' : 'main')}
        size="small"
      />

      <div className="bg-white text-[#0f1419]">
        {activeView === 'main' && (
          <>
            <section className="border-b border-[#eff3f4] px-4 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  src={user?.avatar}
                  username={user?.username}
                  seed={user?.uuid}
                  size={56}
                  className="rounded-full bg-[#eff3f4]"
                />
                <div className="min-w-0 flex-1">
                  <h1 className="truncate text-[20px] font-black leading-tight">{user?.fullName || user?.username || 'Arteo'}</h1>
                  <p className="mt-0.5 truncate text-[14px] font-medium text-[#536471]">{formatIdentityHandle(user)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openView('profile')}
                  className="h-9 shrink-0 rounded-full border border-[#cfd9de] bg-white px-4 text-[14px] font-bold hover:bg-[#f7f9f9]"
                >
                  Edit
                </button>
              </div>
            </section>

            <SettingsSection title="Settings">
              <ActionRow icon={<UserCircle size={22} />} title="Account" description="Profile, public link, and password." onClick={() => openView('account')} />
              <ActionRow icon={<LockKey size={22} />} title="Privacy" description="Private account and safety controls." onClick={() => openView('privacy')} />
              <ActionRow icon={<Devices size={22} />} title="Sessions" description="Manage signed-in devices." onClick={() => openView('sessions')} />
              <ActionRow icon={<Bell size={22} />} title="Notifications" description="Email and product updates." onClick={() => openView('notifications')} />
            </SettingsSection>

            <SettingsSection title="Danger zone">
              <ActionRow icon={<SignOut size={22} />} title="Log out" description="Sign out of this browser." onClick={handleLogout} danger />
            </SettingsSection>
          </>
        )}

        {activeView === 'account' && (
          <SettingsSection title="Account">
            <ActionRow icon={<UserCircle size={22} />} title="Profile information" description="Name, bio, headline, location, website, and pronouns." onClick={() => openView('profile')} />
            <ActionRow icon={<GlobeHemisphereWest size={22} />} title="Public profile link" description={user?.username ? `/${user.username}` : 'No username available'} onClick={copyProfileLink} />
            <ActionRow icon={<Key size={22} />} title="Password" description="Change your account password." onClick={() => openView('password')} />
          </SettingsSection>
        )}

        {activeView === 'password' && (
          <SettingsSection title="Password">
            <div className="space-y-4 px-4 py-4">
              <p className="text-[14px] font-medium leading-5 text-[#536471]">
                Use a strong password with at least 8 characters. Changing it does not sign you out of this device.
              </p>
              <PasswordInput label="Current password" value={passwordForm.current} onChange={(value) => setPasswordForm((form) => ({ ...form, current: value }))} />
              <PasswordInput label="New password" value={passwordForm.next} onChange={(value) => setPasswordForm((form) => ({ ...form, next: value }))} />
              <PasswordInput label="Confirm new password" value={passwordForm.confirm} onChange={(value) => setPasswordForm((form) => ({ ...form, confirm: value }))} />
              <div className="sticky bottom-0 z-20 flex justify-end border-t border-[#eff3f4] bg-white/95 py-3 backdrop-blur-md">
                <button
                  type="button"
                  onClick={handlePasswordChange}
                  disabled={passwordPending}
                  className="h-10 rounded-full bg-[#0f1419] px-6 text-[14px] font-bold text-white hover:bg-[#272c30] disabled:opacity-60"
                >
                  {passwordPending ? 'Saving' : 'Save password'}
                </button>
              </div>
            </div>
          </SettingsSection>
        )}

        {activeView === 'profile' && (
          <SettingsSection title="Profile information">
            <div className="bg-white">
              <section className="flex min-w-0 items-center gap-3 border-b border-[#eff3f4] px-4 py-4">
                <Avatar
                  src={user?.avatar}
                  username={user?.username}
                  seed={user?.uuid}
                  size={52}
                  className="rounded-full bg-[#eff3f4]"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-black text-[#0f1419]">{profileForm.fullName || user?.username || 'Arteo'}</p>
                  <p className="mt-0.5 truncate text-[13px] font-medium text-[#536471]">{formatIdentityHandle(user)}</p>
                </div>
              </section>

              <ProfileFieldGroup title="Basic">
                <TextInput label="Name" value={profileForm.fullName} maxLength={100} onChange={(value) => setProfileForm((form) => ({ ...form, fullName: value }))} />
                <TextAreaInput label="Bio" value={profileForm.bio} maxLength={500} onChange={(value) => setProfileForm((form) => ({ ...form, bio: value }))} />
                <TextInput label="Pronouns" value={profileForm.pronouns} maxLength={50} onChange={(value) => setProfileForm((form) => ({ ...form, pronouns: value }))} />
              </ProfileFieldGroup>

              <ProfileFieldGroup title="Professional">
                <TextInput label="Headline" value={profileForm.headline} maxLength={255} onChange={(value) => setProfileForm((form) => ({ ...form, headline: value }))} />
                <TextInput label="Category" value={profileForm.professionalCategory} maxLength={100} onChange={(value) => setProfileForm((form) => ({ ...form, professionalCategory: value }))} />
                <TextInput label="Company" value={profileForm.company} maxLength={100} onChange={(value) => setProfileForm((form) => ({ ...form, company: value }))} />
              </ProfileFieldGroup>

              <ProfileFieldGroup title="Location and links">
                <TextInput label="Location" value={profileForm.location} maxLength={100} onChange={(value) => setProfileForm((form) => ({ ...form, location: value }))} />
                <TextInput label="Website" value={profileForm.website} maxLength={255} onChange={(value) => setProfileForm((form) => ({ ...form, website: value }))} />
              </ProfileFieldGroup>

              <ProfileFieldGroup title="Personal">
                <TextInput label="Birthday" type="date" value={profileForm.birthday} maxLength={10} onChange={(value) => setProfileForm((form) => ({ ...form, birthday: value }))} />
                <TextAreaInput label="Skills" value={profileForm.skillsText} maxLength={400} onChange={(value) => setProfileForm((form) => ({ ...form, skillsText: value }))} />
              </ProfileFieldGroup>

              <div className="sticky bottom-0 z-20 flex justify-end border-t border-[#eff3f4] bg-white/95 px-4 py-3 backdrop-blur-md">
                <button
                  type="button"
                  onClick={handleProfileSave}
                  disabled={profilePending}
                  className="h-10 rounded-full bg-[#0f1419] px-6 text-[14px] font-bold text-white hover:bg-[#272c30] disabled:opacity-60"
                >
                  {profilePending ? 'Saving' : 'Save'}
                </button>
              </div>
            </div>
          </SettingsSection>
        )}

        {activeView === 'privacy' && (
          <SettingsSection title="Privacy">
            <ToggleRow
              icon={<LockKey size={22} />}
              title="Private account"
              description="Require approval before new followers can see protected posts."
              checked={Boolean(user?.isPrivate)}
              disabled={privatePending}
              onChange={handlePrivateAccount}
            />
            <ToggleRow icon={<SlidersHorizontal size={22} />} title="Recommendation signals" description="Use your follows and reactions to tune your feed." checked={showActivity} onChange={setShowActivity} />
            <ToggleRow icon={<Database size={22} />} title="Safer media previews" description="Reduce unexpected sensitive media in previews." checked={safeMedia} onChange={setSafeMedia} />
          </SettingsSection>
        )}

        {activeView === 'sessions' && (
          <SettingsSection title="Sessions">
            <div className="border-b border-[#eff3f4] px-4 py-4">
              <p className="text-[14px] font-medium leading-5 text-[#536471]">
                These are browsers and devices currently signed in to your Arteo account.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => sessionsQuery.refetch()}
                  disabled={!canLoadSessions || sessionsQuery.isFetching}
                  className="h-9 rounded-full border border-[#cfd9de] px-4 text-[13px] font-bold hover:bg-[#f7f9f9] disabled:opacity-60"
                >
                  {sessionsQuery.isFetching ? 'Refreshing' : 'Refresh'}
                </button>
                {(sessionsQuery.data || []).some((session) => !session.isCurrent && session.sessionId) && (
                  <button
                    type="button"
                    onClick={handleRevokeOtherSessions}
                    disabled={revokeAllPending}
                    className="h-9 rounded-full bg-[#0f1419] px-4 text-[13px] font-bold text-white hover:bg-[#272c30] disabled:opacity-60"
                  >
                    {revokeAllPending ? 'Signing out' : 'Sign out other sessions'}
                  </button>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="px-4 py-8"><LoadingSpinner size="sm" label="Restoring session..." /></div>
            ) : !isAuthenticated || !token ? (
              <div className="px-4 py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                  <LockKey size={24} />
                </div>
                <p className="mt-3 text-[15px] font-black text-[#0f1419]">Log in to manage sessions</p>
                <p className="mx-auto mt-1 max-w-[320px] text-[13px] font-medium leading-5 text-[#536471]">
                  Sessions are private account controls and only load after your login token is ready.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/flow/login')}
                  className="mt-4 h-9 rounded-full bg-[#0f1419] px-4 text-[13px] font-bold text-white"
                >
                  Log in
                </button>
              </div>
            ) : sessionsQuery.isLoading ? (
              <div className="px-4 py-8"><LoadingSpinner size="sm" label="Loading sessions..." /></div>
            ) : sessionsQuery.isError ? (
              <div className="px-4 py-8 text-center">
                <p className="text-[15px] font-black text-[#0f1419]">{sessionsUnauthorized ? 'Session expired' : 'Could not load sessions'}</p>
                <p className="mx-auto mt-1 max-w-[320px] text-[13px] font-medium leading-5 text-[#536471]">
                  {sessionsUnauthorized ? 'Please log in again before managing signed-in devices.' : 'Arteo could not reach your active sessions right now.'}
                </p>
                <button
                  type="button"
                  onClick={() => sessionsUnauthorized ? navigate('/flow/login') : sessionsQuery.refetch()}
                  className="mt-3 h-9 rounded-full bg-[#0f1419] px-4 text-[13px] font-bold text-white"
                >
                  {sessionsUnauthorized ? 'Log in' : 'Try again'}
                </button>
              </div>
            ) : (sessionsQuery.data || []).length === 0 ? (
              <div className="px-4 py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                  <Devices size={24} />
                </div>
                <p className="mt-3 text-[15px] font-black text-[#0f1419]">No active sessions</p>
                <p className="mt-1 text-[13px] font-medium text-[#536471]">Your active sign-ins will appear here.</p>
              </div>
            ) : (
              (sessionsQuery.data || []).map((session) => (
                <div key={session.sessionId || session.uuid} className="flex min-w-0 items-start gap-3 px-4 py-4">
                  <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${session.isCurrent ? 'bg-[#e6f6ee] text-[#008a4c]' : 'bg-[#eff3f4] text-[#0f1419]'}`}>
                    <Devices size={22} weight={session.isCurrent ? 'bold' : 'regular'} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 truncate text-[15px] font-black text-[#0f1419]">{formatSessionTitle(session)}</p>
                      {session.isCurrent && <span className="shrink-0 rounded-full bg-[#e6f6ee] px-2 py-0.5 text-[11px] font-black text-[#008a4c]">Current</span>}
                    </div>
                    <p className="mt-1 text-[13px] font-medium leading-5 text-[#536471]">
                      {formatSessionMeta(session)}
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium leading-5 text-[#536471]">
                      Signed in {formatDate(session.createdAt)}. Last active {formatDate(session.lastActive || session.createdAt)}.
                    </p>
                  </div>
                  {!session.isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(session)}
                      disabled={revokePending === session.sessionId}
                      className="h-9 shrink-0 rounded-full border border-[#cfd9de] px-4 text-[13px] font-bold hover:bg-[#f7f9f9] disabled:opacity-60"
                    >
                      {revokePending === session.sessionId ? 'Revoking' : 'Revoke'}
                    </button>
                  )}
                </div>
              ))
            )}
          </SettingsSection>
        )}

        {activeView === 'notifications' && (
          <SettingsSection title="Notifications">
            <ToggleRow icon={<Bell size={22} />} title="Email notifications" description="Receive important account and product updates." checked={emailNotifications} onChange={setEmailNotifications} />
          </SettingsSection>
        )}

        <div className="h-16" />
      </div>
    </>
  );
};

const isUnauthorizedError = (error: unknown) => {
  return (error as any)?.response?.status === 401;
};

const formatDate = (value?: string) => {
  if (!value) return 'recently';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'recently';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const parseSessionDevice = (value?: string) => {
  const source = String(value || '').toLowerCase();
  const browser = source.includes('edg/')
    ? 'Edge'
    : source.includes('opr/') || source.includes('opera')
      ? 'Opera'
      : source.includes('chrome/')
        ? 'Chrome'
        : source.includes('firefox/')
          ? 'Firefox'
          : source.includes('safari/')
            ? 'Safari'
            : 'Browser';
  const os = source.includes('windows')
    ? 'Windows'
    : source.includes('mac os') || source.includes('macintosh')
      ? 'macOS'
      : source.includes('iphone') || source.includes('ipad')
        ? 'iOS'
        : source.includes('android')
          ? 'Android'
          : source.includes('linux')
            ? 'Linux'
            : 'Unknown device';
  return { browser, os };
};

const formatSessionTitle = (session: SessionItem) => {
  const parsed = parseSessionDevice(session.device);
  return `${parsed.browser} on ${parsed.os}`;
};

const formatSessionMeta = (session: SessionItem) => {
  const ip = session.ip || 'Unknown IP';
  return `${ip} - ${session.device || 'Unknown user agent'}`;
};

const SettingsSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border-b border-[#eff3f4]">
    <div className="bg-[#f7f9f9] px-4 py-2">
      <h2 className="text-[12px] font-black uppercase tracking-[0.08em] text-[#536471]">{title}</h2>
    </div>
    <div className="divide-y divide-[#eff3f4]">{children}</div>
  </section>
);

const RowFrame: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ icon, title, description, danger, children }) => (
  <div className="flex min-w-0 items-start gap-3 px-4 py-4 transition-colors hover:bg-[#f7f9f9]">
    <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-red-50 text-red-600' : 'bg-[#eff3f4] text-[#0f1419]'}`}>
      {icon}
    </span>
    <span className="min-w-0 flex-1 pr-2">
      <span className={`block text-[15px] font-black leading-5 ${danger ? 'text-red-600' : 'text-[#0f1419]'}`}>{title}</span>
      <span className="mt-0.5 block text-[13px] font-medium leading-5 text-[#536471]">{description}</span>
    </span>
    <span className="flex shrink-0 items-center justify-end self-center">{children}</span>
  </div>
);

const ActionRow: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  danger?: boolean;
}> = ({ icon, title, description, onClick, danger }) => (
  <button type="button" onClick={onClick} className="block w-full text-left">
    <RowFrame icon={icon} title={title} description={description} danger={danger}>
      <CaretRight size={18} weight="bold" className={`shrink-0 ${danger ? 'text-red-500' : 'text-[#536471]'}`} />
    </RowFrame>
  </button>
);

const ToggleRow: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}> = ({ icon, title, description, checked, disabled, onChange }) => (
  <RowFrame icon={icon} title={title} description={description}>
    <button
      type="button"
      onClick={() => onChange(!checked)}
      disabled={disabled}
      className={`relative h-[30px] w-[52px] shrink-0 rounded-full p-[3px] transition-colors disabled:opacity-60 ${checked ? 'bg-[#0f1419]' : 'bg-[#cfd9de]'}`}
      aria-pressed={checked}
    >
      <span
        className={`block h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgba(15,20,25,0.28)] transition-transform duration-200 ease-out ${checked ? 'translate-x-[22px]' : 'translate-x-0'}`}
      />
    </button>
  </RowFrame>
);

const PasswordInput: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => (
  <label className="block rounded-[8px] border border-[#cfd9de] bg-white px-3 py-2">
    <span className="block text-[12px] font-bold text-[#536471]">{label}</span>
    <input
      type="password"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 w-full bg-transparent text-[15px] font-semibold text-[#0f1419] outline-none"
    />
  </label>
);

const ProfileFieldGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border-b border-[#eff3f4]">
    <div className="bg-[#f7f9f9] px-4 py-2">
      <h3 className="text-[12px] font-black uppercase tracking-[0.08em] text-[#536471]">{title}</h3>
    </div>
    <div className="divide-y divide-[#eff3f4] px-4">
      {children}
    </div>
  </section>
);

const TextInput: React.FC<{ label: string; value: string; maxLength: number; type?: string; onChange: (value: string) => void }> = ({ label, value, maxLength, type = 'text', onChange }) => (
  <label className="my-3 block border border-[#cfd9de] bg-white px-3 py-3 transition-colors focus-within:border-[#0f1419]">
    <span className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-bold text-[#536471]">{label}</span>
      <span className="text-[11px] font-semibold text-[#536471]">{value.length}/{maxLength}</span>
    </span>
    <input
      type={type}
      value={value}
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
      className="mt-2 block w-full bg-transparent text-[15px] font-semibold leading-6 text-[#0f1419] outline-none"
    />
  </label>
);

const TextAreaInput: React.FC<{ label: string; value: string; maxLength: number; onChange: (value: string) => void }> = ({ label, value, maxLength, onChange }) => (
  <label className="my-3 block border border-[#cfd9de] bg-white px-3 py-3 transition-colors focus-within:border-[#0f1419]">
    <span className="flex items-center justify-between gap-3">
      <span className="text-[12px] font-bold text-[#536471]">{label}</span>
      <span className="text-[11px] font-semibold text-[#536471]">{value.length}/{maxLength}</span>
    </span>
    <textarea
      value={value}
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
      className="mt-2 block min-h-[120px] w-full resize-none bg-transparent text-[15px] font-semibold leading-6 text-[#0f1419] outline-none"
    />
  </label>
);

export default ProfilePage;
