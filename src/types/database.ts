/**
 * Tipos TypeScript exactos del esquema `public` de Supabase.
 *
 * Las tablas ya existen en la base (ver supabase/schema.sql para arrancar de
 * cero). Convenciones:
 * - `id` uuid con default gen_random_uuid() → se omite en Insert.
 * - `created_at` timestamptz con default now() → se omite en Insert.
 * - `match_results.score` es `numeric`: PostgREST puede devolverlo como
 *   string, por eso el tipo de Row acepta number | string y la capa de datos
 *   (src/lib/data.ts) lo normaliza a number.
 * - `metadata` jsonb → JsonObject (nunca confiar en su forma: todo el código
 *   que lo lee debe tolerar null y claves faltantes).
 */

export type ScoringMode = 'highest_wins' | 'lowest_wins' | 'winner_only'

/** Rol de membresía en un grupo (columna group_members.role). */
export type GroupRoleDb = 'owner' | 'admin' | 'member'

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }
export type JsonObject = { [key: string]: JsonValue }

export interface Database {
  public: {
    Tables: {
      players: {
        Row: {
          id: string
          name: string
          nickname: string | null
          avatar_color: string | null
          auth_user_id: string | null
          avatar_url: string | null
          linked_email: string | null
          role: string | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          nickname?: string | null
          avatar_color?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          linked_email?: string | null
          role?: string | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          name?: string
          nickname?: string | null
          avatar_color?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          linked_email?: string | null
          role?: string | null
          is_active?: boolean
        }
        Relationships: []
      }
      games: {
        Row: {
          id: string
          slug: string
          name: string
          icon: string | null
          accent_color: string | null
          scoring_mode: ScoringMode
          config: JsonObject | null
          created_at: string
        }
        Insert: {
          id?: string
          slug: string
          name: string
          icon?: string | null
          accent_color?: string | null
          scoring_mode: ScoringMode
          config?: JsonObject | null
          created_at?: string
        }
        Update: {
          name?: string
          icon?: string | null
          accent_color?: string | null
          scoring_mode?: ScoringMode
          config?: JsonObject | null
        }
        Relationships: []
      }
      matches: {
        Row: {
          id: string
          game_id: string
          played_at: string
          notes: string | null
          metadata: JsonObject | null
          board_image_url: string | null
          ai_analysis: JsonObject | null
          recorded_by_player_id: string | null
          group_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          game_id: string
          played_at: string
          notes?: string | null
          metadata?: JsonObject | null
          board_image_url?: string | null
          ai_analysis?: JsonObject | null
          recorded_by_player_id?: string | null
          group_id?: string | null
          created_at?: string
        }
        Update: {
          game_id?: string
          played_at?: string
          notes?: string | null
          metadata?: JsonObject | null
          board_image_url?: string | null
          ai_analysis?: JsonObject | null
          recorded_by_player_id?: string | null
          group_id?: string | null
        }
        Relationships: []
      }
      match_results: {
        Row: {
          id: string
          match_id: string
          player_id: string
          score: number | string | null
          rank: number | null
          is_winner: boolean
          metadata: JsonObject | null
          created_at: string
        }
        Insert: {
          id?: string
          match_id: string
          player_id: string
          score?: number | null
          rank?: number | null
          is_winner?: boolean
          metadata?: JsonObject | null
          created_at?: string
        }
        Update: {
          player_id?: string
          score?: number | null
          rank?: number | null
          is_winner?: boolean
          metadata?: JsonObject | null
        }
        Relationships: []
      }
      groups: {
        Row: {
          id: string
          slug: string
          name: string
          icon: string | null
          accent_color: string | null
          description: string | null
          invite_code: string
          created_by_player_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          slug: string
          name: string
          icon?: string | null
          accent_color?: string | null
          description?: string | null
          invite_code: string
          created_by_player_id?: string | null
          created_at?: string
        }
        Update: {
          name?: string
          icon?: string | null
          accent_color?: string | null
          description?: string | null
          invite_code?: string
          created_by_player_id?: string | null
        }
        Relationships: []
      }
      group_members: {
        Row: {
          id: string
          group_id: string
          player_id: string
          role: GroupRoleDb
          left_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          group_id: string
          player_id: string
          role?: GroupRoleDb
          left_at?: string | null
          created_at?: string
        }
        Update: {
          role?: GroupRoleDb
          left_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    Composites: {
      [_ in never]: never
    }
  }
}

export type Player = Database['public']['Tables']['players']['Row']
export type Game = Database['public']['Tables']['games']['Row']
export type MatchRow = Database['public']['Tables']['matches']['Row']
export type MatchResultRow = Database['public']['Tables']['match_results']['Row']

export type PlayerInsert = Database['public']['Tables']['players']['Insert']
export type GameInsert = Database['public']['Tables']['games']['Insert']
export type MatchInsert = Database['public']['Tables']['matches']['Insert']
export type MatchResultInsert = Database['public']['Tables']['match_results']['Insert']
export type Group = Database['public']['Tables']['groups']['Row']
export type GroupMember = Database['public']['Tables']['group_members']['Row']
export type GroupInsert = Database['public']['Tables']['groups']['Insert']
export type GroupMemberInsert = Database['public']['Tables']['group_members']['Insert']
