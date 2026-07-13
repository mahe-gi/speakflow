-- Migration: 20260713000002_create_profiles_and_taxonomy.sql
-- Description: Create profiles table, learning_goals, interests, junction tables, updated_at trigger, auth bootstrap trigger, and secure profile update RPC.

-- 1. Profiles Table
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NULL,
  avatar_url TEXT NULL,
  country_code TEXT NULL,
  native_language TEXT NULL,
  english_level TEXT NULL,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  availability_status TEXT NOT NULL DEFAULT 'unavailable',
  account_status TEXT NOT NULL DEFAULT 'active',
  suspended_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_english_level_check CHECK (english_level IS NULL OR english_level IN ('beginner', 'intermediate', 'advanced')),
  CONSTRAINT profiles_availability_status_check CHECK (availability_status IN ('available', 'busy', 'in_session', 'unavailable')),
  CONSTRAINT profiles_account_status_check CHECK (account_status IN ('active', 'restricted', 'suspended', 'deleted'))
);

-- Attach updated_at trigger to profiles
CREATE OR REPLACE TRIGGER set_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- Attach auth bootstrap trigger to auth.users
CREATE OR REPLACE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- 2. Learning Goals Lookup Table
CREATE TABLE public.learning_goals (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Interests Lookup Table
CREATE TABLE public.interests (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. User Goals Junction Table
CREATE TABLE public.user_goals (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  goal_id TEXT NOT NULL REFERENCES public.learning_goals(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, goal_id)
);

-- 5. User Interests Junction Table
CREATE TABLE public.user_interests (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  interest_id TEXT NOT NULL REFERENCES public.interests(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, interest_id)
);

-- 6. Secure RPC for Profile Updates
-- Prevents direct manipulation of account_status, suspended_at, id, or created_at.
CREATE OR REPLACE FUNCTION public.update_my_profile(
  p_display_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL,
  p_country_code TEXT DEFAULT NULL,
  p_native_language TEXT DEFAULT NULL,
  p_english_level TEXT DEFAULT NULL,
  p_onboarding_completed BOOLEAN DEFAULT NULL,
  p_availability_status TEXT DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_english_level IS NOT NULL AND p_english_level NOT IN ('beginner', 'intermediate', 'advanced') THEN
    RAISE EXCEPTION 'Invalid english_level value: %', p_english_level;
  END IF;

  IF p_availability_status IS NOT NULL AND p_availability_status NOT IN ('available', 'busy', 'in_session', 'unavailable') THEN
    RAISE EXCEPTION 'Invalid availability_status value: %', p_availability_status;
  END IF;

  UPDATE public.profiles
  SET
    display_name = COALESCE(p_display_name, display_name),
    avatar_url = COALESCE(p_avatar_url, avatar_url),
    country_code = COALESCE(p_country_code, country_code),
    native_language = COALESCE(p_native_language, native_language),
    english_level = COALESCE(p_english_level, english_level),
    onboarding_completed = COALESCE(p_onboarding_completed, onboarding_completed),
    availability_status = COALESCE(p_availability_status, availability_status),
    updated_at = NOW()
  WHERE id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_my_profile(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_profile(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT) TO authenticated;
