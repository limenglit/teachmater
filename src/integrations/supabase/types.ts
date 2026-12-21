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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ai_credit_orders: {
        Row: {
          amount_cny: number
          created_at: string
          credits: number
          id: string
          package_key: string
          pay_method: string
          payer_note: string | null
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          screenshot_url: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cny: number
          created_at?: string
          credits: number
          id?: string
          package_key: string
          pay_method: string
          payer_note?: string | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount_cny?: number
          created_at?: string
          credits?: number
          id?: string
          package_key?: string
          pay_method?: string
          payer_note?: string | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_image_history: {
        Row: {
          chart_type: string
          created_at: string
          doc_text: string
          id: string
          model: string
          params: NonNullable<Json>
          prompt: string
          provider: string
          size: string
          storage_path: string
          sub_style: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chart_type?: string
          created_at?: string
          doc_text?: string
          id?: string
          model?: string
          params?: NonNullable<Json>
          prompt?: string
          provider?: string
          size?: string
          storage_path: string
          sub_style?: string
          title?: string
          user_id: string
        }
        Update: {
          chart_type?: string
          created_at?: string
          doc_text?: string
          id?: string
          model?: string
          params?: NonNullable<Json>
          prompt?: string
          provider?: string
          size?: string
          storage_path?: string
          sub_style?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage_daily: {
        Row: {
          count: number
          id: string
          quota_source: string
          scene: string
          updated_at: string
          used_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count: number
          id?: string
          quota_source: string
          scene: string
          updated_at?: string
          used_on: string
          user_id: string
        }
        Update: {
          count?: number
          id?: string
          quota_source?: string
          scene?: string
          updated_at?: string
          used_on?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage_log: {
        Row: {
          count: number
          id: string
          updated_at: string
          used_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          id?: string
          updated_at?: string
          used_on?: string
          user_id: string
        }
        Update: {
          count?: number
          id?: string
          updated_at?: string
          used_on?: string
          user_id?: string
        }
        Relationships: []
      }
      badges: {
        Row: {
          condition_type: string
          condition_value: number
          created_at: string
          creator_token: string
          description: string
          emoji: string
          id: string
          is_system: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          condition_type?: string
          condition_value?: number
          created_at?: string
          creator_token?: string
          description?: string
          emoji?: string
          id?: string
          is_system?: boolean
          name?: string
        }
        Update: {
          condition_type?: string
          condition_value?: number
          created_at?: string
          creator_token?: string
          description?: string
          emoji?: string
          id?: string
          is_system?: boolean
          name?: string
        }
        Relationships: []
      }
      barrage_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          nickname: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          nickname?: string
          topic_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          nickname?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "barrage_messages_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "discussion_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      board_card_tokens: {
        Row: {
          card_id: string
          created_at: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          token_hash?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_card_tokens_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: true
            referencedRelation: "board_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_cards: {
        Row: {
          author_nickname: string
          author_token_hash: string
          board_id: string
          card_type: string
          color: string
          column_id: string
          content: string
          created_at: string
          id: string
          is_approved: boolean
          is_pinned: boolean
          likes_count: number
          media_url: string
          position_x: number
          position_y: number
          sort_order: number
          url: string
        }
        ComputedFields: never
        Insert: {
          author_nickname?: string
          author_token_hash?: string
          board_id: string
          card_type?: string
          color?: string
          column_id?: string
          content?: string
          created_at?: string
          id?: string
          is_approved?: boolean
          is_pinned?: boolean
          likes_count?: number
          media_url?: string
          position_x?: number
          position_y?: number
          sort_order?: number
          url?: string
        }
        Update: {
          author_nickname?: string
          author_token_hash?: string
          board_id?: string
          card_type?: string
          color?: string
          column_id?: string
          content?: string
          created_at?: string
          id?: string
          is_approved?: boolean
          is_pinned?: boolean
          likes_count?: number
          media_url?: string
          position_x?: number
          position_y?: number
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_cards_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_comments: {
        Row: {
          author_nickname: string
          card_id: string
          content: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_nickname?: string
          card_id: string
          content?: string
          created_at?: string
          id?: string
        }
        Update: {
          author_nickname?: string
          card_id?: string
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_comments_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "board_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_likes: {
        Row: {
          card_id: string
          created_at: string
          id: string
          liker_token: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          liker_token?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          liker_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_likes_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "board_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      board_strokes: {
        Row: {
          board_id: string
          color: string
          created_at: string
          id: string
          stroke_data: NonNullable<Json>
          stroke_width: number
          tool: string
          user_nickname: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          color?: string
          created_at?: string
          id?: string
          stroke_data?: NonNullable<Json>
          stroke_width?: number
          tool?: string
          user_nickname?: string
        }
        Update: {
          board_id?: string
          color?: string
          created_at?: string
          id?: string
          stroke_data?: NonNullable<Json>
          stroke_width?: number
          tool?: string
          user_nickname?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_strokes_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "boards"
            referencedColumns: ["id"]
          },
        ]
      }
      boards: {
        Row: {
          allow_multiple_submissions: boolean
          background_color: string
          banned_words: string
          class_id: string | null
          columns: NonNullable<Json>
          created_at: string
          creator_token: string
          description: string
          id: string
          is_collaborative: boolean
          is_locked: boolean
          moderation_enabled: boolean
          student_names: Json | null
          title: string
          user_id: string | null
          view_mode: string
        }
        ComputedFields: never
        Insert: {
          allow_multiple_submissions?: boolean
          background_color?: string
          banned_words?: string
          class_id?: string | null
          columns?: NonNullable<Json>
          created_at?: string
          creator_token?: string
          description?: string
          id?: string
          is_collaborative?: boolean
          is_locked?: boolean
          moderation_enabled?: boolean
          student_names?: Json | null
          title?: string
          user_id?: string | null
          view_mode?: string
        }
        Update: {
          allow_multiple_submissions?: boolean
          background_color?: string
          banned_words?: string
          class_id?: string | null
          columns?: NonNullable<Json>
          created_at?: string
          creator_token?: string
          description?: string
          id?: string
          is_collaborative?: boolean
          is_locked?: boolean
          moderation_enabled?: boolean
          student_names?: Json | null
          title?: string
          user_id?: string | null
          view_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "boards_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_records: {
        Row: {
          checked_in_at: string
          checkin_method: string
          id: string
          session_id: string
          status: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          checkin_method?: string
          id?: string
          session_id: string
          status?: string
          student_name: string
        }
        Update: {
          checked_in_at?: string
          checkin_method?: string
          id?: string
          session_id?: string
          status?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkin_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "checkin_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_sessions: {
        Row: {
          class_id: string | null
          created_at: string
          creator_token: string
          duration_minutes: number
          ended_at: string | null
          id: string
          status: string
          student_names: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          created_at?: string
          creator_token?: string
          duration_minutes?: number
          ended_at?: string | null
          id?: string
          status?: string
          student_names?: Json | null
          user_id?: string | null
        }
        Update: {
          class_id?: string | null
          created_at?: string
          creator_token?: string
          duration_minutes?: number
          ended_at?: string | null
          id?: string
          status?: string
          student_names?: Json | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkin_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_students: {
        Row: {
          class_id: string
          created_at: string
          id: string
          name: string
          student_number: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          name: string
          student_number?: string | null
          user_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          name?: string
          student_number?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_students_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          college_id: string
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          college_id: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          college_id?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "colleges"
            referencedColumns: ["id"]
          },
        ]
      }
      colleges: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      community_comments: {
        Row: {
          author_name: string
          content: string
          created_at: string
          id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          content?: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_name?: string
          content?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_likes: {
        Row: {
          created_at: string
          id: string
          liker_token: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          liker_token?: string
          post_id: string
        }
        Update: {
          created_at?: string
          id?: string
          liker_token?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          approved_at: string | null
          author_name: string
          content: string
          course: string
          created_at: string
          file_name: string
          file_url: string
          id: string
          knowledge_points: NonNullable<Json>
          likes_count: number
          method: string
          region: string
          status: string
          tags: NonNullable<Json>
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          author_name?: string
          content?: string
          course?: string
          created_at?: string
          file_name?: string
          file_url?: string
          id?: string
          knowledge_points?: NonNullable<Json>
          likes_count?: number
          method?: string
          region?: string
          status?: string
          tags?: NonNullable<Json>
          title?: string
          url?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          author_name?: string
          content?: string
          course?: string
          created_at?: string
          file_name?: string
          file_url?: string
          id?: string
          knowledge_points?: NonNullable<Json>
          likes_count?: number
          method?: string
          region?: string
          status?: string
          tags?: NonNullable<Json>
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      discussion_topics: {
        Row: {
          created_at: string
          creator_token: string | null
          id: string
          student_names: Json | null
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_token?: string | null
          id?: string
          student_names?: Json | null
          title: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          creator_token?: string | null
          id?: string
          student_names?: Json | null
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      phone_cast_rooms: {
        Row: {
          closed: boolean
          events: NonNullable<Json>
          expires_at: string
          host_key: string
          id: string
          phone_id: string | null
          phone_key: string
          phone_seen_at: string | null
          picture: Json | null
          picture_seq: number
          seq: number
        }
        ComputedFields: never
        Insert: {
          closed?: boolean
          events?: NonNullable<Json>
          expires_at?: string
          host_key: string
          id: string
          phone_id?: string | null
          phone_key: string
          phone_seen_at?: string | null
          picture?: Json | null
          picture_seq?: number
          seq?: number
        }
        Update: {
          closed?: boolean
          events?: NonNullable<Json>
          expires_at?: string
          host_key?: string
          id?: string
          phone_id?: string | null
          phone_key?: string
          phone_seen_at?: string | null
          picture?: Json | null
          picture_seq?: number
          seq?: number
        }
        Relationships: []
      }
      poll_votes: {
        Row: {
          created_at: string
          id: string
          poll_id: string
          selected_options: NonNullable<Json>
          voter_name: string
          voter_token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          poll_id: string
          selected_options?: NonNullable<Json>
          voter_name?: string
          voter_token?: string
        }
        Update: {
          created_at?: string
          id?: string
          poll_id?: string
          selected_options?: NonNullable<Json>
          voter_name?: string
          voter_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      polls: {
        Row: {
          created_at: string
          creator_token: string
          ended_at: string | null
          id: string
          options: NonNullable<Json>
          poll_type: string
          status: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_token?: string
          ended_at?: string | null
          id?: string
          options?: NonNullable<Json>
          poll_type?: string
          status?: string
          title?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          creator_token?: string
          ended_at?: string | null
          id?: string
          options?: NonNullable<Json>
          poll_type?: string
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          id: string
          nickname: string | null
          status: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          nickname?: string | null
          status?: string
          user_id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          nickname?: string | null
          status?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      quiz_answers: {
        Row: {
          answer: NonNullable<Json>
          created_at: string
          id: string
          is_correct: boolean | null
          question_index: number
          session_id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          answer?: NonNullable<Json>
          created_at?: string
          id?: string
          is_correct?: boolean | null
          question_index?: number
          session_id: string
          student_name?: string
        }
        Update: {
          answer?: NonNullable<Json>
          created_at?: string
          id?: string
          is_correct?: boolean | null
          question_index?: number
          session_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "quiz_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          parent_id: string | null
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_categories_parent_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "quiz_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_papers: {
        Row: {
          created_at: string
          description: string
          id: string
          is_template: boolean
          questions: NonNullable<Json>
          template: Json | null
          title: string
          total_score: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_template?: boolean
          questions?: NonNullable<Json>
          template?: Json | null
          title?: string
          total_score?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_template?: boolean
          questions?: NonNullable<Json>
          template?: Json | null
          title?: string
          total_score?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quiz_questions: {
        Row: {
          category_id: string | null
          content: string
          correct_answer: NonNullable<Json>
          created_at: string
          id: string
          is_starred: boolean
          options: NonNullable<Json>
          tags: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          content?: string
          correct_answer?: NonNullable<Json>
          created_at?: string
          id?: string
          is_starred?: boolean
          options?: NonNullable<Json>
          tags?: string
          type?: string
          user_id: string
        }
        Update: {
          category_id?: string | null
          content?: string
          correct_answer?: NonNullable<Json>
          created_at?: string
          id?: string
          is_starred?: boolean
          options?: NonNullable<Json>
          tags?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_category_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "quiz_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_sessions: {
        Row: {
          class_id: string | null
          created_at: string
          creator_token: string
          ended_at: string | null
          guest_names: NonNullable<Json>
          id: string
          questions: NonNullable<Json>
          reveal_answers: boolean
          status: string
          student_names: Json | null
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          created_at?: string
          creator_token?: string
          ended_at?: string | null
          guest_names?: NonNullable<Json>
          id?: string
          questions?: NonNullable<Json>
          reveal_answers?: boolean
          status?: string
          student_names?: Json | null
          title?: string
          user_id?: string | null
        }
        Update: {
          class_id?: string | null
          created_at?: string
          creator_token?: string
          ended_at?: string | null
          guest_names?: NonNullable<Json>
          id?: string
          questions?: NonNullable<Json>
          reveal_answers?: boolean
          status?: string
          student_names?: Json | null
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      scan_diagnostics: {
        Row: {
          attempts: number
          created_at: string
          elapsed_ms: number
          error: string
          id: string
          ios_version: string
          ok: boolean
          page: string
          session_id: string | null
          stage: string
          ua: string
          wechat_version: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          elapsed_ms?: number
          error?: string
          id?: string
          ios_version?: string
          ok?: boolean
          page?: string
          session_id?: string | null
          stage?: string
          ua?: string
          wechat_version?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          elapsed_ms?: number
          error?: string
          id?: string
          ios_version?: string
          ok?: boolean
          page?: string
          session_id?: string | null
          stage?: string
          ua?: string
          wechat_version?: string
        }
        Relationships: []
      }
      scoring_rules: {
        Row: {
          created_at: string
          id: string
          name: string
          rules: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          rules?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          rules?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      seat_checkin_records: {
        Row: {
          checked_in_at: string
          extra_fields: NonNullable<Json>
          id: string
          org: string
          phone: string
          session_id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string
          extra_fields?: NonNullable<Json>
          id?: string
          org?: string
          phone?: string
          session_id: string
          student_name: string
        }
        Update: {
          checked_in_at?: string
          extra_fields?: NonNullable<Json>
          id?: string
          org?: string
          phone?: string
          session_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "seat_checkin_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "seat_checkin_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      seat_checkin_sessions: {
        Row: {
          class_id: string | null
          class_name: string
          created_at: string
          creator_token: string | null
          duration_minutes: number
          ended_at: string | null
          id: string
          otp_enabled: boolean
          otp_period_seconds: number
          otp_secret: string
          scene_config: NonNullable<Json>
          scene_type: string
          seat_data: NonNullable<Json>
          status: string
          student_names: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          class_name?: string
          created_at?: string
          creator_token?: string | null
          duration_minutes?: number
          ended_at?: string | null
          id?: string
          otp_enabled?: boolean
          otp_period_seconds?: number
          otp_secret?: string
          scene_config?: NonNullable<Json>
          scene_type?: string
          seat_data?: NonNullable<Json>
          status?: string
          student_names?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          class_id?: string | null
          class_name?: string
          created_at?: string
          creator_token?: string | null
          duration_minutes?: number
          ended_at?: string | null
          id?: string
          otp_enabled?: boolean
          otp_period_seconds?: number
          otp_secret?: string
          scene_config?: NonNullable<Json>
          scene_type?: string
          seat_data?: NonNullable<Json>
          status?: string
          student_names?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seat_checkin_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      seat_history: {
        Row: {
          created_at: string
          id: string
          name: string
          scene_type: string
          snapshot: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          scene_type: string
          snapshot?: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          scene_type?: string
          snapshot?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      student_badges: {
        Row: {
          badge_id: string
          creator_token: string
          earned_at: string
          id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          creator_token?: string
          earned_at?: string
          id?: string
          student_name: string
        }
        Update: {
          badge_id?: string
          creator_token?: string
          earned_at?: string
          id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
        ]
      }
      student_points: {
        Row: {
          created_at: string
          creator_token: string
          description: string
          id: string
          points: number
          source: string
          student_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_token?: string
          description?: string
          id?: string
          points?: number
          source?: string
          student_name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          creator_token?: string
          description?: string
          id?: string
          points?: number
          source?: string
          student_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      system_config: {
        Row: {
          config: NonNullable<Json>
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      task_completions: {
        Row: {
          completed_at: string
          id: string
          session_id: string
          student_name: string
          task_index: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          session_id: string
          student_name: string
          task_index?: number
        }
        Update: {
          completed_at?: string
          id?: string
          session_id?: string
          student_name?: string
          task_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "task_completions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "task_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      task_sessions: {
        Row: {
          created_at: string
          creator_token: string
          id: string
          status: string
          student_names: Json | null
          tasks: NonNullable<Json>
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_token?: string
          id?: string
          status?: string
          student_names?: Json | null
          tasks?: NonNullable<Json>
          title?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          creator_token?: string
          id?: string
          status?: string
          student_names?: Json | null
          tasks?: NonNullable<Json>
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      teamwork_history: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          student_count: number
          title: string
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          student_count?: number
          title?: string
          type?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          student_count?: number
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      teamwork_sessions: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          status: string
          student_count: number
          title: string
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          status?: string
          student_count?: number
          title?: string
          type?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          status?: string
          student_count?: number
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_ai_credits: {
        Row: {
          credits_balance: number
          expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          credits_balance?: number
          expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          credits_balance?: number
          expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_ai_limits: {
        Row: {
          daily_limit: number
          id: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_limit?: number
          id?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          daily_limit?: number
          id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_page_limits: {
        Row: {
          id: string
          page_limit: number
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          page_limit?: number
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          id?: string
          page_limit?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_pages: {
        Row: {
          created_at: string
          html_content: string | null
          id: string
          is_public: boolean
          slug: string
          storage_path: string | null
          title: string
          updated_at: string
          user_id: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html_content?: string | null
          id?: string
          is_public?: boolean
          slug: string
          storage_path?: string | null
          title?: string
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          html_content?: string | null
          id?: string
          is_public?: boolean
          slug?: string
          storage_path?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vocab_cards: {
        Row: {
          created_at: string
          definition: string
          definition_image: string
          example: string
          id: string
          set_id: string
          sort_order: number
          word: string
          word_image: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition?: string
          definition_image?: string
          example?: string
          id?: string
          set_id: string
          sort_order?: number
          word?: string
          word_image?: string
        }
        Update: {
          created_at?: string
          definition?: string
          definition_image?: string
          example?: string
          id?: string
          set_id?: string
          sort_order?: number
          word?: string
          word_image?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocab_cards_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "vocab_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_practice_errors: {
        Row: {
          card_id: string | null
          created_at: string
          definition: string
          id: string
          mode: string
          user_id: string
          vocab_set_id: string | null
          word: string
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          created_at?: string
          definition?: string
          id?: string
          mode?: string
          user_id: string
          vocab_set_id?: string | null
          word: string
        }
        Update: {
          card_id?: string | null
          created_at?: string
          definition?: string
          id?: string
          mode?: string
          user_id?: string
          vocab_set_id?: string | null
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocab_practice_errors_vocab_set_id_fkey"
            columns: ["vocab_set_id"]
            isOneToOne: false
            referencedRelation: "vocab_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_sessions: {
        Row: {
          class_name: string
          created_at: string
          creator_token: string
          default_mode: string
          ended_at: string | null
          id: string
          status: string
          student_names: NonNullable<Json>
          title: string
          user_id: string
          vocab_set_id: string
        }
        ComputedFields: never
        Insert: {
          class_name?: string
          created_at?: string
          creator_token?: string
          default_mode?: string
          ended_at?: string | null
          id?: string
          status?: string
          student_names?: NonNullable<Json>
          title?: string
          user_id: string
          vocab_set_id: string
        }
        Update: {
          class_name?: string
          created_at?: string
          creator_token?: string
          default_mode?: string
          ended_at?: string | null
          id?: string
          status?: string
          student_names?: NonNullable<Json>
          title?: string
          user_id?: string
          vocab_set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocab_sessions_vocab_set_id_fkey"
            columns: ["vocab_set_id"]
            isOneToOne: false
            referencedRelation: "vocab_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      vocab_sets: {
        Row: {
          approved_at: string | null
          audience: string
          author_name: string
          created_at: string
          description: string
          id: string
          is_system: boolean
          reject_reason: string
          status: string
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          audience?: string
          author_name?: string
          created_at?: string
          description?: string
          id?: string
          is_system?: boolean
          reject_reason?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          approved_at?: string | null
          audience?: string
          author_name?: string
          created_at?: string
          description?: string
          id?: string
          is_system?: boolean
          reject_reason?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_board_roster_student: {
        Args: { p_board_id: string; p_student_name: string; p_token: string }
        Returns: Json
      }
      admin_approve_ai_credit_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      admin_get_ai_usage_stats: {
        Args: {
          p_end_date: string
          p_page?: number
          p_page_size?: number
          p_scene?: string
          p_search?: string
          p_start_date: string
        }
        Returns: Json
      }
      admin_get_user_ai_credits: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          expires_at: string
          user_id: string
        }[]
      }
      admin_get_users_with_limits: {
        Args: Record<PropertyKey, never>
        Returns: {
          daily_limit: number
          email: string
          is_auto: boolean
          nickname: string
          status: string
          user_id: string
        }[]
      }
      admin_get_users_with_page_limits: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          nickname: string
          page_limit: number
          pages_used: number
          status: string
          user_id: string
        }[]
      }
      admin_list_ai_credit_orders: {
        Args: { p_status?: string }
        Returns: {
          amount_cny: number
          created_at: string
          credits: number
          email: string
          id: string
          nickname: string
          package_key: string
          pay_method: string
          payer_note: string
          reject_reason: string
          reviewed_at: string
          screenshot_url: string
          status: string
          user_id: string
        }[]
      }
      admin_list_pending_vocab_sets: {
        Args: Record<PropertyKey, never>
        Returns: {
          audience: string
          author_email: string
          author_name: string
          card_count: number
          created_at: string
          description: string
          id: string
          title: string
        }[]
      }
      admin_reject_ai_credit_order: {
        Args: { p_order_id: string; p_reason: string }
        Returns: undefined
      }
      admin_set_ai_credits: {
        Args: { p_credits: number; p_expires_at?: string; p_user_ids: string[] }
        Returns: undefined
      }
      admin_set_ai_limits: {
        Args: { p_daily_limit: number; p_user_ids: string[] }
        Returns: undefined
      }
      admin_set_page_limits: {
        Args: { p_page_limit: number; p_user_ids: string[] }
        Returns: undefined
      }
      admin_update_ai_credit_order_screenshot: {
        Args: {
          p_order_id: string
          p_payer_note?: string
          p_screenshot_url: string
        }
        Returns: undefined
      }
      approve_user: { Args: { p_user_id: string }; Returns: undefined }
      approve_vocab_set: { Args: { p_set_id: string }; Returns: undefined }
      board_exists: { Args: { p_board_id: string }; Returns: boolean }
      board_is_open: { Args: { p_board_id: string }; Returns: boolean }
      card_board_is_open: { Args: { p_card_id: string }; Returns: boolean }
      card_board_owner: { Args: { p_card_id: string }; Returns: string }
      card_exists: { Args: { p_card_id: string }; Returns: boolean }
      checkin_session_is_active: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      claim_guest_content: {
        Args: { p_board_tokens: string[]; p_quiz_tokens: string[] }
        Returns: Json
      }
      clear_board_strokes: {
        Args: { p_board_id: string; p_token: string }
        Returns: undefined
      }
      consume_ai_quota:
        | { Args: { p_user_id: string }; Returns: boolean }
        | { Args: { p_scene: string; p_user_id: string }; Returns: boolean }
      consume_purchased_ai_credit: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_ai_credit_order: {
        Args: {
          p_package_key: string
          p_pay_method: string
          p_payer_note: string
          p_screenshot_url: string
        }
        Returns: string
      }
      create_board: {
        Args: { p_is_collaborative?: boolean; p_title?: string }
        Returns: Json
      }
      create_checkin_session: {
        Args: { p_duration_minutes?: number; p_student_names?: Json }
        Returns: {
          created_at: string
          creator_token: string
          duration_minutes: number
          ended_at: string
          id: string
          status: string
          student_names: Json
        }[]
      }
      create_quiz_session: {
        Args: {
          p_questions?: Json
          p_reveal_answers?: boolean
          p_student_names?: Json
          p_title?: string
        }
        Returns: Json
      }
      create_seat_checkin_session: {
        Args: {
          p_class_name?: string
          p_duration_minutes?: number
          p_otp_enabled?: boolean
          p_otp_period_seconds?: number
          p_scene_config: Json
          p_scene_type: string
          p_seat_data: Json
          p_student_names: Json
        }
        Returns: {
          class_name: string
          created_at: string
          creator_token: string
          duration_minutes: number
          ended_at: string
          id: string
          otp_enabled: boolean
          otp_period_seconds: number
          scene_type: string
          status: string
          student_names: Json
        }[]
      }
      delete_badge: {
        Args: { p_badge_id: string; p_token: string }
        Returns: undefined
      }
      delete_board: {
        Args: { p_board_id: string; p_token: string }
        Returns: undefined
      }
      delete_board_stroke: {
        Args: { p_board_id: string; p_stroke_id: string; p_token: string }
        Returns: undefined
      }
      delete_own_board_card: {
        Args: {
          p_board_id: string
          p_card_id: string
          p_nickname: string
          p_token_hash?: string
        }
        Returns: boolean
      }
      delete_poll: {
        Args: { p_poll_id: string; p_token: string }
        Returns: undefined
      }
      delete_quiz_session: {
        Args: { p_session_id: string; p_token: string }
        Returns: undefined
      }
      delete_seat_checkin_session: {
        Args: { p_session_id: string; p_token: string }
        Returns: undefined
      }
      delete_student_points: {
        Args: { p_point_id: string; p_token: string }
        Returns: undefined
      }
      delete_task_session: {
        Args: { p_session_id: string; p_token: string }
        Returns: undefined
      }
      delete_topic: {
        Args: { p_token: string; p_topic_id: string }
        Returns: undefined
      }
      ensure_default_ai_limit: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      get_badges_by_token: {
        Args: { p_token: string }
        Returns: {
          condition_type: string
          condition_value: number
          created_at: string
          creator_token: string
          description: string
          emoji: string
          id: string
          is_system: boolean
          name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "badges"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_board_for_student: { Args: { p_board_id: string }; Returns: Json }
      get_boards_by_tokens: {
        Args: { p_tokens: string[] }
        Returns: {
          allow_multiple_submissions: boolean
          background_color: string
          banned_words: string
          class_id: string | null
          columns: NonNullable<Json>
          created_at: string
          creator_token: string
          description: string
          id: string
          is_collaborative: boolean
          is_locked: boolean
          moderation_enabled: boolean
          student_names: Json | null
          title: string
          user_id: string | null
          view_mode: string
        }[]
        SetofOptions: {
          from: "*"
          to: "boards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_checkin_records_for_owner: {
        Args: { p_session_id: string; p_token: string }
        Returns: {
          checked_in_at: string
          checkin_method: string
          id: string
          session_id: string
          status: string
          student_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "checkin_records"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_checkin_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_checkin_sessions_by_tokens: {
        Args: { p_tokens: string[] }
        Returns: {
          class_id: string | null
          created_at: string
          creator_token: string
          duration_minutes: number
          ended_at: string | null
          id: string
          status: string
          student_names: Json | null
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "checkin_sessions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_discussion_topic_for_student: {
        Args: { p_topic_id: string }
        Returns: Json
      }
      get_effective_page_limit: { Args: { p_user_id: string }; Returns: number }
      get_my_ai_credit_orders: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_cny: number
          created_at: string
          credits: number
          id: string
          package_key: string
          pay_method: string
          payer_note: string | null
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          screenshot_url: string | null
          status: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "ai_credit_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_ai_credits: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          expires_at: string
        }[]
      }
      get_my_board_cards: {
        Args: { p_board_id: string; p_nickname: string; p_token_hash?: string }
        Returns: {
          can_delete: boolean
          card_type: string
          column_id: string
          content: string
          created_at: string
          id: string
          is_approved: boolean
          media_url: string
          url: string
        }[]
      }
      get_my_discussion_topics: {
        Args: { p_tokens: string[] }
        Returns: {
          created_at: string
          creator_token: string
          id: string
          message_count: number
          student_count: number
          title: string
        }[]
      }
      get_my_status: { Args: Record<PropertyKey, never>; Returns: string }
      get_my_username: { Args: Record<PropertyKey, never>; Returns: string }
      get_pending_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          nickname: string
          status: string
          user_id: string
        }[]
      }
      get_poll_for_voter: { Args: { p_poll_id: string }; Returns: Json }
      get_poll_votes_for_owner: {
        Args: { p_poll_id: string; p_token: string }
        Returns: {
          created_at: string
          id: string
          poll_id: string
          selected_options: NonNullable<Json>
          voter_name: string
          voter_token: string
        }[]
        SetofOptions: {
          from: "*"
          to: "poll_votes"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_polls_by_tokens: {
        Args: { p_tokens: string[] }
        Returns: {
          created_at: string
          creator_token: string
          ended_at: string | null
          id: string
          options: NonNullable<Json>
          poll_type: string
          status: string
          title: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "polls"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_public_page: {
        Args: { p_slug: string; p_username: string }
        Returns: {
          html_content: string
          storage_path: string
          title: string
          updated_at: string
          user_id: string
        }[]
      }
      get_public_system_config: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_quiz_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_quiz_student_result: {
        Args: { p_session_id: string; p_student_name: string }
        Returns: Json
      }
      get_seat_checkin_guest_records: {
        Args: { p_session_id: string }
        Returns: {
          checked_in_at: string
          student_name: string
        }[]
      }
      get_seat_checkin_neighbor_status: {
        Args: { p_names: string[]; p_session_id: string }
        Returns: string[]
      }
      get_seat_checkin_otp: {
        Args: { p_session_id: string; p_token?: string }
        Returns: {
          code: string
          period_seconds: number
          seconds_remaining: number
        }[]
      }
      get_seat_checkin_records_for_owner: {
        Args: { p_session_id: string; p_token: string }
        Returns: {
          checked_in_at: string
          extra_fields: NonNullable<Json>
          id: string
          org: string
          phone: string
          session_id: string
          student_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "seat_checkin_records"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_seat_checkin_seat_data: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_seat_checkin_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_seat_checkin_sessions_by_tokens: {
        Args: { p_tokens: string[] }
        Returns: {
          class_id: string | null
          class_name: string
          created_at: string
          creator_token: string | null
          duration_minutes: number
          ended_at: string | null
          id: string
          otp_enabled: boolean
          otp_period_seconds: number
          otp_secret: string
          scene_config: NonNullable<Json>
          scene_type: string
          seat_data: NonNullable<Json>
          status: string
          student_names: NonNullable<Json>
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "seat_checkin_sessions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_student_checkin_counts_for_owner: {
        Args: { p_from: string; p_student_names: string[]; p_to: string }
        Returns: {
          c: number
          source: string
          student_name: string
        }[]
      }
      get_task_completion_counts_for_owner: {
        Args: { p_from: string; p_student_names: string[]; p_to: string }
        Returns: {
          c: number
          student_name: string
        }[]
      }
      get_task_completion_indexes_for_student: {
        Args: { p_session_id: string; p_student_name: string }
        Returns: {
          task_index: number
        }[]
      }
      get_task_completions_for_owner: {
        Args: { p_session_id: string; p_token?: string }
        Returns: {
          completed_at: string
          id: string
          session_id: string
          student_name: string
          task_index: number
        }[]
        SetofOptions: {
          from: "*"
          to: "task_completions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_task_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_task_sessions_by_tokens: {
        Args: { p_tokens: string[] }
        Returns: {
          created_at: string
          creator_token: string
          id: string
          status: string
          student_names: Json | null
          tasks: NonNullable<Json>
          title: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "task_sessions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_teamwork_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      get_vocab_session_for_student: {
        Args: { p_session_id: string }
        Returns: Json
      }
      has_checkin_record: {
        Args: { p_session_id: string; p_student_name: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_seat_checkin_record: {
        Args: { p_session_id: string; p_student_name: string }
        Returns: boolean
      }
      is_approved_user: { Args: { _user_id: string }; Returns: boolean }
      log_scan_diagnostic: {
        Args: {
          p_attempts: number
          p_elapsed_ms: number
          p_error: string
          p_ios_version: string
          p_ok: boolean
          p_page: string
          p_session_id: string
          p_stage: string
          p_ua: string
          p_wechat_version: string
        }
        Returns: undefined
      }
      manage_board_card: {
        Args: {
          p_action: string
          p_board_id: string
          p_card_id: string
          p_token: string
        }
        Returns: undefined
      }
      match_owned_class_by_roster: {
        Args: { p_names: Json; p_owner: string }
        Returns: string
      }
      merge_seat_checkin_guests: {
        Args: {
          p_seat_data: Json
          p_session_id: string
          p_student_names: Json
          p_token: string
        }
        Returns: undefined
      }
      phone_cast_exchange: {
        Args: {
          p_action: string
          p_key: string
          p_payload?: Json
          p_role: string
          p_room: string
        }
        Returns: Json
      }
      poll_is_active: { Args: { p_poll_id: string }; Returns: boolean }
      reject_user: { Args: { p_user_id: string }; Returns: undefined }
      reject_vocab_set: {
        Args: { p_reason: string; p_set_id: string }
        Returns: undefined
      }
      seat_checkin_otp_code: {
        Args: { p_counter: number; p_secret: string }
        Returns: string
      }
      set_board_roster: {
        Args: {
          p_board_id: string
          p_class_id?: string
          p_student_names: Json
          p_token: string
        }
        Returns: Json
      }
      set_content_class: {
        Args: { p_class_id: string; p_id: string; p_kind: string }
        Returns: undefined
      }
      set_my_username: { Args: { p_username: string }; Returns: undefined }
      submit_quiz_answers: {
        Args: { p_answers: Json; p_session_id: string; p_student_name: string }
        Returns: undefined
      }
      submit_seat_checkin_record: {
        Args: {
          p_extra?: Json
          p_org?: string
          p_otp?: string
          p_phone?: string
          p_session_id: string
          p_student_name: string
        }
        Returns: {
          checked_in_at: string
          extra_fields: Json
          id: string
          org: string
          phone: string
          session_id: string
          student_name: string
        }[]
      }
      submit_vocab_set: { Args: { p_set_id: string }; Returns: undefined }
      task_session_is_active: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      teacher_add_checkin_record: {
        Args: { p_session_id: string; p_student_name: string; p_token: string }
        Returns: {
          checked_in_at: string
          checkin_method: string
          id: string
          session_id: string
          status: string
          student_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "checkin_records"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      teacher_add_seat_checkin_record: {
        Args: { p_session_id: string; p_student_name: string; p_token: string }
        Returns: {
          checked_in_at: string
          extra_fields: NonNullable<Json>
          id: string
          org: string
          phone: string
          session_id: string
          student_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "seat_checkin_records"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      topic_exists: { Args: { p_topic_id: string }; Returns: boolean }
      update_board: {
        Args: {
          p_allow_multiple_submissions?: boolean
          p_background_color?: string
          p_banned_words?: string
          p_board_id: string
          p_columns?: Json
          p_description?: string
          p_is_locked?: boolean
          p_moderation_enabled?: boolean
          p_student_names?: Json
          p_title?: string
          p_token: string
          p_view_mode?: string
        }
        Returns: undefined
      }
      update_checkin_session: {
        Args: { p_session_id: string; p_status?: string; p_token: string }
        Returns: undefined
      }
      update_poll: {
        Args: {
          p_poll_id: string
          p_status?: string
          p_title?: string
          p_token: string
        }
        Returns: undefined
      }
      update_quiz_session:
        | {
            Args: {
              p_session_id: string
              p_status?: string
              p_title?: string
              p_token: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_reveal_answers?: boolean
              p_session_id: string
              p_status?: string
              p_title?: string
              p_token: string
            }
            Returns: undefined
          }
      update_seat_checkin_session: {
        Args: { p_session_id: string; p_status?: string; p_token: string }
        Returns: undefined
      }
      update_task_session: {
        Args: { p_session_id: string; p_status?: string; p_token: string }
        Returns: undefined
      }
      update_topic: {
        Args: { p_title: string; p_token: string; p_topic_id: string }
        Returns: undefined
      }
      update_vocab_session: {
        Args: { p_session_id: string; p_status?: string; p_token: string }
        Returns: undefined
      }
      withdraw_vocab_set: { Args: { p_set_id: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
