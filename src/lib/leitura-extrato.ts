import * as XLSX from 'xlsx'

// Utilitários de leitura de arquivos de extrato (PDF, CSV, Excel)

export function ehExcel(file: File): boolean {
  const nome = file.name.toLowerCase()
  return nome.endsWith('.xls') || nome.endsWith('.xlsx')
}

export function ehPdf(file: File): boolean {
  return file.name.toLowerCase().endsWith('.pdf')
}

// Lê todas as abas do Excel e devolve somente as linhas preenchidas, em formato CSV (separador ;)
export async function lerExcelParaTexto(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const blocos: string[] = []

  for (const nomeAba of workbook.SheetNames) {
    const planilha = workbook.Sheets[nomeAba]
    if (!planilha) continue

    const linhas = XLSX.utils.sheet_to_json<unknown[]>(planilha, {
      header: 1,
      blankrows: false,
      defval: '',
      raw: false,
    })

    const linhasCsv: string[] = []
    for (const linha of linhas) {
      const celulas = (Array.isArray(linha) ? linha : []).map((c) => String(c ?? '').trim())
      let ultima = celulas.length - 1
      while (ultima >= 0 && celulas[ultima] === '') ultima--
      if (ultima < 0) continue
      linhasCsv.push(celulas.slice(0, ultima + 1).join(';'))
    }

    if (linhasCsv.length > 0) {
      blocos.push(`=== Aba: ${nomeAba} ===\n${linhasCsv.join('\n')}`)
    }
  }

  return blocos.join('\n\n')
}

// Converte o arquivo em Base64 (sem prefixo data:) para envio inline ao Gemini
export async function arquivoParaBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binario = ''
  const TAMANHO_BLOCO = 0x8000
  for (let i = 0; i < bytes.length; i += TAMANHO_BLOCO) {
    binario += String.fromCharCode(...bytes.subarray(i, i + TAMANHO_BLOCO))
  }
  return btoa(binario)
}

// Extração de texto do PDF (usada apenas como texto de apoio / caminho do provedor OpenAI)
export async function extrairTextoPdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()

  // Se pdfjsLib estiver disponível no objeto window
  try {
    const pdfjsLib = (window as any).pdfjsLib
    if (pdfjsLib?.getDocument) {
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
      const pdf = await loadingTask.promise
      let textoCompleto = ''

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum)
        const content = await page.getTextContent()
        const strings = content.items.map((item: any) => item.str)
        textoCompleto += strings.join(' ') + '\n'
      }
      return textoCompleto
    }
  } catch (e) {
    console.warn('Fallback para leitura de texto bruto do PDF:', e)
  }

  // Fallback robusto: decodificação de fluxos e strings legíveis do PDF
  const decoder = new TextDecoder('latin1')
  const raw = decoder.decode(arrayBuffer)
  const textMatches = raw.match(/\(([^()]{2,})\)/g) || []
  if (textMatches.length > 0) {
    const cleanTexts = textMatches.map((m) => m.slice(1, -1).trim()).filter(Boolean)
    return cleanTexts.join(' ')
  }

  const matches = raw.match(/[a-zA-Z0-9À-ÿ\s.,/\-:+*]{4,}/g) || []
  return matches.join(' ')
}
