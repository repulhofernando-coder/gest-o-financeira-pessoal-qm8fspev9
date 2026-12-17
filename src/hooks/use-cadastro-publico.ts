import { useEffect, useState } from 'react'
import { configuracoesGlobaisService } from '@/services/admin'

// Estado do cadastro público (configuração global). Falha ou carregamento = fechado.
export function useCadastroPublico() {
  const [ativo, setAtivo] = useState(false)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    let cancelado = false
    configuracoesGlobaisService
      .cadastroPublicoAtivo()
      .then((valor) => {
        if (!cancelado) setAtivo(valor)
      })
      .catch(() => {
        if (!cancelado) setAtivo(false)
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [])

  return { ativo, carregando }
}
