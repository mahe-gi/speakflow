import React, { forwardRef } from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { TextInput, type TextInputProps } from '@/ui/text-input';

export interface OtpFieldProps extends Omit<
  TextInputProps,
  'keyboardType' | 'maxLength' | 'autoCapitalize'
> {
  label?: string | undefined;
}

/**
 * Focused OTP numeric input pre-configured with number-pad keyboard and 6-character limit.
 */
export const OtpField = forwardRef<RNTextInput, OtpFieldProps>(
  ({ label = '6-digit verification code', placeholder = '123456', ...rest }, ref) => {
    return (
      <TextInput
        ref={ref}
        label={label}
        placeholder={placeholder}
        keyboardType="number-pad"
        maxLength={6}
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        {...rest}
      />
    );
  },
);

OtpField.displayName = 'OtpField';
