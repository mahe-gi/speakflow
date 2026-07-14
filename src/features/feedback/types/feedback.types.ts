export interface SessionSummary {
  sessionId: string;
  sessionStatus: string;
  actualDurationSeconds: number;
  startedAt: string | null;
  endedAt: string | null;
  partnerDisplayName: string | null;
  partnerAvatarUrl: string | null;
  partnerEnglishLevel: string | null;
  partnerId: string | null;
  currentUserFeedbackSubmitted: boolean;
}

export interface SubmitFeedbackPayload {
  sessionId: string;
  wasHelpful: boolean;
  practiceAgain: boolean;
  rating?: number | null;
  technicalIssue?: boolean;
  comment?: string | null;
}
