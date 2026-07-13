import { z } from 'zod';

export const sendOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address')
    .transform((val) => val.toLowerCase()),
});

export type SendOtpFormValues = z.infer<typeof sendOtpSchema>;

export const verifyOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address')
    .transform((val) => val.toLowerCase()),
  token: z
    .string()
    .trim()
    .min(1, 'Verification code is required')
    .regex(/^\d{6}$/, 'Please enter the 6-digit verification code'),
});

export type VerifyOtpFormValues = z.infer<typeof verifyOtpSchema>;
