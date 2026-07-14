export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
        };
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'blocks_blocked_id_fkey';
            columns: ['blocked_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'blocks_blocker_id_fkey';
            columns: ['blocker_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      interests: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          label: string;
          sort_order: number;
        };
        Insert: {
          created_at?: string;
          id: string;
          is_active?: boolean;
          label: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      learning_goals: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          label: string;
          sort_order: number;
        };
        Insert: {
          created_at?: string;
          id: string;
          is_active?: boolean;
          label: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      livekit_webhook_events: {
        Row: {
          created_at: string;
          event_type: string;
          id: string;
          occurred_at: string;
          participant_identity: string | null;
          payload: Json | null;
          processed_at: string | null;
          processing_error: string | null;
          provider_event_id: string;
          room_name: string;
        };
        Insert: {
          created_at?: string;
          event_type: string;
          id?: string;
          occurred_at: string;
          participant_identity?: string | null;
          payload?: Json | null;
          processed_at?: string | null;
          processing_error?: string | null;
          provider_event_id: string;
          room_name: string;
        };
        Update: {
          created_at?: string;
          event_type?: string;
          id?: string;
          occurred_at?: string;
          participant_identity?: string | null;
          payload?: Json | null;
          processed_at?: string | null;
          processing_error?: string | null;
          provider_event_id?: string;
          room_name?: string;
        };
        Relationships: [];
      };
      match_requests: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          requester_id: string;
          responded_at: string | null;
          status: string;
          target_id: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          requester_id: string;
          responded_at?: string | null;
          status?: string;
          target_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          requester_id?: string;
          responded_at?: string | null;
          status?: string;
          target_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'match_requests_requester_id_fkey';
            columns: ['requester_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'match_requests_target_id_fkey';
            columns: ['target_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      moderation_actions: {
        Row: {
          action_type: string;
          actor_user_id: string | null;
          created_at: string;
          expires_at: string | null;
          id: string;
          reason: string;
          report_id: string | null;
          target_user_id: string;
        };
        Insert: {
          action_type: string;
          actor_user_id?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          reason: string;
          report_id?: string | null;
          target_user_id: string;
        };
        Update: {
          action_type?: string;
          actor_user_id?: string | null;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          reason?: string;
          report_id?: string | null;
          target_user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'moderation_actions_actor_user_id_fkey';
            columns: ['actor_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'moderation_actions_report_id_fkey';
            columns: ['report_id'];
            isOneToOne: false;
            referencedRelation: 'reports';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'moderation_actions_target_user_id_fkey';
            columns: ['target_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          data: Json;
          deduplication_key: string | null;
          id: string;
          message: string;
          read_at: string | null;
          source_id: string | null;
          source_type: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          data?: Json;
          deduplication_key?: string | null;
          id?: string;
          message: string;
          read_at?: string | null;
          source_id?: string | null;
          source_type?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          data?: Json;
          deduplication_key?: string | null;
          id?: string;
          message?: string;
          read_at?: string | null;
          source_id?: string | null;
          source_type?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      practice_partners: {
        Row: {
          created_at: string;
          created_from_session_id: string | null;
          id: string;
          status: string;
          updated_at: string;
          user_high_id: string;
          user_low_id: string;
        };
        Insert: {
          created_at?: string;
          created_from_session_id?: string | null;
          id?: string;
          status?: string;
          updated_at?: string;
          user_high_id: string;
          user_low_id: string;
        };
        Update: {
          created_at?: string;
          created_from_session_id?: string | null;
          id?: string;
          status?: string;
          updated_at?: string;
          user_high_id?: string;
          user_low_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'practice_partners_created_from_session_id_fkey';
            columns: ['created_from_session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'practice_partners_user_high_id_fkey';
            columns: ['user_high_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'practice_partners_user_low_id_fkey';
            columns: ['user_low_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          account_status: string;
          availability_status: string;
          avatar_url: string | null;
          country_code: string | null;
          created_at: string;
          display_name: string | null;
          english_level: string | null;
          id: string;
          native_language: string | null;
          onboarding_completed: boolean;
          suspended_at: string | null;
          updated_at: string;
        };
        Insert: {
          account_status?: string;
          availability_status?: string;
          avatar_url?: string | null;
          country_code?: string | null;
          created_at?: string;
          display_name?: string | null;
          english_level?: string | null;
          id: string;
          native_language?: string | null;
          onboarding_completed?: boolean;
          suspended_at?: string | null;
          updated_at?: string;
        };
        Update: {
          account_status?: string;
          availability_status?: string;
          avatar_url?: string | null;
          country_code?: string | null;
          created_at?: string;
          display_name?: string | null;
          english_level?: string | null;
          id?: string;
          native_language?: string | null;
          onboarding_completed?: boolean;
          suspended_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          active: boolean;
          created_at: string;
          id: string;
          last_seen_at: string;
          platform: string;
          token: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          active?: boolean;
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform: string;
          token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform?: string;
          token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'push_tokens_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: string;
          reason: string;
          reported_id: string;
          reporter_id: string;
          resolution_note: string | null;
          reviewed_at: string | null;
          session_id: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason: string;
          reported_id: string;
          reporter_id: string;
          resolution_note?: string | null;
          reviewed_at?: string | null;
          session_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: string;
          reason?: string;
          reported_id?: string;
          reporter_id?: string;
          resolution_note?: string | null;
          reviewed_at?: string | null;
          session_id?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_reported_id_fkey';
            columns: ['reported_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reports_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      session_connection_intervals: {
        Row: {
          created_at: string;
          id: string;
          joined_at: string;
          left_at: string | null;
          session_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          session_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_connection_intervals_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_connection_intervals_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      session_feedback: {
        Row: {
          author_id: string;
          comment: string | null;
          created_at: string;
          id: string;
          partner_id: string;
          practice_again: boolean;
          rating: number | null;
          session_id: string;
          technical_issue: boolean;
          was_helpful: boolean;
        };
        Insert: {
          author_id: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          partner_id: string;
          practice_again: boolean;
          rating?: number | null;
          session_id: string;
          technical_issue?: boolean;
          was_helpful: boolean;
        };
        Update: {
          author_id?: string;
          comment?: string | null;
          created_at?: string;
          id?: string;
          partner_id?: string;
          practice_again?: boolean;
          rating?: number | null;
          session_id?: string;
          technical_issue?: boolean;
          was_helpful?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'session_feedback_author_id_fkey';
            columns: ['author_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_feedback_partner_id_fkey';
            columns: ['partner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_feedback_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
        ];
      };
      session_participants: {
        Row: {
          attendance_status: string;
          connected_seconds: number;
          created_at: string;
          disconnect_count: number;
          first_joined_at: string | null;
          last_left_at: string | null;
          role: string;
          session_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          attendance_status?: string;
          connected_seconds?: number;
          created_at?: string;
          disconnect_count?: number;
          first_joined_at?: string | null;
          last_left_at?: string | null;
          role?: string;
          session_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attendance_status?: string;
          connected_seconds?: number;
          created_at?: string;
          disconnect_count?: number;
          first_joined_at?: string | null;
          last_left_at?: string | null;
          role?: string;
          session_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'session_participants_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'sessions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'session_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      sessions: {
        Row: {
          activated_at: string | null;
          actual_duration_seconds: number;
          created_at: string;
          ended_at: string | null;
          id: string;
          livekit_room_name: string | null;
          match_request_id: string;
          scheduled_duration_seconds: number;
          status: string;
          updated_at: string;
        };
        Insert: {
          activated_at?: string | null;
          actual_duration_seconds?: number;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          livekit_room_name?: string | null;
          match_request_id: string;
          scheduled_duration_seconds?: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          activated_at?: string | null;
          actual_duration_seconds?: number;
          created_at?: string;
          ended_at?: string | null;
          id?: string;
          livekit_room_name?: string | null;
          match_request_id?: string;
          scheduled_duration_seconds?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sessions_match_request_id_fkey';
            columns: ['match_request_id'];
            isOneToOne: true;
            referencedRelation: 'match_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      user_goals: {
        Row: {
          created_at: string;
          goal_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          goal_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          goal_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_goals_goal_id_fkey';
            columns: ['goal_id'];
            isOneToOne: false;
            referencedRelation: 'learning_goals';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_goals_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_interests: {
        Row: {
          created_at: string;
          interest_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          interest_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          interest_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_interests_interest_id_fkey';
            columns: ['interest_id'];
            isOneToOne: false;
            referencedRelation: 'interests';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_interests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assign_livekit_room_name: {
        Args: { p_session_id: string };
        Returns: string;
      };
      block_user: { Args: { p_user_id: string }; Returns: undefined };
      check_realtime_publication: {
        Args: { p_table: string };
        Returns: boolean;
      };
      complete_my_onboarding: {
        Args: {
          p_avatar_url?: string;
          p_country_code: string;
          p_display_name: string;
          p_english_level: string;
          p_goal_ids?: string[];
          p_interest_ids?: string[];
          p_native_language: string;
        };
        Returns: undefined;
      };
      create_notification_internal: {
        Args: {
          p_data: Json;
          p_deduplication_key: string;
          p_message: string;
          p_source_id: string;
          p_source_type: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: string;
      };
      get_my_blocked_users: {
        Args: never;
        Returns: {
          avatar_url: string;
          blocked_at: string;
          blocked_user_id: string;
          display_name: string;
          english_level: string;
        }[];
      };
      get_my_notifications: {
        Args: { p_before?: string; p_limit?: number };
        Returns: {
          created_at: string;
          data: Json;
          id: string;
          message: string;
          read_at: string;
          source_id: string;
          source_type: string;
          title: string;
          type: string;
        }[];
      };
      get_my_practice_partners: {
        Args: never;
        Returns: Database['public']['CompositeTypes']['practice_partner_result'][];
        SetofOptions: {
          from: '*';
          to: 'practice_partner_result';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      get_my_session_summary: {
        Args: { p_session_id: string };
        Returns: Database['public']['CompositeTypes']['session_summary_result'];
        SetofOptions: {
          from: '*';
          to: 'session_summary_result';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      get_my_unread_notification_count: { Args: never; Returns: number };
      is_session_participant: {
        Args: { p_session_id: string };
        Returns: boolean;
      };
      mark_all_notifications_read: { Args: never; Returns: number };
      mark_notification_read: {
        Args: { p_notification_id: string };
        Returns: boolean;
      };
      process_livekit_webhook_event: {
        Args: {
          p_event_id: string;
          p_event_type: string;
          p_occurred_at?: string;
          p_participant_identity?: string;
          p_payload?: Json;
          p_room_name: string;
        };
        Returns: Json;
      };
      remove_my_practice_partner: {
        Args: { p_relationship_id: string };
        Returns: undefined;
      };
      request_my_match: { Args: never; Returns: Json };
      request_practice_partner_match: {
        Args: { p_relationship_id: string };
        Returns: {
          created_at: string;
          expires_at: string;
          id: string;
          requester_id: string;
          responded_at: string | null;
          status: string;
          target_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'match_requests';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      respond_to_match: {
        Args: { p_action: string; p_match_request_id: string };
        Returns: Json;
      };
      set_my_availability: { Args: { p_status: string }; Returns: string };
      submit_session_feedback: {
        Args: {
          p_comment?: string;
          p_practice_again: boolean;
          p_rating?: number;
          p_session_id: string;
          p_technical_issue?: boolean;
          p_was_helpful: boolean;
        };
        Returns: string;
      };
      submit_user_report: {
        Args: {
          p_details?: string;
          p_reason?: string;
          p_reported_user_id: string;
          p_session_id?: string;
        };
        Returns: Json;
      };
      unblock_user: { Args: { p_user_id: string }; Returns: undefined };
      update_my_profile: {
        Args: {
          p_availability_status?: string;
          p_avatar_url?: string;
          p_country_code?: string;
          p_display_name?: string;
          p_english_level?: string;
          p_native_language?: string;
          p_onboarding_completed?: boolean;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      practice_partner_result: {
        relationship_id: string | null;
        partner_user_id: string | null;
        partner_display_name: string | null;
        partner_avatar_url: string | null;
        partner_english_level: string | null;
        relationship_created_at: string | null;
        last_practice_session_at: string | null;
      };
      session_summary_result: {
        session_id: string | null;
        session_status: string | null;
        actual_duration_seconds: number | null;
        started_at: string | null;
        ended_at: string | null;
        partner_id: string | null;
        partner_display_name: string | null;
        partner_avatar_url: string | null;
        partner_english_level: string | null;
        current_user_feedback_submitted: boolean | null;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
