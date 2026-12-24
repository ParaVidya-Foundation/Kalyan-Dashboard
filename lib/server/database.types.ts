/**
 * Database types for the `public` schema, in the shape `supabase gen types typescript` emits.
 * Written by hand from supabase/migrations/.
 * Once the Supabase CLI is logged in, regenerate instead of editing:
 *   pnpm exec supabase gen types typescript --project-id fatfaovaygushzqczhir --schema public > lib/server/database.types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type AppRole = "user" | "admin" | "super_admin" | "author" | "reviewer" | "moderator" | "editor"
export type AccountStatus = "active" | "suspended" | "pending_deletion"
export type BookStatus = "draft" | "published" | "archived"
export type BookVisibility = "staff" | "public"
export type BookOcrLanguage = "eng" | "hin" | "hin+eng"
type BookSettings = { status?: BookStatus; visibility?: BookVisibility; subjects?: string[]; source_path?: string | null; missing_since?: string | null; ocr_language?: BookOcrLanguage; force_ocr?: boolean; outline?: { page: number; title: string }[] }
export type BookFileKind = "pdf" | "epub" | "docx" | "txt"
export type BookIngestionStatus = "uploading" | "queued" | "running" | "done" | "failed"

export type BookIngestionRow = {
  id: string
  book_id: string
  storage_path: string
  file_kind: BookFileKind
  file_sha256: string | null
  file_size: number | null
  run_after: string | null
  status: BookIngestionStatus
  pages_total: number | null
  pages_done: number
  attempts: number
  embedding_model: string | null
  worker: string | null
  locked_until: string | null
  error: string | null
  stats: Json
  created_by: string | null
  created_at: string
  updated_at: string
}

export type BookSearchRow = {
  id: number
  book_id: string
  slug: string
  title: string
  author: string
  chapter: string | null
  page_start: number | null
  page_end: number | null
  label_start: string | null
  label_end: string | null
  pages: { at: number; no: number; label: string | null }[]
  content: string
  similarity: number | null
  keyword_rank: number
  score: number
}

export type ScriptureEditionRow = {
  key: string; work: string; source: string; kind: "text" | "translation" | "commentary"; language: "sa" | "en" | "hi"; title: string; school: string | null
  author: string | null; translator: string | null; year: string | null; rights: string; numbering: string; visibility: "staff" | "public"
  version: string | null; imported_at: string | null; passage_count: number; embedding_model: string | null; error: string | null; warnings: Json; updated_at: string
}
/** A passage of Scripture AI (20270108100000). */
export type ScriptureHitRow = {
  id: number
  edition: string
  work: string
  kind: "text" | "translation" | "commentary"
  language: "sa" | "en" | "hi"
  school: string | null
  chapter: number
  address: string
  part: number
  verses: string[]
  page: string | null
  content: string
  roman: string | null
  similarity: number | null
  keyword_rank: number
  score: number
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string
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
          // Only the server (secret key) may write these two.
          terms_version?: string
          terms_accepted_at?: string
        }
        Relationships: []
      }
      // Owner-only (no admin policy). birth_consent_at is stamped by a trigger.
      profile_details: {
        Row: {
          user_id: string
          persona: string | null
          profession: string | null
          phone: string | null
          experience: string | null
          interests: string[]
          avatar_path: string | null
          birth_consent_version: string | null
          birth_consent_at: string | null
          onboarded_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          persona?: string | null
          profession?: string | null
          phone?: string | null
          experience?: string | null
          interests?: string[]
          avatar_path?: string | null
          birth_consent_version?: string | null
          onboarded_at?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["profile_details"]["Insert"]>
        Relationships: []
      }
      birth_charts: {
        Row: {
          id: string
          user_id: string
          is_self: boolean
          name: string
          gender: "male" | "female" | "other"
          birth_date: string
          birth_time: string
          place_name: string
          latitude: number
          longitude: number
          timezone: string
          country: string | null
          utc_offset_minutes: number | null
          ayanamsa: string
          node_type: string
          dasha_year: string
          sunrise: string | null
          summary: Json
          tags: string[]
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database["public"]["Tables"]["birth_charts"]["Row"], "id" | "created_at" | "updated_at" | "tags"> & { tags?: string[] }
        Update: Partial<Omit<Database["public"]["Tables"]["birth_charts"]["Insert"], "user_id" | "is_self">>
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
      // ---- Book library (20261214100000). Server access only, except the two conversation tables,
      // which their owner can read (and delete) through RLS.
      books: {
        Row: {
          id: string
          slug: string
          title: string
          author: string
          rights: string
          status: BookStatus
          visibility: BookVisibility
          subjects: string[]
          source_path: string | null
          missing_since: string | null
          ocr_language: BookOcrLanguage
          force_ocr: boolean
          outline: { page: number; title: string }[]
          active_ingestion_id: string | null
          page_count: number
          chunk_count: number
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: { slug: string; title: string; author: string; rights: string; created_by?: string | null } & BookSettings
        Update: { title?: string; author?: string; rights?: string } & BookSettings
        Relationships: []
      }
      book_ingestions: {
        Row: BookIngestionRow
        Insert: { id?: string; book_id: string; storage_path: string; file_kind: BookFileKind; file_sha256?: string | null; file_size?: number | null; status?: BookIngestionStatus; created_by?: string | null }
        Update: {
          status?: BookIngestionStatus
          file_sha256?: string | null
          file_size?: number | null
          run_after?: string | null
          storage_path?: string
          pages_total?: number | null
          pages_done?: number
          attempts?: number; embedding_model?: string
          locked_until?: string | null
          error?: string | null
        }
        Relationships: []
      }
      book_pages: {
        Row: { ingestion_id: string; page_no: number; text: string; method: "text" | "ocr"; confidence: number | null; heading: string | null }
        Insert: { ingestion_id: string; page_no: number; text: string; method: "text" | "ocr"; confidence?: number | null; heading?: string | null }
        Update: never
        Relationships: []
      }
      book_chunks: {
        Row: { id: number; book_id: string; ingestion_id: string; ordinal: number; chapter: string | null; content: string }
        Insert: never
        Update: never
        Relationships: []
      }
      book_ai_usage: {
        Row: { id: number; provider: string; model: string; purpose: "chat" | "embed" | "rerank"; input_tokens: number; output_tokens: number; duration_ms: number; outcome: string; created_at: string }
        Insert: { provider: string; model: string; purpose: "chat" | "embed" | "rerank"; input_tokens: number; output_tokens: number; duration_ms: number; outcome: string }
        Update: never
        Relationships: []
      }
      book_sync_runs: {
        Row: { id: number; host: string; started_at: string; finished_at: string | null; report: Json }
        Insert: { host: string }
        Update: { finished_at?: string; report?: Json }
        Relationships: []
      }
      book_conversations: {
        Row: { id: string; user_id: string; book_id: string | null; library: "books" | "scripture"; created_at: string; updated_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
      book_messages: {
        Row: { id: number; conversation_id: string; user_id: string; role: "user" | "assistant"; content: string; details: Json; created_at: string; saved_at: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      book_answer_cache: {
        Row: { key: string; payload: Json; created_at: string }
        Insert: { key: string; payload: Json; created_at?: string }
        Update: { payload?: Json; created_at?: string }
        Relationships: []
      }
      // ---- Scripture AI (20270108100000). Server access only.
      scripture_sources: {
        Row: { key: string; name: string; url: string; licence: string; licence_url: string | null; credit: string; use: "store" | "link" | "rejected"; note: string; checked_on: string }
        Insert: { key: string; name: string; url: string; licence: string; licence_url: string | null; credit: string; use: "store" | "link" | "rejected"; note: string; checked_on: string }
        Update: never
        Relationships: []
      }
      scripture_works: {
        Row: { slug: string; title: string; title_sa: string | null; collection: string; sort: number; gap: string; chapters: Json }
        Insert: { slug: string; title: string; title_sa: string | null; collection: string; sort: number; gap: string; chapters: Json }
        Update: never
        Relationships: []
      }
      scripture_editions: {
        Row: ScriptureEditionRow
        Insert: Pick<ScriptureEditionRow, "key" | "work" | "source" | "kind" | "language" | "title" | "school" | "author" | "translator" | "year" | "rights" | "numbering"> & { visibility?: "staff" | "public" }
        Update: { visibility?: "staff" | "public"; error?: string | null }
        Relationships: []
      }
      scripture_passages: {
        Row: { id: number; edition: string; address: string; content: string; verses: string[]; embedding: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      scripture_links: {
        Row: { work: string; verse: string; to_work: string; to_verse: string; basis: string; source: string }
        Insert: { work: string; verse: string; to_work: string; to_verse: string; basis: string; source: string }
        Update: never
        Relationships: []
      }
      // ---- Knowledge library (20261217100000). Server access only.
      library_entries: {
        Row: { slug: string; data: Json; status: "draft" | "published"; hidden: boolean; draft: Json | null; updated_by: string | null; created_at: string; updated_at: string }
        Insert: { slug: string; data: Json; status?: "draft" | "published"; hidden?: boolean; draft?: Json | null; updated_by?: string | null }
        Update: { data?: Json; status?: "draft" | "published"; hidden?: boolean; draft?: Json | null; updated_by?: string | null }
        Relationships: []
      }
      library_entry_revisions: {
        Row: { id: number; slug: string; data: Json; status: "draft" | "published"; hidden: boolean; actor_id: string | null; note: string | null; created_at: string }
        Insert: { slug: string; data: Json; status: "draft" | "published"; hidden?: boolean; actor_id?: string | null; note?: string | null }
        Update: never
        Relationships: []
      }
      // ---- Lo Shu grid (20261224100000). Content: server only. Reports: written by the server, read and deleted by their owner.
      numerology_content: {
        Row: { kind: string; key: string; published: Json | null; draft: Json | null; hidden: boolean; updated_by: string | null; created_at: string; updated_at: string }
        Insert: { kind: string; key: string; published?: Json | null; draft?: Json | null; hidden?: boolean; updated_by?: string | null }
        Update: { published?: Json | null; draft?: Json | null; hidden?: boolean; updated_by?: string | null }
        Relationships: []
      }
      numerology_content_revisions: {
        Row: { id: number; kind: string; key: string; action: string; data: Json | null; actor_id: string | null; note: string | null; created_at: string }
        Insert: { kind: string; key: string; action: string; data?: Json | null; actor_id?: string | null; note?: string | null }
        Update: never
        Relationships: []
      }
      numerology_reports: {
        Row: { id: string; user_id: string; label: string; birth_date: string; method_id: string; method_version: number; content_version: string; report: Json; share_token: string | null; share_date: boolean; created_at: string }
        Insert: { user_id: string; label: string; birth_date: string; method_id: string; method_version: number; content_version: string; report: Json }
        Update: { label?: string; share_token?: string | null; share_date?: boolean }
        Relationships: []
      }
      // ---- Birth time rectification (20270102100000). Written by the server, read and deleted by their owner.
      rectification_reports: {
        Row: { id: string; user_id: string; label: string; request: Json; result: Json; engine_version: string; rules_version: string; consent_at: string; confirmed_date: string | null; confirmed_time: string | null; confirmed_at: string | null; created_at: string }
        Insert: { user_id: string; label: string; request: Json; result: Json; engine_version: string; rules_version: string }
        Update: { confirmed_date?: string | null; confirmed_time?: string | null; confirmed_at?: string | null }
        Relationships: []
      }
      // ---- History of the PDF reports (20270107100000). Written by the server, read and deleted by their owner.
      pdf_reports: {
        Row: { id: string; user_id: string; kinds: string[]; input: Json; options: Json; partner: Json | null; engine_version: string; reports_version: string; pages: number; created_at: string }
        Insert: { user_id: string; kinds: string[]; input: Json; options: Json; partner: Json | null; engine_version: string; reports_version: string; pages: number }
        Update: never
        Relationships: []
      }
    }
    // ---- KALYAN Research (20261218*) is reached through lib/server/research; its functions return
    // the shapes in lib/research/types.ts.
    Views: { [_ in never]: never }
    Functions: {
      username_check: { Args: { p_username: string; p_first: string; p_middle: string; p_last: string; p_user: string | null }; Returns: { state: "free" | "taken" | "reserved" | "invalid" | null; ideas: string[] } }
      admin_set_account_status: { Args: { target: string; new_status: AccountStatus }; Returns: undefined }
      admin_grant_role: { Args: { target: string; grant_role: AppRole }; Returns: undefined }
      admin_revoke_role: { Args: { target: string; revoke_role: AppRole }; Returns: undefined }
      bump_usage: { Args: { p_metric: string; p_amount?: number }; Returns: undefined }
      book_search: {
        Args: { p_embedding: string; p_embedding_model: string; p_keywords: string; p_book?: string | null; p_limit?: number; p_subjects?: string[] | null; p_staff?: boolean }
        Returns: BookSearchRow[]
      }
      book_reprocess: { Args: { p_book: string; p_reread?: boolean; p_user?: string | null }; Returns: string | null }
      book_ai_today: { Args: { p_provider: string }; Returns: { model: string; input: number; output: number }[] }
      book_library_stats: { Args: Record<string, never>; Returns: Json }
      book_manager: { Args: Record<string, never>; Returns: Json }
      book_ai_tokens: { Args: { p_provider: string; p_model: string }; Returns: number }
      book_ingestion_claim: { Args: { p_worker: string; p_lease_seconds?: number }; Returns: BookIngestionRow[] }
      book_chunks_add: { Args: { p_ingestion: string; p_chunks: Json }; Returns: number }
      book_ingestion_activate: { Args: { p_ingestion: string; p_stats?: Json }; Returns: undefined }
      book_chat_take: { Args: { p_user: string; p_per_minute: number; p_per_day: number; p_site_per_day: number }; Returns: Json }
      book_chat_save: {
        Args: { p_user: string; p_conversation: string | null; p_book: string | null; p_question: string; p_answer: string; p_details: Json; p_library?: "books" | "scripture" }
        Returns: string
      }
      book_answer_keep: { Args: { p_message: number; p_keep: boolean }; Returns: boolean }
      scripture_passages_put: { Args: { p_edition: string; p_run: string; p_rows: Json }; Returns: number }
      scripture_edition_finish: { Args: { p_edition: string; p_run: string; p_version: string; p_warnings: Json; p_force?: boolean }; Returns: number }
      scripture_vectors_start: { Args: { p_edition: string; p_model: string }; Returns: undefined }
      scripture_vectors_put: { Args: { p_rows: Json }; Returns: number }
      scripture_search: {
        Args: { p_embedding: string; p_embedding_model: string; p_keywords: string; p_works?: string[]; p_schools?: string[]; p_languages?: string[]; p_staff?: boolean; p_limit?: number }
        Returns: ScriptureHitRow[]
      }
      scripture_at: { Args: { p_work: string; p_verses: string[]; p_staff?: boolean }; Returns: ScriptureHitRow[] }
      scripture_chapter: { Args: { p_work: string; p_chapter: number; p_staff?: boolean }; Returns: ScriptureHitRow[] }
      scripture_find: { Args: { p_pieces: string[]; p_works?: string[]; p_staff?: boolean }; Returns: { work: string; verses: string[]; address: string; found: number }[] }
      scripture_stats: { Args: Record<string, never>; Returns: { edition: string; passages: number; verses: number; vectors: number }[] }
    }
    Enums: { app_role: AppRole; account_status: AccountStatus }
    CompositeTypes: { [_ in never]: never }
  }
}
