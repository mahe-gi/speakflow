import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { theme } from '@/constants/theme';
import { verifyOtpSchema, type VerifyOtpFormValues } from '../schemas/auth.schema';
import { useVerifyOtp } from '../hooks/use-verify-otp';
import { useSendOtp } from '../hooks/use-send-otp';
import { OtpField, AuthSubmitButton } from '../components';

export function VerifyOtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const email = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';

  const { verifyOtp, isPending: isVerifying, error: verifyError } = useVerifyOtp();
  const { sendOtp, isPending: isResending, cooldownSeconds, canResend } = useSendOtp();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<VerifyOtpFormValues>({
    resolver: zodResolver(verifyOtpSchema),
    defaultValues: {
      email,
      token: '',
    },
  });

  const onSubmit = async (values: VerifyOtpFormValues) => {
    try {
      await verifyOtp({ email: values.email, token: values.token });
      // Session creation triggers AuthProvider listener -> route guard redirects automatically
    } catch {
      // Error is caught and normalized inside useVerifyOtp state
    }
  };

  const handleResend = async () => {
    if (!email || !canResend) {
      return;
    }
    try {
      await sendOtp({ email });
    } catch {
      // Error handled by useSendOtp state
    }
  };

  if (!email) {
    return (
      <Screen preset="fixed">
        <View style={styles.container}>
          <Text style={styles.title}>Missing Email Context</Text>
          <Text style={styles.subtitle}>
            Please return to the sign-in screen and enter your email address.
          </Text>
          <AuthSubmitButton
            label="Return to Sign In"
            onPress={() => router.replace('/(auth)/sign-in')}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen preset="scroll">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Check your email</Text>
          <Text style={styles.subtitle}>
            We sent a 6-digit verification code to <Text style={styles.emailText}>{email}</Text>
          </Text>
        </View>

        {verifyError ? <InlineMessage message={verifyError.message} type="error" /> : null}

        <View style={styles.form}>
          <Controller
            control={control}
            name="token"
            render={({ field: { onChange, onBlur, value } }) => (
              <OtpField
                label="Verification Code"
                placeholder="123456"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.token?.message}
                editable={!isVerifying}
              />
            )}
          />

          <AuthSubmitButton
            label="Verify & Sign In"
            onPress={handleSubmit(onSubmit)}
            loading={isVerifying}
            disabled={isVerifying}
          />
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.resendButton}
            onPress={handleResend}
            disabled={!canResend || isResending}
            accessibilityRole="button"
            accessibilityLabel={
              canResend ? 'Resend verification code' : `Resend code in ${cooldownSeconds} seconds`
            }
          >
            <Text style={[styles.resendText, (!canResend || isResending) && styles.disabledText]}>
              {isResending
                ? 'Sending...'
                : canResend
                  ? 'Resend code'
                  : `Resend code in ${cooldownSeconds}s`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.changeEmailButton}
            onPress={() => router.replace('/(auth)/sign-in')}
            disabled={isVerifying}
            accessibilityRole="button"
            accessibilityLabel="Use a different email address"
          >
            <Text style={styles.changeEmailText}>Use a different email address</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl,
  },
  header: {
    marginBottom: theme.spacing.xl,
  },
  title: {
    fontSize: theme.typography.size.xl,
    fontWeight: '700',
    color: theme.colors.primary,
    marginBottom: theme.spacing.sm,
  },
  subtitle: {
    fontSize: theme.typography.size.base,
    color: theme.colors.textSecondary,
    lineHeight: 22,
  },
  emailText: {
    fontWeight: '700',
    color: theme.colors.text,
  },
  form: {
    marginBottom: theme.spacing.xl,
  },
  actions: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  resendButton: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  resendText: {
    fontSize: theme.typography.size.base,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  disabledText: {
    color: theme.colors.textSecondary,
  },
  changeEmailButton: {
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  changeEmailText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
