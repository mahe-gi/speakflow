-- SpeakFlow Seed Data
-- Description: Initial lookup data for learning_goals and interests.
-- All inserts are idempotent using ON CONFLICT (id) DO UPDATE.

-- 1. Learning Goals Taxonomy
INSERT INTO public.learning_goals (id, label, is_active, sort_order)
VALUES
  ('daily_conversation', 'Daily Conversation', true, 10),
  ('job_interview', 'Job Interview Prep', true, 20),
  ('workplace_communication', 'Workplace Communication', true, 30),
  ('confidence', 'Building Confidence', true, 40),
  ('study_abroad', 'Study Abroad & Travel', true, 50)
ON CONFLICT (id) DO UPDATE
SET
  label = EXCLUDED.label,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order;

-- 2. Interests Taxonomy
INSERT INTO public.interests (id, label, is_active, sort_order)
VALUES
  ('technology', 'Technology & Startups', true, 10),
  ('movies', 'Movies & TV Series', true, 20),
  ('travel', 'Travel & Cultures', true, 30),
  ('sports', 'Sports & Fitness', true, 40),
  ('music', 'Music & Concerts', true, 50),
  ('books', 'Books & Literature', true, 60),
  ('business', 'Business & Finance', true, 70),
  ('daily_life', 'Daily Life & Hobbies', true, 80)
ON CONFLICT (id) DO UPDATE
SET
  label = EXCLUDED.label,
  is_active = EXCLUDED.is_active,
  sort_order = EXCLUDED.sort_order;
