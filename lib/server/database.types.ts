/**
 * Database types for the `public` schema, in the shape `supabase gen types typescript` emits.
 * Written by hand from supabase/migrations/20261211120000_phase1_accounts_rbac.sql.
 * Once the Supabase CLI is logged in, regenerate instead of editing:
 *   pnpm exec supabase gen types typescript --project-id fatfaovaygushzqczhir --schema public > lib/server/database.types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type AppRole = "user" | "admin" | "super_admin"
export type AccountStatus = "active" | "suspended" | "pending_deletion"

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          display_name: string | null
          avatar_url: string | null
          locale: string
          timezone: string
          preferences: Json
          status: AccountStatus
          terms_version: string | null
          terms_accepted_at: string | null
          deletion_requested_at: string | null
          created_at: string
          updated_at: string
        }
        // Rows are created by the signup trigger, never by clients.
        Insert: never
        // Signed-in users may update only these columns (column-level grants).
        Update: {
          display_name?: string | null
          avatar_url?: string | null
          locale?: string
          timezone?: string
          preferences?: Json
        }
        Relationships: []
      }
      user_roles: {
        Row: { user_id: string; role: AppRole; granted_by: string | null; granted_at: string }
        Insert: { user_id: string; role: AppRole; granted_by?: string | null; granted_at?: string }
        Update: never
        Relationships: []
      }
      role_permissions: {
        Row: { role: AppRole; permission: string }
        Insert: never
        Update: never
        Relationships: []
      }
      audit_logs: {
        Row: {
          id: number
          actor_id: string | null
          action: string
          target_type: string | null
          target_id: string | null
          metadata: Json
          ip_hash: string | null
          created_at: string
        }
        Insert: {
          actor_id?: string | null
          action: string
          target_type?: string | null
          target_id?: string | null
          metadata?: Json
          ip_hash?: string | null
        }
        Update: never
        Relationships: []
      }
      usage_daily: {
        Row: { day: string; metric: string; count: number }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      admin_set_account_status: { Args: { target: string; new_status: AccountStatus }; Returns: undefined }
      admin_grant_role: { Args: { target: string; grant_role: AppRole }; Returns: undefined }
      admin_revoke_role: { Args: { target: string; revoke_role: AppRole }; Returns: undefined }
      bump_usage: { Args: { p_metric: string; p_amount?: number }; Returns: undefined }
    }
    Enums: { app_role: AppRole; account_status: AccountStatus }
    CompositeTypes: { [_ in never]: never }
  }
}
