import { useState } from 'react';
import { View, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { Button } from '@/ui/button';
import { TextInput } from '@/ui/text-input';
import { LoadingIndicator } from '@/ui/loading-indicator';
import { InlineMessage } from '@/ui/inline-message';
import { theme } from '@/constants/theme';
import { useSessionSummary } from '../hooks/use-session-summary';
import { useSubmitFeedback } from '../hooks/use-submit-feedback';
import { SessionSummaryCard } from '../components/session-summary-card';
import { FeedbackChoice } from '../components/feedback-choice';
import { StarRating } from '../components/star-rating';
import { SubmitFeedbackPayload } from '../types/feedback.types';

interface SessionSummaryScreenProps {
  sessionId: string;
}

export function SessionSummaryScreen({ sessionId }: SessionSummaryScreenProps) {
  const router = useRouter();
  const { data: summary, isLoading, error: summaryError } = useSessionSummary(sessionId);
  const {
    mutate: submitFeedback,
    isPending: isSubmitting,
    error: submitError,
  } = useSubmitFeedback(sessionId);

  const [wasHelpful, setWasHelpful] = useState<boolean>();
  const [practiceAgain, setPracticeAgain] = useState<boolean>();
  const [rating, setRating] = useState<number | null>(null);
  const [technicalIssue, setTechnicalIssue] = useState<boolean>(false);
  const [comment, setComment] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  const goHome = () => {
    router.replace('/');
  };

  const handleSkip = () => {
    goHome();
  };

  const handleSubmit = () => {
    setValidationError('');

    if (wasHelpful === undefined || practiceAgain === undefined) {
      setValidationError('Please answer the required Yes/No questions.');
      return;
    }

    if (comment.length > 500) {
      setValidationError('Comment must not exceed 500 characters.');
      return;
    }

    const payload: SubmitFeedbackPayload = {
      sessionId,
      wasHelpful,
      practiceAgain,
      rating,
      technicalIssue,
      comment: comment.trim() || null,
    };

    submitFeedback(payload, {
      onSuccess: () => {
        // Optimistic UI handled by invalidateQueries in the hook
        // We'll let the summary query re-render the view
      },
    });
  };

  if (isLoading) {
    return (
      <Screen>
        <LoadingIndicator message="Loading session summary..." />
      </Screen>
    );
  }

  if (summaryError || !summary) {
    return (
      <Screen>
        <View style={styles.errorContainer}>
          <InlineMessage
            type="error"
            message={summaryError?.message || 'Session is active, waiting, or not found.'}
          />
          <Button
            title="Return Home"
            onPress={goHome}
            variant="primary"
            style={styles.returnButton}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex1}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <SessionSummaryCard summary={summary} />

          {summary.currentUserFeedbackSubmitted ? (
            <View style={styles.submittedContainer}>
              <InlineMessage
                type="success"
                message="Your feedback has been submitted. Thank you!"
              />
              <Button
                title="Return Home"
                onPress={goHome}
                variant="primary"
                style={styles.returnButton}
              />
            </View>
          ) : (
            <View style={styles.formContainer}>
              <FeedbackChoice
                label="Was this conversation helpful?"
                value={wasHelpful}
                onChange={setWasHelpful}
                error={validationError && wasHelpful === undefined ? 'Required' : undefined}
              />

              <FeedbackChoice
                label="Would you practice with this person again?"
                value={practiceAgain}
                onChange={setPracticeAgain}
                error={validationError && practiceAgain === undefined ? 'Required' : undefined}
              />

              <StarRating
                label="How would you rate the conversation? (Optional)"
                value={rating}
                onChange={setRating}
              />

              <FeedbackChoice
                label="Did you experience a technical issue?"
                value={technicalIssue}
                onChange={setTechnicalIssue}
              />

              <View style={styles.commentContainer}>
                <TextInput
                  label="Additional comments (Optional)"
                  placeholder="Share any other feedback..."
                  value={comment}
                  onChangeText={setComment}
                  multiline
                  numberOfLines={4}
                  maxLength={500}
                  error={comment.length > 500 ? 'Exceeds 500 characters' : undefined}
                />
              </View>

              {submitError && <InlineMessage type="error" message={submitError.message} />}

              {validationError ? <InlineMessage type="error" message={validationError} /> : null}

              <View style={styles.actions}>
                <Button
                  title={isSubmitting ? 'Submitting...' : 'Submit Feedback'}
                  onPress={handleSubmit}
                  variant="primary"
                  disabled={isSubmitting}
                />
                <Button
                  title="Skip for now"
                  onPress={handleSkip}
                  variant="outline"
                  disabled={isSubmitting}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing.md,
    flexGrow: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: theme.spacing.xl,
  },
  submittedContainer: {
    padding: theme.spacing.lg,
    alignItems: 'center',
  },
  returnButton: {
    marginTop: theme.spacing.xl,
    width: '100%',
  },
  formContainer: {
    gap: theme.spacing.lg,
  },
  commentContainer: {
    marginBottom: theme.spacing.md,
  },
  actions: {
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
});
