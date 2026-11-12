import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createEmptyProfile,
  hasProfile as profileHasContent,
  loadProfile,
  mergeProfile,
  saveProfile,
  type ProfilePatch,
  type UserProfile,
} from '@tessera/user-profile';

interface ProfileContextValue {
  profile: UserProfile;
  hasProfile: boolean;
  updateProfile(patch: ProfilePatch): void;
  replaceProfile(profile: UserProfile): void;
  clearProfile(): void;
  onboardingOpen: boolean;
  openOnboarding(): void;
  closeOnboarding(): void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile>(() => {
    const stored = loadProfile(localStorage);
    return stored ?? createEmptyProfile();
  });
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  useEffect(() => {
    saveProfile(localStorage, profile);
  }, [profile]);

  const updateProfile = useCallback((patch: ProfilePatch) => {
    setProfile((current) => mergeProfile(current, patch));
  }, []);

  const replaceProfile = useCallback((next: UserProfile) => {
    setProfile(next);
  }, []);

  const clearProfile = useCallback(() => {
    setProfile(createEmptyProfile());
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      hasProfile: profileHasContent(profile),
      updateProfile,
      replaceProfile,
      clearProfile,
      onboardingOpen,
      openOnboarding: () => setOnboardingOpen(true),
      closeOnboarding: () => setOnboardingOpen(false),
    }),
    [profile, updateProfile, replaceProfile, clearProfile, onboardingOpen],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile must be used inside ProfileProvider');
  return value;
}
