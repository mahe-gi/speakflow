-- Migration: 20260713000001_create_common_functions.sql
-- Description: Create reusable updated_at trigger function and safe auth.users bootstrap function.

-- 1. Reusable trigger function to update updated_at timestamp on record mutation
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Auth user bootstrap function
-- Executes with SECURITY DEFINER to insert a minimal linked profile on auth.users creation.
-- Sets a strict search_path and permits nullable fields until onboarding completion without trusting arbitrary metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    display_name,
    avatar_url,
    country_code,
    native_language,
    english_level,
    onboarding_completed,
    availability_status,
    account_status
  )
  VALUES (
    NEW.id,
    NULL,
    NULL,
    NULL,
    NULL,
    NULL,
    false,
    'unavailable',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
