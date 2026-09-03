/* =========================================================================
   The database, as TypeScript. Mirrors `supabase/schema.sql` exactly.

   SUPABASE.md section 7 asks for `supabase gen types typescript`. This file
   is the same shape that command emits, written by hand from the schema
   because the generator needs a live project. Regenerate it over the top
   after any schema change:

     supabase gen types typescript --project-id <id> > src/lib/database.types.ts

   Without it every query result is `any`, and `strict: true` buys nothing.
   ========================================================================= */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      exercises: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          category: Database["public"]["Enums"]["category"];
          measure: Database["public"]["Enums"]["measure"];
          bodyweight_factor: number;
          target_low: number | null;
          target_high: number | null;
          increment_kg: number;
          rest_target_seconds: number;
          archived: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          category: Database["public"]["Enums"]["category"];
          measure: Database["public"]["Enums"]["measure"];
          bodyweight_factor: number;
          target_low?: number | null;
          target_high?: number | null;
          increment_kg?: number;
          rest_target_seconds?: number;
          archived?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          category?: Database["public"]["Enums"]["category"];
          measure?: Database["public"]["Enums"]["measure"];
          bodyweight_factor?: number;
          target_low?: number | null;
          target_high?: number | null;
          increment_kg?: number;
          rest_target_seconds?: number;
          archived?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      programs: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          slots: Json;
          start_date: string;
          end_date: string | null;
          target_cycles: number | null;
          status: Database["public"]["Enums"]["program_status"];
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          slots?: Json;
          start_date: string;
          end_date?: string | null;
          target_cycles?: number | null;
          status?: Database["public"]["Enums"]["program_status"];
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          slots?: Json;
          start_date?: string;
          end_date?: string | null;
          target_cycles?: number | null;
          status?: Database["public"]["Enums"]["program_status"];
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          user_id: string;
          program_id: string;
          cycle_number: number;
          slot_order: number;
          slot_label_snap: string;
          date: string;
          bodyweight_kg: number;
          note: string;
          status: Database["public"]["Enums"]["session_status"];
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          program_id: string;
          cycle_number: number;
          slot_order: number;
          slot_label_snap: string;
          date: string;
          bodyweight_kg: number;
          note?: string;
          status: Database["public"]["Enums"]["session_status"];
          finished_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          program_id?: string;
          cycle_number?: number;
          slot_order?: number;
          slot_label_snap?: string;
          date?: string;
          bodyweight_kg?: number;
          note?: string;
          status?: Database["public"]["Enums"]["session_status"];
          finished_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_program_id_fkey";
            columns: ["program_id"];
            referencedRelation: "programs";
            referencedColumns: ["id"];
          },
        ];
      };
      sets: {
        Row: {
          id: string;
          user_id: string;
          session_id: string;
          exercise_id: string;
          order: number;
          reps: number | null;
          seconds: number | null;
          added_kg: number;
          rpe: number | null;
          is_warmup: boolean;
          note: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          session_id: string;
          exercise_id: string;
          order: number;
          reps?: number | null;
          seconds?: number | null;
          added_kg: number;
          rpe?: number | null;
          is_warmup?: boolean;
          note?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_id?: string;
          exercise_id?: string;
          order?: number;
          reps?: number | null;
          seconds?: number | null;
          added_kg?: number;
          rpe?: number | null;
          is_warmup?: boolean;
          note?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sets_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sets_exercise_id_fkey";
            columns: ["exercise_id"];
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
        ];
      };
      settings: {
        Row: {
          user_id: string;
          unit: string;
          last_backup_at: string | null;
          backup_nag_days: number;
        };
        Insert: {
          user_id?: string;
          unit?: string;
          last_backup_at?: string | null;
          backup_nag_days?: number;
        };
        Update: {
          user_id?: string;
          unit?: string;
          last_backup_at?: string | null;
          backup_nag_days?: number;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: {
      category: "pull" | "push" | "legs" | "core" | "other";
      measure: "reps" | "seconds";
      program_status: "active" | "finished";
      session_status: "done" | "skipped";
    };
    CompositeTypes: Record<never, never>;
  };
};

/** Shorthands, so call sites read as `Row<"sets">` rather than the full path. */
export type Row<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type Insert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type Update<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
