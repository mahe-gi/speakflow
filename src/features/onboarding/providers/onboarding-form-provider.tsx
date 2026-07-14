import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useForm, UseFormReturn } from 'react-hook-form';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { onboardingService } from '../services/onboarding.service';
import type { OnboardingFormData } from '../types/onboarding.types';

interface OnboardingFormContextValue {
  form: UseFormReturn<OnboardingFormData>;
  isLoadingExisting: boolean;
}

const OnboardingFormContext = createContext<OnboardingFormContextValue | undefined>(undefined);

export function OnboardingFormProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isLoadingExisting, setIsLoadingExisting] = useState(true);
  const hasInitializedRef = useRef(false);

  const form = useForm<OnboardingFormData>({
    defaultValues: {
      displayName: '',
      countryCode: 'India',
      nativeLanguage: '',
      englishLevel: null,
      goalIds: [],
      interestIds: [],
      avatarUri: null,
    },
    mode: 'onBlur',
  });

  useEffect(() => {
    let isMounted = true;

    async function loadExistingData() {
      if (!user?.id || hasInitializedRef.current) {
        if (isMounted) setIsLoadingExisting(false);
        return;
      }

      try {
        const existing = await onboardingService.getMyExistingOnboardingData(user.id);
        if (!isMounted) return;

        hasInitializedRef.current = true;

        if (existing && existing.profile) {
          const currentValues = form.getValues();
          form.reset({
            displayName: existing.profile.display_name || currentValues.displayName || '',
            countryCode: existing.profile.country_code || currentValues.countryCode || 'India',
            nativeLanguage: existing.profile.native_language || currentValues.nativeLanguage || '',
            englishLevel:
              (existing.profile.english_level as any) || currentValues.englishLevel || null,
            avatarUri: existing.profile.avatar_url || currentValues.avatarUri || null,
            goalIds:
              existing.goalIds && existing.goalIds.length > 0
                ? existing.goalIds
                : currentValues.goalIds || [],
            interestIds:
              existing.interestIds && existing.interestIds.length > 0
                ? existing.interestIds
                : currentValues.interestIds || [],
          });
        }
      } catch (err) {
        // Fall back gracefully to default empty values if fetch fails
        console.warn('Failed to load existing onboarding data:', err);
      } finally {
        if (isMounted) {
          setIsLoadingExisting(false);
        }
      }
    }

    loadExistingData();

    return () => {
      isMounted = false;
    };
  }, [user?.id, form]);

  return (
    <OnboardingFormContext.Provider value={{ form, isLoadingExisting }}>
      {children}
    </OnboardingFormContext.Provider>
  );
}

export function useOnboardingForm(): OnboardingFormContextValue {
  const context = useContext(OnboardingFormContext);
  if (!context) {
    throw new Error('useOnboardingForm must be used inside OnboardingFormProvider.');
  }
  return context;
}
