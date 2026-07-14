-- Migration: 20260713000010_create_onboarding_and_storage.sql
-- Description: Create storage bucket and RLS policies for avatars, and complete_my_onboarding RPC.

-- 1. Create avatars storage bucket if it does not exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  5242880, -- 5 MiB in bytes
  ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Create Storage RLS Policies for avatars bucket
-- Note: RLS is already enabled on storage.objects by Supabase storage service

-- Drop existing policies if re-running or migrating
DROP POLICY IF EXISTS "Avatar files are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload avatars to their own folder" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update their own avatar files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete their own avatar files" ON storage.objects;

-- Policy 1: Anyone can read public avatars
CREATE POLICY "Avatar files are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'avatars');

-- Policy 2: Authenticated users can insert objects only inside auth.uid()/ folder
CREATE POLICY "Authenticated users can upload avatars to their own folder"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Policy 3: Authenticated users can update objects inside auth.uid()/ folder
CREATE POLICY "Authenticated users can update their own avatar files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Policy 4: Authenticated users can delete objects inside auth.uid()/ folder
CREATE POLICY "Authenticated users can delete their own avatar files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- 3. Privileged RPC: complete_my_onboarding
CREATE OR REPLACE FUNCTION public.complete_my_onboarding(
  p_display_name TEXT,
  p_country_code TEXT,
  p_native_language TEXT,
  p_english_level TEXT,
  p_avatar_url TEXT DEFAULT NULL,
  p_goal_ids TEXT[] DEFAULT '{}',
  p_interest_ids TEXT[] DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_clean_display_name TEXT;
  v_clean_country_code TEXT;
  v_clean_native_language TEXT;
  v_clean_english_level TEXT;
  v_clean_avatar_url TEXT;
  v_goals_count INTEGER;
  v_interests_count INTEGER;
  v_distinct_goals_count INTEGER;
  v_distinct_interests_count INTEGER;
  v_goal_id TEXT;
  v_interest_id TEXT;
BEGIN
  -- 1. Ensure authenticated caller
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.';
  END IF;

  -- 2. Clean inputs
  v_clean_display_name := trim(p_display_name);
  v_clean_country_code := trim(p_country_code);
  v_clean_native_language := trim(p_native_language);
  v_clean_english_level := lower(trim(p_english_level));
  v_clean_avatar_url := NULLIF(trim(COALESCE(p_avatar_url, '')), '');

  -- 3. Validate display name (2-40 characters)
  IF v_clean_display_name IS NULL OR char_length(v_clean_display_name) < 2 OR char_length(v_clean_display_name) > 40 THEN
    RAISE EXCEPTION 'Display name must be between 2 and 40 characters.';
  END IF;

  -- 4. Validate country code / country name (2-50 characters)
  IF v_clean_country_code IS NULL OR char_length(v_clean_country_code) < 2 OR char_length(v_clean_country_code) > 50 THEN
    RAISE EXCEPTION 'Country selection must be between 2 and 50 characters.';
  END IF;

  -- 5. Validate native language (2-50 characters)
  IF v_clean_native_language IS NULL OR char_length(v_clean_native_language) < 2 OR char_length(v_clean_native_language) > 50 THEN
    RAISE EXCEPTION 'Native language selection is required.';
  END IF;

  -- 6. Validate english level
  IF v_clean_english_level NOT IN ('beginner', 'intermediate', 'advanced') THEN
    RAISE EXCEPTION 'English level must be beginner, intermediate, or advanced.';
  END IF;

  -- 7. Validate goal selections (1 to 3 active goals)
  v_goals_count := COALESCE(array_length(p_goal_ids, 1), 0);
  IF v_goals_count < 1 OR v_goals_count > 3 THEN
    RAISE EXCEPTION 'You must select between 1 and 3 learning goals.';
  END IF;

  -- Check distinct goals and active status
  SELECT count(DISTINCT g.id) INTO v_distinct_goals_count
  FROM unnest(p_goal_ids) AS u(id)
  JOIN public.learning_goals g ON g.id = u.id AND g.is_active = true;

  IF v_distinct_goals_count <> v_goals_count THEN
    RAISE EXCEPTION 'Invalid or inactive learning goal IDs specified.';
  END IF;

  -- 8. Validate interest selections (2 to 5 active interests)
  v_interests_count := COALESCE(array_length(p_interest_ids, 1), 0);
  IF v_interests_count < 2 OR v_interests_count > 5 THEN
    RAISE EXCEPTION 'You must select between 2 and 5 topics of interest.';
  END IF;

  -- Check distinct interests and active status
  SELECT count(DISTINCT i.id) INTO v_distinct_interests_count
  FROM unnest(p_interest_ids) AS u(id)
  JOIN public.interests i ON i.id = u.id AND i.is_active = true;

  IF v_distinct_interests_count <> v_interests_count THEN
    RAISE EXCEPTION 'Invalid or inactive interest IDs specified.';
  END IF;

  -- 9. Atomic updates across profiles, user_goals, and user_interests
  UPDATE public.profiles
  SET
    display_name = v_clean_display_name,
    country_code = v_clean_country_code,
    native_language = v_clean_native_language,
    english_level = v_clean_english_level,
    avatar_url = v_clean_avatar_url,
    onboarding_completed = true,
    availability_status = 'unavailable',
    updated_at = NOW()
  WHERE id = v_user_id;

  -- Replace user_goals
  DELETE FROM public.user_goals WHERE user_id = v_user_id;
  FOREACH v_goal_id IN ARRAY p_goal_ids LOOP
    INSERT INTO public.user_goals (user_id, goal_id)
    VALUES (v_user_id, v_goal_id)
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- Replace user_interests
  DELETE FROM public.user_interests WHERE user_id = v_user_id;
  FOREACH v_interest_id IN ARRAY p_interest_ids LOOP
    INSERT INTO public.user_interests (user_id, interest_id)
    VALUES (v_user_id, v_interest_id)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$;

-- 4. Revoke and Grant execution permissions for complete_my_onboarding
REVOKE ALL ON FUNCTION public.complete_my_onboarding(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_my_onboarding(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[], TEXT[]) TO authenticated;
