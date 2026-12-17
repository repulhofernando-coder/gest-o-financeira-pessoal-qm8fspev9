import { createContext, useContext, useState, ReactNode } from 'react'

interface FiltroContextType {
  mes: number
  ano: number
  contaId: string // 'todas' or specific uuid
  setMes: (mes: number) => void
  setAno: (ano: number) => void
  setContaId: (contaId: string) => void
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

  return (
    <FiltroContext.Provider value={{ mes, ano, contaId, setMes, setAno, setContaId }}>
      {children}
    </FiltroContext.Provider>
  )
}
