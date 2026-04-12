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
      approvals: {
        Row: {
          comment: string | null;
          created_at: string;
          decided_at: string;
          decision: string;
          id: string;
          manager_id: string;
          request_id: string;
          updated_at: string;
        };
        Insert: {
          comment?: string | null;
          created_at?: string;
          decided_at?: string;
          decision: string;
          id?: string;
          manager_id: string;
          request_id: string;
          updated_at?: string;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          decided_at?: string;
          decision?: string;
          id?: string;
          manager_id?: string;
          request_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'approvals_manager_id_fkey';
            columns: ['manager_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: true;
            referencedRelation: 'pending_requests_for_manager';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'approvals_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: true;
            referencedRelation: 'vacation_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_employee_id: string | null;
          created_at: string;
          entity: string;
          entity_id: string;
          id: string;
          meta: Json;
          updated_at: string;
        };
        Insert: {
          action: string;
          actor_employee_id?: string | null;
          created_at?: string;
          entity: string;
          entity_id: string;
          id?: string;
          meta?: Json;
          updated_at?: string;
        };
        Update: {
          action?: string;
          actor_employee_id?: string | null;
          created_at?: string;
          entity?: string;
          entity_id?: string;
          id?: string;
          meta?: Json;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_actor_employee_id_fkey';
            columns: ['actor_employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      departments: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      employees: {
        Row: {
          created_at: string;
          department_id: string | null;
          email: string;
          full_name: string;
          hire_date: string;
          id: string;
          is_active: boolean;
          manager_employee_id: string | null;
          role: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          department_id?: string | null;
          email: string;
          full_name: string;
          hire_date?: string;
          id?: string;
          is_active?: boolean;
          manager_employee_id?: string | null;
          role?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          department_id?: string | null;
          email?: string;
          full_name?: string;
          hire_date?: string;
          id?: string;
          is_active?: boolean;
          manager_employee_id?: string | null;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'employees_department_id_fkey';
            columns: ['department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_manager_employee_id_fkey';
            columns: ['manager_employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'employees_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'unprovisioned_users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      holidays: {
        Row: {
          created_at: string;
          date: string;
          description: string | null;
          id: string;
          is_recurring: boolean;
          name: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          date: string;
          description?: string | null;
          id?: string;
          is_recurring?: boolean;
          name: string;
          type?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          description?: string | null;
          id?: string;
          is_recurring?: boolean;
          name?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          employee_id: string;
          id: string;
          is_read: boolean;
          read_at: string | null;
          related_entity_id: string | null;
          related_entity_type: string | null;
          title: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          employee_id: string;
          id?: string;
          is_read?: boolean;
          read_at?: string | null;
          related_entity_id?: string | null;
          related_entity_type?: string | null;
          title: string;
          type: string;
          updated_at?: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          employee_id?: string;
          id?: string;
          is_read?: boolean;
          read_at?: string | null;
          related_entity_id?: string | null;
          related_entity_type?: string | null;
          title?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      vacation_balances: {
        Row: {
          created_at: string;
          employee_id: string;
          id: string;
          remaining_days: number | null;
          total_days: number;
          updated_at: string;
          used_days: number;
          year: number;
        };
        Insert: {
          created_at?: string;
          employee_id: string;
          id?: string;
          remaining_days?: number | null;
          total_days?: number;
          updated_at?: string;
          used_days?: number;
          year: number;
        };
        Update: {
          created_at?: string;
          employee_id?: string;
          id?: string;
          remaining_days?: number | null;
          total_days?: number;
          updated_at?: string;
          used_days?: number;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'vacation_balances_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      vacation_requests: {
        Row: {
          created_at: string;
          days_count: number | null;
          employee_id: string;
          end_date: string;
          id: string;
          reason: string | null;
          start_date: string;
          status: string;
          type: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          days_count?: number | null;
          employee_id: string;
          end_date: string;
          id?: string;
          reason?: string | null;
          start_date: string;
          status?: string;
          type?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          days_count?: number | null;
          employee_id?: string;
          end_date?: string;
          id?: string;
          reason?: string | null;
          start_date?: string;
          status?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vacation_requests_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      pending_requests_for_manager: {
        Row: {
          business_days: number | null;
          created_at: string | null;
          days_count: number | null;
          department_name: string | null;
          employee_email: string | null;
          employee_id: string | null;
          employee_name: string | null;
          employee_remaining_days: number | null;
          end_date: string | null;
          id: string | null;
          reason: string | null;
          start_date: string | null;
          status: string | null;
          type: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'vacation_requests_employee_id_fkey';
            columns: ['employee_id'];
            isOneToOne: false;
            referencedRelation: 'employees';
            referencedColumns: ['id'];
          },
        ];
      };
      unprovisioned_users: {
        Row: {
          auth_provider: string | null;
          email: string | null;
          full_name: string | null;
          last_sign_in_at: string | null;
          signed_up_at: string | null;
          user_id: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      approve_vacation_request: {
        Args: { p_comment?: string; p_decision: string; p_request_id: string };
        Returns: Json;
      };
      calculate_business_days: {
        Args: { p_end_date: string; p_start_date: string };
        Returns: number;
      };
      cancel_vacation_request: {
        Args: { p_reason?: string; p_request_id: string };
        Returns: Json;
      };
      cleanup_old_notifications: {
        Args: { p_days_old?: number };
        Returns: number;
      };
      create_notification: {
        Args: {
          p_body?: string;
          p_employee_id: string;
          p_related_entity_id?: string;
          p_related_entity_type?: string;
          p_title: string;
          p_type: string;
        };
        Returns: string;
      };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      generate_recurring_holidays: { Args: { p_year: number }; Returns: number };
      get_department_employees: {
        Args: { p_department_id: string };
        Returns: {
          email: string;
          employee_id: string;
          full_name: string;
          role: string;
        }[];
      };
      get_holidays_for_year: {
        Args: { p_year: number };
        Returns: {
          date: string;
          id: string;
          is_recurring: boolean;
          name: string;
          type: string;
        }[];
      };
      get_or_provision_employee: {
        Args: { p_user_id: string };
        Returns: {
          email: string;
          employee_id: string;
          full_name: string;
          is_new: boolean;
          role: string;
        }[];
      };
      get_unread_notification_count: { Args: never; Returns: number };
      invalidate_user_sessions: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      is_admin: { Args: never; Returns: boolean };
      is_holiday: { Args: { p_date: string }; Returns: boolean };
      is_weekend: { Args: { p_date: string }; Returns: boolean };
      jwt_app_role: { Args: never; Returns: string };
      jwt_department_id: { Args: never; Returns: string };
      jwt_employee_id: { Args: never; Returns: string };
      jwt_is_active: { Args: never; Returns: boolean };
      jwt_is_admin: { Args: never; Returns: boolean };
      jwt_is_manager: { Args: never; Returns: boolean };
      mark_all_notifications_read: { Args: never; Returns: number };
      mark_notification_read: {
        Args: { p_notification_id: string };
        Returns: boolean;
      };
      provision_new_employee: {
        Args: {
          p_default_vacation_days?: number;
          p_email?: string;
          p_full_name?: string;
          p_user_id: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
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
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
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
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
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
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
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
