import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Screen } from '@/ui/screen';
import { InlineMessage } from '@/ui/inline-message';
import { theme } from '@/constants/theme';
import { APP_CONFIG } from '@/constants/app';
import { sendOtpSchema, type SendOtpFormValues } from '../schemas/auth.schema';
import { useSendOtp } from '../hooks/use-send-otp';
import { EmailField, AuthSubmitButton } from '../components';

export function SignInScreen() {
  const router = useRouter();
  const { sendOtp, isPending, error } = useSendOtp();

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SendOtpFormValues>({
    resolver: zodResolver(sendOtpSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (values: SendOtpFormValues) => {
    try {
      await sendOtp({ email: values.email });
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: values.email },
      });
    } catch {
      // Error is caught and normalized inside useSendOtp state
    }
  };

  return (
    <Screen preset="scroll">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{APP_CONFIG.appName}</Text>
          <Text style={styles.subtitle}>
            Enter your email to receive a secure 6-digit verification code.
          </Text>
        </View>

        {error ? <InlineMessage message={error.message} type="error" /> : null}

        <View style={styles.form}>
          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <EmailField
                label="Email address"
                placeholder="name@example.com"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.email?.message}
                editable={!isPending}
              />
            )}
          />

          <AuthSubmitButton
            label="Continue with Email"
            onPress={handleSubmit(onSubmit)}
            loading={isPending}
            disabled={isPending}
          />
        </View>

        <Text style={styles.termsText}>
          By continuing, you agree to SpeakFlow&apos;s Terms of Service and Privacy Policy.
        </Text>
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
  form: {
    marginBottom: theme.spacing.xl,
  },
  termsText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
});
