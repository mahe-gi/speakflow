import { supabase } from '@/services/supabase/client';
import {
  PracticePartner,
  RemovePartnerPayload,
  RequestPartnerSessionPayload,
} from '../types/partners.types';
import { Database } from '@/types/database.types';

type MatchRequest = Database['public']['Tables']['match_requests']['Row'];

export class PartnersService {
  static async getPracticePartners(): Promise<PracticePartner[]> {
    const { data, error } = await supabase.rpc('get_my_practice_partners');

    if (error) {
      throw new Error(error.message);
    }

    return (data || []) as PracticePartner[];
  }

  static async removePracticePartner({ relationshipId }: RemovePartnerPayload): Promise<void> {
    const { error } = await supabase.rpc('remove_my_practice_partner', {
      p_relationship_id: relationshipId,
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  static async requestPartnerSession({
    relationshipId,
  }: RequestPartnerSessionPayload): Promise<MatchRequest> {
    const { data, error } = await supabase.rpc('request_practice_partner_match', {
      p_relationship_id: relationshipId,
    });

    if (error) {
      throw new Error(error.message);
    }

    return data;
  }
}
