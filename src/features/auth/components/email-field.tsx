import React, { forwardRef } from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { TextInput, type TextInputProps } from '@/ui/text-input';

export interface EmailFieldProps extends Omit<
  TextInputProps,
  'keyboardType' | 'autoCapitalize' | 'autoCorrect'
> {
  label?: string | undefined;
}

/**
 * Focused email input field pre-configured with email keyboard attributes and auto-correction disabled.
 */
export const EmailField = forwardRef<RNTextInput, EmailFieldProps>(
  ({ label = 'Email address', placeholder = 'name@example.com', ...rest }, ref) => {
    return (
      <TextInput
        ref={ref}
        label={label}
        placeholder={placeholder}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        textContentType="emailAddress"
        {...rest}
      />
    );
  },
);

EmailField.displayName = 'EmailField';
