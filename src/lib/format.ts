export function formatMoeda(valor: number | null | undefined): string {
  const num = Number(valor ?? 0)
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num)
}

export function formatDataBR(dataIso: string | null | undefined): string {
  if (!dataIso) return '-'
  const parts = dataIso.split('-')
  if (parts.length === 3) {
    const [ano, mes, dia] = parts
    return `${dia.padStart(2, '0')}/${mes.padStart(2, '0')}/${ano}`
  }
  const date = new Date(dataIso)
  if (isNaN(date.getTime())) return dataIso
  return new Intl.DateTimeFormat('pt-BR').format(date)
}

export const MESES_PT_BR = [
  { valor: 1, nome: 'Janeiro', abrev: 'Jan' },
  { valor: 2, nome: 'Fevereiro', abrev: 'Fev' },
  { valor: 3, nome: 'Março', abrev: 'Mar' },
  { valor: 4, nome: 'Abril', abrev: 'Abr' },
  { valor: 5, nome: 'Maio', abrev: 'Mai' },
  { valor: 6, nome: 'Junho', abrev: 'Jun' },
  { valor: 7, nome: 'Julho', abrev: 'Jul' },
  { valor: 8, nome: 'Agosto', abrev: 'Ago' },
  { valor: 9, nome: 'Setembro', abrev: 'Set' },
  { valor: 10, nome: 'Outubro', abrev: 'Out' },
  { valor: 11, nome: 'Novembro', abrev: 'Nov' },
  { valor: 12, nome: 'Dezembro', abrev: 'Dez' },
]
