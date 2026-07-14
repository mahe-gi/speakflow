import { supabase } from '@/services/supabase/client';
import type { Database } from '@/types/database.types';
import type {
  CompleteOnboardingPayload,
  InterestTopic,
  LearningGoal,
} from '../types/onboarding.types';

export class OnboardingServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'OnboardingServiceError';
  }
}

/**
 * Maps raw Supabase / PostgreSQL error codes and messages to clean user-friendly messages.
 */
function normalizeOnboardingError(error: any): OnboardingServiceError {
  if (error instanceof OnboardingServiceError) {
    return error;
  }

  const message = error?.message || '';
  const code = error?.code || 'UNKNOWN_ERROR';

  if (message.includes('25P02') || message.includes('transaction')) {
    return new OnboardingServiceError(
      'TRANSACTION_ABORTED',
      'We could not save your selections due to a temporary database conflict. Please try again.',
      error,
    );
  }

  if (
    message.includes('Check constraint') ||
    message.includes('between') ||
    message.includes('must be')
  ) {
    return new OnboardingServiceError(
      'VALIDATION_ERROR',
      message.replace(/^.*ERROR:\s*/i, ''),
      error,
    );
  }

  if (code === '42501' || message.includes('permission denied')) {
    return new OnboardingServiceError(
      'PERMISSION_DENIED',
      'You are not authorized to perform this action. Please log in again.',
      error,
    );
  }

  if (message.includes('Network request failed') || message.includes('fetch')) {
    return new OnboardingServiceError(
      'NETWORK_ERROR',
      'Network connection error. Please check your internet connection and try again.',
      error,
    );
  }

  return new OnboardingServiceError(code, message || 'An unexpected error occurred.', error);
}

export const onboardingService = {
  /**
   * Fetch active learning goals ordered cleanly by sort_order.
   */
  async getActiveGoals(): Promise<LearningGoal[]> {
    const { data, error } = await supabase
      .from('learning_goals')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) {
      throw normalizeOnboardingError(error);
    }

    return (data || []).map((row) => ({
      id: row.id,
      label: row.label,
      isActive: row.is_active,
      sortOrder: row.sort_order,
    }));
  },

  async getLearningGoals(): Promise<LearningGoal[]> {
    return this.getActiveGoals();
  },

  /**
   * Fetch active interest topics ordered cleanly by sort_order.
   */
  async getActiveInterests(): Promise<InterestTopic[]> {
    const { data, error } = await supabase
      .from('interests')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) {
      throw normalizeOnboardingError(error);
    }

    return (data || []).map((row) => ({
      id: row.id,
      label: row.label,
      isActive: row.is_active,
      sortOrder: row.sort_order,
    }));
  },

  async getInterests(): Promise<InterestTopic[]> {
    return this.getActiveInterests();
  },

  /**
   * Fetch existing onboarding selections for a user if returning to complete or edit profile.
   */
  async getMyExistingOnboardingData(userId: string): Promise<{
    profile: Database['public']['Tables']['profiles']['Row'] | null;
    goalIds: string[];
    interestIds: string[];
  } | null> {
    if (!userId) {
      return null;
    }

    const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (!profile) {
      return null;
    }

    const { data: goals } = await supabase
      .from('user_goals')
      .select('goal_id')
      .eq('user_id', userId);
    const { data: interests } = await supabase
      .from('user_interests')
      .select('interest_id')
      .eq('user_id', userId);

    return {
      profile,
      goalIds: (goals || []).map((g) => g.goal_id),
      interestIds: (interests || []).map((i) => i.interest_id),
    };
  },

  /**
   * Upload an avatar image file to storage.objects under auth.uid()/filename.
   */
  async uploadAvatar(
    userId: string,
    localFileUri: string,
  ): Promise<{ publicUrl: string; filePath: string }> {
    try {
      if (!userId || !localFileUri) {
        throw new OnboardingServiceError(
          'INVALID_INPUT',
          'User ID and image path are required to upload an avatar.',
        );
      }

      const response = await fetch(localFileUri);
      const blob = await response.blob();

      const extMatch = localFileUri.match(/\.([a-zA-Z0-9]+)$/);
      const ext = extMatch && extMatch[1] ? extMatch[1].toLowerCase() : 'jpg';
      const filename = `avatar_${Date.now()}.${ext}`;
      const filePath = `${userId}/${filename}`;

      const { error: uploadError } = await supabase.storage.from('avatars').upload(filePath, blob, {
        upsert: true,
        contentType: blob.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
      });

      if (uploadError) {
        throw uploadError;
      }

      const { data: publicData } = supabase.storage.from('avatars').getPublicUrl(filePath);

      if (!publicData?.publicUrl) {
        throw new OnboardingServiceError(
          'STORAGE_ERROR',
          'Failed to retrieve public URL for uploaded photo.',
        );
      }

      return { publicUrl: publicData.publicUrl, filePath };
    } catch (error) {
      throw normalizeOnboardingError(error);
    }
  },

  /**
   * Best-effort deletion of a specific uploaded avatar object if RPC onboarding submission fails.
   */
  async deleteAvatar(filePath: string): Promise<void> {
    try {
      if (!filePath) {
        return;
      }
      await supabase.storage.from('avatars').remove([filePath]);
    } catch (error) {
      console.warn('Best-effort cleanup of newly uploaded avatar failed:', error);
    }
  },

  /**
   * Execute atomic complete_my_onboarding RPC with clean input parameters.
   */
  async completeOnboarding(payload: CompleteOnboardingPayload): Promise<void> {
    try {
      const rpcArgs: Record<string, any> = {
        p_display_name: payload.displayName,
        p_country_code: payload.countryCode,
        p_native_language: payload.nativeLanguage,
        p_english_level: payload.englishLevel,
        p_goal_ids: payload.goalIds,
        p_interest_ids: payload.interestIds,
      };

      if (payload.avatarUrl) {
        rpcArgs.p_avatar_url = payload.avatarUrl;
      }

      const { error } = await supabase.rpc('complete_my_onboarding', rpcArgs as any);

      if (error) {
        throw error;
      }
    } catch (error) {
      throw normalizeOnboardingError(error);
    }
  },
};
