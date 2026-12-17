// AVOID UPDATING THIS FILE DIRECTLY. It is automatically generated.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.2'
  }
  public: {
    Tables: {
      categorias: {
        Row: {
          cor: string
          created_at: string
          descricao: string | null
          id: string
          nome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cor?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          user_id: string
        }
        Update: {
          cor?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          user_id?: string
        }
        Relationships: []
      }
      configuracoes: {
        Row: {
          api_key: string | null
          created_at: string
          id: string
          provedor_ia: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          created_at?: string
          id?: string
          provedor_ia?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          api_key?: string | null
          created_at?: string
          id?: string
          provedor_ia?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      configuracoes_globais: {
        Row: {
          chave: string
          updated_at: string
          updated_by: string | null
          valor: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          chave: string
          updated_at?: string
          updated_by?: string | null
          valor?: NonNullable<Json>
        }
        Update: {
          chave?: string
          updated_at?: string
          updated_by?: string | null
          valor?: NonNullable<Json>
        }
        Relationships: []
      }
      contas: {
        Row: {
          created_at: string
          id: string
          instituicao: string
          nome: string
          saldo_real: number | null
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instituicao: string
          nome: string
          saldo_real?: number | null
          tipo: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          instituicao?: string
          nome?: string
          saldo_real?: number | null
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      investimentos: {
        Row: {
          created_at: string
          data_aplicacao: string
          id: string
          indexador: string
          instituicao: string
          nome: string
          objetivo: string
          tipo_produto: string
          user_id: string
          valor_aplicado: number
          valor_atual: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_aplicacao?: string
          id?: string
          indexador: string
          instituicao: string
          nome: string
          objetivo: string
          tipo_produto: string
          user_id: string
          valor_aplicado?: number
          valor_atual?: number
        }
        Update: {
          created_at?: string
          data_aplicacao?: string
          id?: string
          indexador?: string
          instituicao?: string
          nome?: string
          objetivo?: string
          tipo_produto?: string
          user_id?: string
          valor_aplicado?: number
          valor_atual?: number
        }
        Relationships: []
      }
      limites_credito: {
        Row: {
          atualizado_em: string
          created_at: string
          id: string
          limite_total: number
          limite_utilizado: number
          produto: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          created_at?: string
          id?: string
          limite_total?: number
          limite_utilizado?: number
          produto: string
          user_id: string
        }
        Update: {
          atualizado_em?: string
          created_at?: string
          id?: string
          limite_total?: number
          limite_utilizado?: number
          produto?: string
          user_id?: string
        }
        Relationships: []
      }
      orcamentos: {
        Row: {
          ano: number
          categoria: string
          created_at: string
          id: string
          limite: number
          mes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          categoria: string
          created_at?: string
          id?: string
          limite?: number
          mes: number
          user_id: string
        }
        Update: {
          ano?: number
          categoria?: string
          created_at?: string
          id?: string
          limite?: number
          mes?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ativo: boolean
          created_at: string
          email: string
          id: string
          nome: string
          plano: string
          role: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          email?: string
          id: string
          nome?: string
          plano?: string
          role?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string
          id?: string
          nome?: string
          plano?: string
          role?: string
        }
        Relationships: []
      }
      regras_categorizacao: {
        Row: {
          categoria: string
          created_at: string
          descricao: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          descricao: string
          id?: string
          user_id: string
        }
        Update: {
          categoria?: string
          created_at?: string
          descricao?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      transacoes: {
        Row: {
          categoria: string
          conta_id: string | null
          created_at: string
          data: string
          descricao: string
          id: string
          origem: string
          parcela_atual: number | null
          parcela_total: number | null
          status: string
          tipo: string
          user_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          conta_id?: string | null
          created_at?: string
          data?: string
          descricao: string
          id?: string
          origem?: string
          parcela_atual?: number | null
          parcela_total?: number | null
          status?: string
          tipo: string
          user_id: string
          valor: number
        }
        Update: {
          categoria?: string
          conta_id?: string | null
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          origem?: string
          parcela_atual?: number | null
          parcela_total?: number | null
          status?: string
          tipo?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: 'transacoes_conta_id_fkey'
            columns: ['conta_id']
            isOneToOne: false
            referencedRelation: 'contas'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      obter_configuracao_ia: {
        Args: { p_encryption_secret: string; p_user_id: string }
        Returns: {
          api_key: string
          has_key: boolean
          provedor_ia: string
        }[]
      }
      salvar_configuracao_ia: {
        Args: {
          p_api_key: string
          p_encryption_secret: string
          p_provedor: string
        }
        Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
