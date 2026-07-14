import { Database } from '@/types/database.types';

export type PracticePartner = Omit<
  Database['public']['CompositeTypes']['practice_partner_result'],
  'relationship_id'
> & {
  relationship_id: string;
};

export interface RemovePartnerPayload {
  relationshipId: string;
}

export interface RequestPartnerSessionPayload {
  relationshipId: string;
}
