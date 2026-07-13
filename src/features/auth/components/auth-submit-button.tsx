import React from 'react';
import { Button, type ButtonProps } from '@/ui/button';

export interface AuthSubmitButtonProps extends Omit<ButtonProps, 'variant'> {
  label: string;
}

/**
 * Standardized primary submit button used across sign-in and verification screens.
 */
export const AuthSubmitButton: React.FC<AuthSubmitButtonProps> = ({
  label,
  loading = false,
  disabled = false,
  onPress,
  ...rest
}) => {
  return (
    <Button
      label={label}
      variant="primary"
      loading={loading}
      disabled={disabled}
      onPress={onPress}
      {...rest}
    />
  );
};
