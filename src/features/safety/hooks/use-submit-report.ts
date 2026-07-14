import { useMutation } from '@tanstack/react-query';
import { SafetyService } from '../services/safety.service';
import { SubmitReportPayload } from '../types/safety.types';

export function useSubmitReport() {
  return useMutation({
    mutationFn: (payload: SubmitReportPayload) => SafetyService.submitUserReport(payload),
  });
}
