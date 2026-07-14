export const ONBOARDING_STEPS = [
  { id: 'profile', title: 'Basic Profile', route: '/(onboarding)/profile', stepIndex: 1 },
  { id: 'language', title: 'Native Language', route: '/(onboarding)/language', stepIndex: 2 },
  { id: 'level', title: 'English Proficiency', route: '/(onboarding)/level', stepIndex: 3 },
  { id: 'goals', title: 'Learning Goals', route: '/(onboarding)/goals', stepIndex: 4 },
  { id: 'interests', title: 'Topics of Interest', route: '/(onboarding)/interests', stepIndex: 5 },
  { id: 'photo', title: 'Profile Photo', route: '/(onboarding)/photo', stepIndex: 6 },
  { id: 'review', title: 'Review & Confirm', route: '/(onboarding)/review', stepIndex: 7 },
] as const;

export const TOTAL_ONBOARDING_STEPS = ONBOARDING_STEPS.length;
