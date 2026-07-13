import React from 'react';
import { QueryProvider } from './query-provider';
import { AuthProvider } from './auth-provider';

export interface AppProvidersProps {
  children: React.ReactNode;
}

/**
 * Top-level provider composition wrapping the application tree in Query and Auth contexts.
 */
export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
  return (
    <QueryProvider>
      <AuthProvider>{children}</AuthProvider>
    </QueryProvider>
  );
};
