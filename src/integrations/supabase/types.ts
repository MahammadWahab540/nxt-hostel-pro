export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      inspection_media: {
        Row: {
          file_name: string
          file_size: number | null
          id: string
          inspection_id: string
          media_type: string
          metadata: Json | null
          storage_path: string
          uploaded_at: string
        }
        Insert: {
          file_name: string
          file_size?: number | null
          id?: string
          inspection_id: string
          media_type: string
          metadata?: Json | null
          storage_path: string
          uploaded_at?: string
        }
        Update: {
          file_name?: string
          file_size?: number | null
          id?: string
          inspection_id?: string
          media_type?: string
          metadata?: Json | null
          storage_path?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_media_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          ai_analysis: Json | null
          created_at: string
          id: string
          inspection_date: string
          inspector_id: string
          is_reinspection: boolean
          manual_checklist: Json | null
          notes: string | null
          overall_score: number | null
          parent_inspection_id: string | null
          room_id: string
          status: Database["public"]["Enums"]["inspection_status"]
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          ai_analysis?: Json | null
          created_at?: string
          id?: string
          inspection_date?: string
          inspector_id: string
          is_reinspection?: boolean
          manual_checklist?: Json | null
          notes?: string | null
          overall_score?: number | null
          parent_inspection_id?: string | null
          room_id: string
          status?: Database["public"]["Enums"]["inspection_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          ai_analysis?: Json | null
          created_at?: string
          id?: string
          inspection_date?: string
          inspector_id?: string
          is_reinspection?: boolean
          manual_checklist?: Json | null
          notes?: string | null
          overall_score?: number | null
          parent_inspection_id?: string | null
          room_id?: string
          status?: Database["public"]["Enums"]["inspection_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspections_parent_inspection_id_fkey"
            columns: ["parent_inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      inspector_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string
          created_at: string
          id: string
          inspector_id: string
          university_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by: string
          created_at?: string
          id?: string
          inspector_id: string
          university_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          created_at?: string
          id?: string
          inspector_id?: string
          university_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspector_assignments_university_id_fkey"
            columns: ["university_id"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["id"]
          },
        ]
      }
      issues: {
        Row: {
          category: string
          created_at: string
          description: string
          estimated_fix_cost: number | null
          estimated_fix_time: number | null
          evidence_media_ids: string[] | null
          id: string
          inspection_id: string
          resolved_at: string | null
          room_id: string
          severity: Database["public"]["Enums"]["issue_severity"]
          status: Database["public"]["Enums"]["issue_status"]
          title: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          description: string
          estimated_fix_cost?: number | null
          estimated_fix_time?: number | null
          evidence_media_ids?: string[] | null
          id?: string
          inspection_id: string
          resolved_at?: string | null
          room_id: string
          severity: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          estimated_fix_cost?: number | null
          estimated_fix_time?: number | null
          evidence_media_ids?: string[] | null
          id?: string
          inspection_id?: string
          resolved_at?: string | null
          room_id?: string
          severity?: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "issues_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      rooms: {
        Row: {
          capacity: number
          created_at: string
          current_status: string | null
          floor: number
          has_ac: boolean
          id: string
          latest_score: number | null
          price_per_semester: number
          room_number: string
          room_type: Database["public"]["Enums"]["room_type"]
          university_id: string
          updated_at: string
        }
        Insert: {
          capacity: number
          created_at?: string
          current_status?: string | null
          floor: number
          has_ac: boolean
          id?: string
          latest_score?: number | null
          price_per_semester: number
          room_number: string
          room_type: Database["public"]["Enums"]["room_type"]
          university_id: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          current_status?: string | null
          floor?: number
          has_ac?: boolean
          id?: string
          latest_score?: number | null
          price_per_semester?: number
          room_number?: string
          room_type?: Database["public"]["Enums"]["room_type"]
          university_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_university_id_fkey"
            columns: ["university_id"]
            isOneToOne: false
            referencedRelation: "universities"
            referencedColumns: ["id"]
          },
        ]
      }
      universities: {
        Row: {
          contact_email: string | null
          contact_person: string | null
          contact_phone: string | null
          created_at: string
          id: string
          location: string
          name: string
          nxtwave_boys_hostel_rooms: number | null
          nxtwave_girls_hostel_rooms: number | null
          opening_date: string | null
          total_rooms: number
          updated_at: string
        }
        Insert: {
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          location: string
          name: string
          nxtwave_boys_hostel_rooms?: number | null
          nxtwave_girls_hostel_rooms?: number | null
          opening_date?: string | null
          total_rooms?: number
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          contact_person?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          location?: string
          name?: string
          nxtwave_boys_hostel_rooms?: number | null
          nxtwave_girls_hostel_rooms?: number | null
          opening_date?: string | null
          total_rooms?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          university_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          university_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          university_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_university: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_inspector_assigned_to_university: {
        Args: { _inspector_id: string; _university_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "super_admin" | "university_admin" | "inspector" | "manager"
      inspection_status:
        | "draft"
        | "submitted"
        | "approved"
        | "requires_reinspection"
      issue_severity: "critical" | "high" | "medium" | "low"
      issue_status: "open" | "in_progress" | "resolved"
      room_type:
        | "2_sharing_ac"
        | "2_sharing_non_ac"
        | "3_sharing_ac"
        | "3_sharing_non_ac"
        | "4_sharing_ac"
        | "4_sharing_non_ac"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["super_admin", "university_admin", "inspector", "manager"],
      inspection_status: [
        "draft",
        "submitted",
        "approved",
        "requires_reinspection",
      ],
      issue_severity: ["critical", "high", "medium", "low"],
      issue_status: ["open", "in_progress", "resolved"],
      room_type: [
        "2_sharing_ac",
        "2_sharing_non_ac",
        "3_sharing_ac",
        "3_sharing_non_ac",
        "4_sharing_ac",
        "4_sharing_non_ac",
      ],
    },
  },
} as const
