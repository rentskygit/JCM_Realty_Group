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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      airtable_lead_links: {
        Row: {
          airtable_hash: string | null
          created_at: string
          lead_stage: string | null
          record_created_at: string | null
          record_id: string
          synced_at: string
          user_id: string
          web_hash: string | null
        }
        ComputedFields: never
        Insert: {
          airtable_hash?: string | null
          created_at?: string
          lead_stage?: string | null
          record_created_at?: string | null
          record_id: string
          synced_at?: string
          user_id: string
          web_hash?: string | null
        }
        Update: {
          airtable_hash?: string | null
          created_at?: string
          lead_stage?: string | null
          record_created_at?: string | null
          record_id?: string
          synced_at?: string
          user_id?: string
          web_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airtable_lead_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      airtable_leads_state: {
        Row: {
          full_cursor: string | null
          full_done_at: string | null
          full_started_at: string | null
          id: number
          modified_since: string | null
          running_since: string | null
        }
        ComputedFields: never
        Insert: {
          full_cursor?: string | null
          full_done_at?: string | null
          full_started_at?: string | null
          id?: number
          modified_since?: string | null
          running_since?: string | null
        }
        Update: {
          full_cursor?: string | null
          full_done_at?: string | null
          full_started_at?: string | null
          id?: number
          modified_since?: string | null
          running_since?: string | null
        }
        Relationships: [
        ]
      }
      api_keys: {
        Row: {
          access: string
          company_id: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          key_hash: string
          last_used_at: string | null
          last_used_ip: string | null
          name: string
          prefix: string
          revoked_at: string | null
          revoked_by: string | null
        }
        ComputedFields: never
        Insert: {
          access: string
          company_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash: string
          last_used_at?: string | null
          last_used_ip?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Update: {
          access?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          key_hash?: string
          last_used_at?: string | null
          last_used_ip?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          revoked_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_request_logs: {
        Row: {
          company_id: string | null
          created_at: string
          duration_ms: number | null
          id: number
          ip: string | null
          key_id: string | null
          method: string
          path: string
          status: number
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: never
          ip?: string | null
          key_id?: string | null
          method: string
          path: string
          status: number
        }
        Update: {
          company_id?: string | null
          created_at?: string
          duration_ms?: number | null
          id?: never
          ip?: string | null
          key_id?: string | null
          method?: string
          path?: string
          status?: number
        }
        Relationships: []
      }
      airtable_property_links: {
        Row: {
          airtable_hash: string | null
          airtable_modified_at: string | null
          airtable_status: string | null
          application_url: string | null
          created_at: string
          listing_url: string | null
          property_id: string | null
          record_id: string
          synced_at: string
          tt_property_id: number | null
          web_hash: string | null
        }
        ComputedFields: never
        Insert: {
          airtable_hash?: string | null
          airtable_modified_at?: string | null
          airtable_status?: string | null
          application_url?: string | null
          created_at?: string
          listing_url?: string | null
          property_id?: string | null
          record_id: string
          synced_at?: string
          tt_property_id?: number | null
          web_hash?: string | null
        }
        Update: {
          airtable_hash?: string | null
          airtable_modified_at?: string | null
          airtable_status?: string | null
          application_url?: string | null
          created_at?: string
          listing_url?: string | null
          property_id?: string | null
          record_id?: string
          synced_at?: string
          tt_property_id?: number | null
          web_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airtable_property_links_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      airtable_qualification_links: {
        Row: {
          airtable_hash: string | null
          created_at: string
          qualification_id: string
          record_id: string
          synced_at: string
          web_hash: string | null
        }
        ComputedFields: never
        Insert: {
          airtable_hash?: string | null
          created_at?: string
          qualification_id: string
          record_id: string
          synced_at?: string
          web_hash?: string | null
        }
        Update: {
          airtable_hash?: string | null
          created_at?: string
          qualification_id?: string
          record_id?: string
          synced_at?: string
          web_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "airtable_qualification_links_qualification_id_fkey"
            columns: ["qualification_id"]
            isOneToOne: true
            referencedRelation: "qualifications"
            referencedColumns: ["id"]
          },
        ]
      }
      airtable_qualifications_state: {
        Row: {
          full_cursor: string | null
          full_done_at: string | null
          full_started_at: string | null
          id: number
          import_done: boolean
          modified_since: string | null
          running_since: string | null
        }
        ComputedFields: never
        Insert: {
          full_cursor?: string | null
          full_done_at?: string | null
          full_started_at?: string | null
          id?: number
          import_done?: boolean
          modified_since?: string | null
          running_since?: string | null
        }
        Update: {
          full_cursor?: string | null
          full_done_at?: string | null
          full_started_at?: string | null
          id?: number
          import_done?: boolean
          modified_since?: string | null
          running_since?: string | null
        }
        Relationships: []
      }
      airtable_sync_runs: {
        Row: {
          created_airtable: number
          errors: Json
          finished_at: string | null
          id: string
          imported: number
          ok: boolean | null
          pending: number
          started_at: string
          trigger: string
          updated_airtable: number
          updated_web: number
        }
        ComputedFields: never
        Insert: {
          created_airtable?: number
          errors?: Json
          finished_at?: string | null
          id?: string
          imported?: number
          ok?: boolean | null
          pending?: number
          started_at?: string
          trigger: string
          updated_airtable?: number
          updated_web?: number
        }
        Update: {
          created_airtable?: number
          errors?: Json
          finished_at?: string | null
          id?: string
          imported?: number
          ok?: boolean | null
          pending?: number
          started_at?: string
          trigger?: string
          updated_airtable?: number
          updated_web?: number
        }
        Relationships: [
        ]
      }
      airtable_sync_state: {
        Row: {
          id: number
          running_since: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          running_since?: string | null
        }
        Update: {
          id?: number
          running_since?: string | null
        }
        Relationships: [
        ]
      }
      application_documents: {
        Row: {
          category: string
          created_at: string
          file_name: string
          id: string
          mime_type: string
          size_bytes: number
          sort_order: number
          storage_path: string
          uploaded_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          file_name: string
          id?: string
          mime_type: string
          size_bytes: number
          sort_order?: number
          storage_path: string
          uploaded_by?: string | null
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string
          size_bytes?: number
          sort_order?: number
          storage_path?: string
          uploaded_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          created_at: string | null
          data: NonNullable<Json>
          id: string
          last_edited_by: string | null
          submitted_at: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          data?: NonNullable<Json>
          id?: string
          last_edited_by?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          data?: NonNullable<Json>
          id?: string
          last_edited_by?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "applications_last_edited_by_fkey"
            columns: ["last_edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          company_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          company_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          company_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notes: {
        Row: {
          author_id: string | null
          body: string
          client_id: string
          company_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          client_id: string
          company_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          client_id?: string
          company_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_accounts: {
        Row: {
          activated_at: string | null
          code_attempts: number
          code_email: string | null
          code_expires_at: string | null
          code_hash: string | null
          codes_sent: number
          codes_window_start: string | null
          created_at: string
          login_phone: string | null
          pending: boolean
          placeholder_email: boolean
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          code_attempts?: number
          code_email?: string | null
          code_expires_at?: string | null
          code_hash?: string | null
          codes_sent?: number
          codes_window_start?: string | null
          created_at?: string
          login_phone?: string | null
          pending?: boolean
          placeholder_email?: boolean
          source?: string
          user_id: string
        }
        Update: {
          activated_at?: string | null
          code_attempts?: number
          code_email?: string | null
          code_expires_at?: string | null
          code_hash?: string | null
          codes_sent?: number
          codes_window_start?: string | null
          created_at?: string
          login_phone?: string | null
          pending?: boolean
          placeholder_email?: boolean
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_pipeline: {
        Row: {
          client_id: string
          company_id: string
          rented_property_id: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          company_id: string
          rented_property_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          client_id?: string
          company_id?: string
          rented_property_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_pipeline_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_pipeline_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_pipeline_rented_property_id_fkey"
            columns: ["rented_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_pipeline_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_status_events: {
        Row: {
          changed_by: string | null
          client_id: string
          company_id: string
          created_at: string
          id: string
          property_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          client_id: string
          company_id: string
          created_at?: string
          id?: string
          property_id?: string | null
          status: string
        }
        Update: {
          changed_by?: string | null
          client_id?: string
          company_id?: string
          created_at?: string
          id?: string
          property_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_status_events_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_status_events_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_status_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_status_events_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_operator: boolean
          logo_path: string | null
          name: string
          phone: string | null
          receives_new_clients: boolean
          slug: string
          state: string | null
          status: string
          type: string
          updated_at: string
          website: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_operator?: boolean
          logo_path?: string | null
          name: string
          phone?: string | null
          receives_new_clients?: boolean
          slug: string
          state?: string | null
          status?: string
          type?: string
          updated_at?: string
          website?: string | null
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_operator?: boolean
          logo_path?: string | null
          name?: string
          phone?: string | null
          receives_new_clients?: boolean
          slug?: string
          state?: string | null
          status?: string
          type?: string
          updated_at?: string
          website?: string | null
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_clients: {
        Row: {
          assigned_adviser_id: string | null
          client_id: string
          company_id: string
          created_at: string
          property_of_interest_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          assigned_adviser_id?: string | null
          client_id: string
          company_id: string
          created_at?: string
          property_of_interest_id?: string | null
          source?: string
        }
        Update: {
          assigned_adviser_id?: string | null
          client_id?: string
          company_id?: string
          created_at?: string
          property_of_interest_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_clients_assigned_adviser_id_fkey"
            columns: ["assigned_adviser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_clients_property_of_interest_id_fkey"
            columns: ["property_of_interest_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      company_module_settings: {
        Row: { company_id: string; enabled: boolean; module_key: string; updated_at: string }
        Insert: { company_id: string; enabled: boolean; module_key: string; updated_at?: string }
        Update: { company_id?: string; enabled?: boolean; module_key?: string; updated_at?: string }
        Relationships: []
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          is_owner: boolean
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          is_owner?: boolean
          role: string
          status?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          is_owner?: boolean
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_members_company_id_role_fkey"
            columns: ["company_id", "role"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["company_id", "slug"]
          },
          {
            foreignKeyName: "company_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      company_role_modules: {
        Row: {
          company_id: string
          created_at: string
          module_key: string
          role: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          module_key: string
          role: string
        }
        Update: {
          company_id?: string
          created_at?: string
          module_key?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_role_modules_company_id_role_fkey"
            columns: ["company_id", "role"]
            isOneToOne: false
            referencedRelation: "company_roles"
            referencedColumns: ["company_id", "slug"]
          },
          {
            foreignKeyName: "company_role_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
        ]
      }
      company_roles: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          is_active: boolean
          is_system: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          is_active?: boolean
          is_system?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          is_active?: boolean
          is_system?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          is_active: boolean
          key: string
          name: string
          parent_key: string | null
          partner_allowed: boolean
          path: string | null
          platform_only: boolean
          show_in_menu: boolean
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          is_active?: boolean
          key: string
          name: string
          parent_key?: string | null
          partner_allowed?: boolean
          path?: string | null
          platform_only?: boolean
          show_in_menu?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          is_active?: boolean
          key?: string
          name?: string
          parent_key?: string | null
          partner_allowed?: boolean
          path?: string | null
          platform_only?: boolean
          show_in_menu?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "modules_parent_key_fkey"
            columns: ["parent_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
        ]
      }
      partner_inquiries: {
        Row: {
          cities: string | null
          company_id: string | null
          company_name: string
          company_type: string
          contact_name: string
          created_at: string
          email: string
          handled_at: string | null
          handled_by: string | null
          id: string
          message: string | null
          phone: string
          status: string
          units: number | null
        }
        ComputedFields: never
        Insert: {
          cities?: string | null
          company_id?: string | null
          company_name: string
          company_type: string
          contact_name: string
          created_at?: string
          email: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message?: string | null
          phone: string
          status?: string
          units?: number | null
        }
        Update: {
          cities?: string | null
          company_id?: string | null
          company_name?: string
          company_type?: string
          contact_name?: string
          created_at?: string
          email?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          message?: string | null
          phone?: string
          status?: string
          units?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_inquiries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_inquiries_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          assigned_adviser_id: string | null
          can_view_all_showings: boolean | null
          created_at: string | null
          email: string | null
          id: string
          is_super_admin: boolean | null
          name: string | null
          phone: string | null
          property_of_interest_id: string | null
          role: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_adviser_id?: string | null
          can_view_all_showings?: boolean | null
          created_at?: string | null
          email?: string | null
          id: string
          is_super_admin?: boolean | null
          name?: string | null
          phone?: string | null
          property_of_interest_id?: string | null
          role?: string
          updated_at?: string | null
        }
        Update: {
          assigned_adviser_id?: string | null
          can_view_all_showings?: boolean | null
          created_at?: string | null
          email?: string | null
          id?: string
          is_super_admin?: boolean | null
          name?: string | null
          phone?: string | null
          property_of_interest_id?: string | null
          role?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_assigned_adviser_id_fkey"
            columns: ["assigned_adviser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_property_of_interest_id_fkey"
            columns: ["property_of_interest_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          address: string
          allow_cats: boolean | null
          allow_eviction_older_than_5_years: boolean | null
          allow_large_dogs: boolean | null
          allow_small_dogs: boolean | null
          available_date: string | null
          bathrooms: string | null
          category_id: string | null
          city: string | null
          company_id: string
          cooling_system_id: string | null
          created_at: string | null
          deposit: number | null
          description: string | null
          heating_system_id: string | null
          id: string
          income_to_rent_ratio: number | null
          internal_restrictions: string | null
          latitude: number | null
          laundry_id: string | null
          lease_term_id: string | null
          longitude: number | null
          max_pets: number | null
          parking_spot: string | null
          parking_type_id: string | null
          pet_friendly: boolean | null
          rent: number | null
          restrictions: string | null
          slug: string
          small_dog_max_weight: number | null
          square_feet: number | null
          state: string | null
          status: string
          unit_type: string
          updated_at: string | null
          views_count: number | null
          virtual_tour_url: string | null
          zip_code: string
        }
        ComputedFields: never
        Insert: {
          address: string
          allow_cats?: boolean | null
          allow_eviction_older_than_5_years?: boolean | null
          allow_large_dogs?: boolean | null
          allow_small_dogs?: boolean | null
          available_date?: string | null
          bathrooms?: string | null
          category_id?: string | null
          city?: string | null
          company_id: string
          cooling_system_id?: string | null
          created_at?: string | null
          deposit?: number | null
          description?: string | null
          heating_system_id?: string | null
          id?: string
          income_to_rent_ratio?: number | null
          internal_restrictions?: string | null
          latitude?: number | null
          laundry_id?: string | null
          lease_term_id?: string | null
          longitude?: number | null
          max_pets?: number | null
          parking_spot?: string | null
          parking_type_id?: string | null
          pet_friendly?: boolean | null
          rent?: number | null
          restrictions?: string | null
          slug: string
          small_dog_max_weight?: number | null
          square_feet?: number | null
          state?: string | null
          status?: string
          unit_type: string
          updated_at?: string | null
          views_count?: number | null
          virtual_tour_url?: string | null
          zip_code: string
        }
        Update: {
          address?: string
          allow_cats?: boolean | null
          allow_eviction_older_than_5_years?: boolean | null
          allow_large_dogs?: boolean | null
          allow_small_dogs?: boolean | null
          available_date?: string | null
          bathrooms?: string | null
          category_id?: string | null
          city?: string | null
          company_id?: string
          cooling_system_id?: string | null
          created_at?: string | null
          deposit?: number | null
          description?: string | null
          heating_system_id?: string | null
          id?: string
          income_to_rent_ratio?: number | null
          internal_restrictions?: string | null
          latitude?: number | null
          laundry_id?: string | null
          lease_term_id?: string | null
          longitude?: number | null
          max_pets?: number | null
          parking_spot?: string | null
          parking_type_id?: string | null
          pet_friendly?: boolean | null
          rent?: number | null
          restrictions?: string | null
          slug?: string
          small_dog_max_weight?: number | null
          square_feet?: number | null
          state?: string | null
          status?: string
          unit_type?: string
          updated_at?: string | null
          views_count?: number | null
          virtual_tour_url?: string | null
          zip_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "property_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_cooling_system_id_fkey"
            columns: ["cooling_system_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_heating_system_id_fkey"
            columns: ["heating_system_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_laundry_id_fkey"
            columns: ["laundry_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_lease_term_id_fkey"
            columns: ["lease_term_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_parking_type_id_fkey"
            columns: ["parking_type_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
        ]
      }
      property_amenities: {
        Row: {
          option_id: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          option_id: string
          property_id: string
        }
        Update: {
          option_id?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_amenities_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_amenities_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_applications: {
        Row: {
          application_id: string | null
          client_id: string
          company_id: string
          decided_at: string | null
          decided_by: string | null
          id: string
          jcm_note: string | null
          owner_note: string | null
          property_id: string
          sent_at: string
          sent_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          client_id: string
          company_id: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          jcm_note?: string | null
          owner_note?: string | null
          property_id: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          application_id?: string | null
          client_id?: string
          company_id?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          jcm_note?: string | null
          owner_note?: string | null
          property_id?: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_applications_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_applications_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_applications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_applications_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_applications_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      property_categories: {
        Row: {
          company_id: string
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          slug: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          sort_order?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "property_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      property_images: {
        Row: {
          created_at: string | null
          id: string
          image_path: string
          is_primary: boolean | null
          property_id: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          image_path: string
          is_primary?: boolean | null
          property_id: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          image_path?: string
          is_primary?: boolean | null
          property_id?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "property_images_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_options: {
        Row: {
          created_at: string | null
          group_name: string
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          slug: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          group_name: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string | null
          group_name?: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      property_utilities: {
        Row: {
          option_id: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          option_id: string
          property_id: string
        }
        Update: {
          option_id?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_utilities_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "property_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_utilities_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_videos: {
        Row: {
          created_at: string | null
          id: string
          property_id: string
          sort_order: number | null
          title: string | null
          video_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          property_id: string
          sort_order?: number | null
          title?: string | null
          video_path: string
        }
        Update: {
          created_at?: string | null
          id?: string
          property_id?: string
          sort_order?: number | null
          title?: string | null
          video_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_videos_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_views: {
        Row: {
          id: string
          ip_address: string | null
          property_id: string
          user_agent: string | null
          user_id: string | null
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          ip_address?: string | null
          property_id: string
          user_agent?: string | null
          user_id?: string | null
          viewed_at?: string | null
        }
        Update: {
          id?: string
          ip_address?: string | null
          property_id?: string
          user_agent?: string | null
          user_id?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_views_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_views_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      qualification_drafts: {
        Row: {
          data: Json
          page: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data?: Json
          page?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          data?: Json
          page?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      qualifications: {
        Row: {
          company_id: string | null
          created_at: string | null
          data: NonNullable<Json>
          id: string
          last_edited_by: string | null
          submitted_at: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string | null
          data?: NonNullable<Json>
          id?: string
          last_edited_by?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string | null
          data?: NonNullable<Json>
          id?: string
          last_edited_by?: string | null
          submitted_at?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualifications_last_edited_by_fkey"
            columns: ["last_edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_modules: {
        Row: {
          created_at: string
          module_key: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          module_key: string
          role: string
        }
        Update: {
          created_at?: string
          module_key?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "role_modules_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["slug"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          is_active: boolean
          is_system: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          is_active?: boolean
          is_system?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          is_active?: boolean
          is_system?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      showings: {
        Row: {
          company_id: string
          created_at: string | null
          id: string
          notes: string | null
          property_id: string
          showing_date: string
          showing_time: string
          status: string | null
          time_order: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          id?: string
          notes?: string | null
          property_id: string
          showing_date: string
          showing_time: string
          status?: string | null
          time_order?: never
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string | null
          id?: string
          notes?: string | null
          property_id?: string
          showing_date?: string
          showing_time?: string
          status?: string | null
          time_order?: never
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_module_overrides: {
        Row: {
          created_at: string
          granted: boolean
          module_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted: boolean
          module_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted?: boolean
          module_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_module_overrides_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_fkey"
            columns: ["role"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["slug"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      airtable_leads_begin: { Args: Record<PropertyKey, never>; Returns: boolean }
      airtable_leads_end: { Args: Record<PropertyKey, never>; Returns: undefined }
      airtable_qualifications_begin: { Args: Record<PropertyKey, never>; Returns: boolean }
      airtable_qualifications_end: { Args: Record<PropertyKey, never>; Returns: undefined }
      airtable_sync_begin: { Args: Record<PropertyKey, never>; Returns: boolean }
      airtable_sync_end: { Args: Record<PropertyKey, never>; Returns: undefined }
      apply_property_images: {
        Args: {
          p_delete_ids: string[]
          p_paths: string[]
          p_property_id: string
        }
        Returns: string[]
      }
      assign_client: {
        Args: {
          p_actor: string
          p_agent_id: string
          p_client_id: string
          p_company?: string
          p_property_id: string
        }
        Returns: undefined
      }
      audit_write: {
        Args: {
          p_action: string
          p_actor: string
          p_company: string
          p_details: Json
          p_entity: string
          p_entity_id: string
        }
        Returns: undefined
      }
      bump_client_status: { Args: { p_client: string }; Returns: undefined }
      can_manage_property_media: { Args: { _name: string }; Returns: boolean }
      can_see_client: { Args: { _client: string }; Returns: boolean }
      client_action_company: {
        Args: {
          p_actor: string
          p_client: string
          p_company: string
          p_property: string
        }
        Returns: string
      }
      client_derived_status: {
        Args: { p_client: string; p_company: string }
        Returns: string
      }
      client_status_rank: { Args: { p_status: string }; Returns: number }
      create_property_form: {
        Args: { p_amenities: string[]; p_payload: Json; p_utilities: string[] }
        Returns: string
      }
      default_company: { Args: Record<PropertyKey, never>; Returns: string }
      has_company_module: {
        Args: { _company: string; _module: string }
        Returns: boolean
      }
      has_module: { Args: { _module: string; _uid: string }; Returns: boolean }
      company_api_enabled: { Args: { _company: string }; Returns: boolean }
      phone_login_emails: { Args: { p_phone: string }; Returns: string[] }
      scoped_applications: {
        Args: { p_company: string | null; p_search?: string | null }
        Returns: Database["public"]["Tables"]["applications"]["Row"][]
        SetofOptions: { from: "*"; to: "applications"; isOneToOne: false; isSetofReturn: true }
      }
      scoped_qualifications: {
        Args: { p_company: string | null; p_search?: string | null }
        Returns: Database["public"]["Tables"]["qualifications"]["Row"][]
        SetofOptions: { from: "*"; to: "qualifications"; isOneToOne: false; isSetofReturn: true }
      }
      has_role: { Args: { _role: string; _uid: string }; Returns: boolean }
      is_admin:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { _uid: string }; Returns: boolean }
      is_company_colleague: { Args: { _user: string }; Returns: boolean }
      is_company_member: { Args: { _company: string }; Returns: boolean }
      is_platform_admin: { Args: { _uid: string }; Returns: boolean }
      is_staff:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { _uid: string }; Returns: boolean }
      list_clients_page_v2: {
        Args: { p_actor: string; p_company?: string; p_filters: Json; p_page?: number }
        Returns: Json
      }
      list_clients_page: {
        Args: {
          p_actor: string
          p_agent?: string
          p_company?: string
          p_page?: number
          p_property?: string
          p_search?: string
          p_status?: string
        }
        Returns: Json
      }
      list_showing_clients_page: {
        Args: {
          p_actor: string
          p_adviser?: string
          p_company?: string
          p_min?: number
          p_page?: number
          p_search?: string
          p_sort?: string
        }
        Returns: Json
      }
      manage_access: {
        Args: { p_action: string; p_actor: string; p_data: Json }
        Returns: Json
      }
      manage_showing_staff: {
        Args: { p_action: string; p_actor: string; p_data: Json }
        Returns: string
      }
      my_company_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_modules: { Args: Record<PropertyKey, never>; Returns: string[] }
      property_view_stats: { Args: { p_property_id: string }; Returns: Json }
      release_property_rental: {
        Args: { p_actor: string; p_new_status: string; p_property_id: string }
        Returns: Json
      }
      resolve_actor_company: {
        Args: { p_actor: string; p_requested: string }
        Returns: string
      }
      save_property_form: {
        Args: {
          p_amenities: string[]
          p_id: string
          p_payload: Json
          p_utilities: string[]
        }
        Returns: string
      }
      save_staff_application: {
        Args: {
          p_actor: string
          p_company?: string
          p_data: Json
          p_id: string
          p_user_id: string
        }
        Returns: string
      }
      save_staff_qualification: {
        Args: {
          p_actor: string
          p_company?: string
          p_confirm_overwrite?: boolean
          p_data: Json
          p_id: string
          p_user_id: string
        }
        Returns: string
      }
      decide_property_application: {
        Args: { p_actor: string; p_decision: string; p_id: string; p_note: string }
        Returns: undefined
      }
      operator_company: { Args: Record<PropertyKey, never>; Returns: string }
      save_company_with_owner: {
        Args: { p_actor: string; p_data: Json; p_id: string; p_owner: string }
        Returns: string
      }
      send_property_application: {
        Args: { p_actor: string; p_client: string; p_note: string; p_property: string }
        Returns: string
      }
      withdraw_property_application: {
        Args: { p_actor: string; p_id: string }
        Returns: undefined
      }
      work_company: { Args: { _property: string }; Returns: string }
      save_company: {
        Args: { p_actor: string; p_data: Json; p_id: string }
        Returns: string
      }
      set_company_owner: {
        Args: { p_actor: string; p_company: string; p_user: string }
        Returns: undefined
      }
      set_client_adviser: {
        Args: {
          p_actor: string
          p_agent_id: string
          p_client_id: string
          p_company?: string
        }
        Returns: undefined
      }
      set_client_property: {
        Args: {
          p_actor: string
          p_client_id: string
          p_company?: string
          p_property_id: string
        }
        Returns: undefined
      }
      set_client_status: {
        Args: {
          p_actor: string
          p_client_id: string
          p_company?: string
          p_property_id: string
          p_status: string
        }
        Returns: Json
      }
      track_property_view: {
        Args: {
          p_ip: string
          p_property_id: string
          p_user_agent: string
          p_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
