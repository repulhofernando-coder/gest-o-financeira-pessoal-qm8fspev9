import { createContext, useContext, useState, ReactNode } from 'react'
import { TipoPeriodo } from '@/lib/periodo'

interface FiltroContextType {
  mes: number
  ano: number
  contaId: string // 'todas' or specific uuid
  periodo: TipoPeriodo
  setMes: (mes: number) => void
  setAno: (ano: number) => void
  setContaId: (contaId: string) => void
  setPeriodo: (periodo: TipoPeriodo) => void
}

const FiltroContext = createContext<FiltroContextType | undefined>(undefined)

export const useFiltro = () => {
  const context = useContext(FiltroContext)
  if (!context) throw new Error('useFiltro must be used within a FiltroProvider')
  return context
}

export const FiltroProvider = ({ children }: { children: ReactNode }) => {
  const hoje = new Date()
  const [mes, setMes] = useState<number>(hoje.getMonth() + 1)
  const [ano, setAno] = useState<number>(hoje.getFullYear())
  const [contaId, setContaId] = useState<string>('todas')
  const [periodo, setPeriodo] = useState<TipoPeriodo>('mensal')

  return (
    <FiltroContext.Provider
      value={{ mes, ano, contaId, periodo, setMes, setAno, setContaId, setPeriodo }}
    >
      {children}
    </FiltroContext.Provider>
  )
}
