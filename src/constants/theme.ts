export const theme = {
  colors: {
    primary: '#2563EB',
    background: '#FFFFFF',
    surface: '#F9FAFB',
    text: '#1F2937',
    textSecondary: '#6B7280',
    border: '#E5E7EB',
    success: '#10B981',
    error: '#EF4444',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },
  radius: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16,
    full: 9999,
  },
  typography: {
    size: {
      sm: 12,
      base: 16,
      md: 16,
      lg: 20,
      xl: 24,
    },
    fontSize: {
      xs: 12,
      sm: 14,
      base: 16,
      md: 16,
      lg: 20,
      xl: 24,
    },
    fontWeight: {
      normal: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
    },
  },
};

export const { colors, spacing, radius, typography } = theme;
export const borderRadius = theme.radius;
