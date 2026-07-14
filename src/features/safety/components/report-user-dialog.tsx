import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/ui/button';
import { InlineMessage } from '@/ui/inline-message';
import { reportSchema, ReportFormData } from '../schemas/report.schema';
import { useSubmitReport } from '../hooks/use-submit-report';
import { mapError } from '@/utils/error-mapper';

interface ReportUserDialogProps {
  visible: boolean;
  onClose: () => void;
  reportedUserId: string;
  sessionId?: string;
  onReportSubmitted: () => void;
}

const REPORT_REASONS = [
  { value: 'harassment', label: 'Harassment or Bullying' },
  { value: 'inappropriate_language', label: 'Inappropriate Language' },
  { value: 'sexual_content', label: 'Sexual Content' },
  { value: 'hate_or_discrimination', label: 'Hate Speech or Discrimination' },
  { value: 'spam_or_scam', label: 'Spam or Scam' },
  { value: 'fake_profile', label: 'Fake Profile' },
  { value: 'underage_concern', label: 'Underage User' },
  { value: 'unsafe_behavior', label: 'Unsafe Behavior' },
  { value: 'other', label: 'Other' },
];

export function ReportUserDialog({
  visible,
  onClose,
  reportedUserId,
  sessionId,
  onReportSubmitted,
}: ReportUserDialogProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const submitReport = useSubmitReport();

  const {
    control,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ReportFormData>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      details: '',
    },
  });

  const selectedReason = useWatch({
    control,
    name: 'reason',
  });

  const onSubmit = async (data: ReportFormData) => {
    setSubmitError(null);
    try {
      await submitReport.mutateAsync({
        reportedUserId,
        sessionId: sessionId || null,
        reason: data.reason,
        details: data.details || null,
      });
      setSuccess(true);
    } catch (err: any) {
      setSubmitError(mapError(err).message);
    }
  };

  const handleClose = () => {
    reset();
    setSuccess(false);
    setSubmitError(null);
    onClose();
  };

  const handleFinish = () => {
    handleClose();
    onReportSubmitted();
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {success ? (
            <View style={styles.successContainer}>
              <Text style={styles.successTitle}>Report Submitted</Text>
              <Text style={styles.successText}>
                Thank you for keeping SpeakFlow safe. The user will not be notified that you
                reported them.
              </Text>
              <Button title="Done" onPress={handleFinish} variant="primary" />
            </View>
          ) : (
            <>
              <Text style={styles.title}>Report User</Text>

              <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>Why are you reporting this user?</Text>

                <Controller
                  control={control}
                  name="reason"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.reasonsContainer}>
                      {REPORT_REASONS.map((reason) => (
                        <TouchableOpacity
                          key={reason.value}
                          style={[
                            styles.reasonChip,
                            value === reason.value && styles.reasonChipSelected,
                          ]}
                          onPress={() => onChange(reason.value)}
                        >
                          <Text
                            style={[
                              styles.reasonText,
                              value === reason.value && styles.reasonTextSelected,
                            ]}
                          >
                            {reason.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                />
                {errors.reason && (
                  <InlineMessage type="error" message={errors.reason.message || ''} />
                )}

                {selectedReason && (
                  <View style={styles.detailsContainer}>
                    <Text style={styles.label}>
                      Details {selectedReason === 'other' ? '(Required)' : '(Optional)'}
                    </Text>
                    <Controller
                      control={control}
                      name="details"
                      render={({ field: { onChange, onBlur, value } }) => (
                        <TextInput
                          style={[styles.textArea, errors.details && styles.inputError]}
                          placeholder="Please provide any additional context..."
                          placeholderTextColor="#888"
                          multiline
                          numberOfLines={4}
                          maxLength={1000}
                          value={value || ''}
                          onChangeText={onChange}
                          onBlur={onBlur}
                          editable={!submitReport.isPending}
                        />
                      )}
                    />
                    {errors.details && (
                      <InlineMessage type="error" message={errors.details.message || ''} />
                    )}
                  </View>
                )}

                {submitError && <InlineMessage type="error" message={submitError} />}
              </ScrollView>

              <View style={styles.footer}>
                <Button
                  title="Cancel"
                  onPress={handleClose}
                  variant="outline"
                  disabled={submitReport.isPending}
                  style={styles.footerBtn}
                />
                <Button
                  title={submitReport.isPending ? 'Submitting...' : 'Submit Report'}
                  onPress={handleSubmit(onSubmit)}
                  variant="secondary"
                  disabled={submitReport.isPending || !selectedReason}
                  style={styles.footerBtn}
                />
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: '#1E1E1E',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '90%',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 20,
    textAlign: 'center',
  },
  scrollContent: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    color: '#E0E0E0',
    fontWeight: '600',
    marginBottom: 12,
  },
  reasonsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  reasonChip: {
    backgroundColor: '#333',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#444',
  },
  reasonChipSelected: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: '#EF4444',
  },
  reasonText: {
    color: '#CCC',
    fontSize: 14,
  },
  reasonTextSelected: {
    color: '#EF4444',
    fontWeight: 'bold',
  },
  detailsContainer: {
    marginBottom: 20,
  },
  textArea: {
    backgroundColor: '#121212',
    color: '#FFF',
    borderRadius: 12,
    padding: 16,
    minHeight: 120,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#333',
    fontSize: 15,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
  },
  footerBtn: {
    flex: 1,
  },
  successContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  successTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#10B981',
    marginBottom: 16,
  },
  successText: {
    fontSize: 16,
    color: '#CCC',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
});
