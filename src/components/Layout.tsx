import { useState, useRef, useEffect } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ArrowLeftRight,
  TrendingUp,
  PieChart,
  Target,
  Settings,
  Plus,
  LogOut,
  Menu,
  Wallet,
  Coins,
  ShieldCheck,
  Tags,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useAuth } from '@/hooks/use-auth'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ModalTransacao } from '@/components/ModalTransacao'
import { FiltroProvider, useFiltro } from '@/hooks/use-filtro'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { contasService } from '@/services/api'
import { Conta } from '@/types/models'
import { MESES_PT_BR } from '@/lib/format'
import { OPCOES_PERIODO, TipoPeriodo } from '@/lib/periodo'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transacoes', label: 'Transações', icon: ArrowLeftRight },
  { to: '/analise', label: 'Análise & IA', icon: TrendingUp },
  { to: '/investimentos', label: 'Investimentos', icon: PieChart },
  { to: '/orcamentos', label: 'Orçamentos', icon: Target },
  { to: '/categorias', label: 'Categorias', icon: Tags },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
  { to: '/admin', label: 'Administração', icon: ShieldCheck, apenasAdmin: true },
]

function TopbarFiltros() {
  const { mes, setMes, ano, setAno, contaId, setContaId, periodo, setPeriodo } = useFiltro()
  const [contas, setContas] = useState<Conta[]>([])
  const location = useLocation()

  useEffect(() => {
    contasService.listar().then(setContas).catch(console.error)
  }, [])

  const pathname = location.pathname
  const exibeFiltroPeriodo = ['/', '/analise', '/orcamentos'].includes(pathname)
  const exibeSeletorPeriodo = pathname === '/' || pathname === '/analise'

  if (!exibeFiltroPeriodo) return null

  const anoAtual = new Date().getFullYear()
  const anos = [anoAtual - 1, anoAtual, anoAtual + 1]

  return (
    <div className="hidden lg:flex items-center gap-2">
      {/* Seletor de Período (Dashboard e Análise): Mensal / Semestral / Anual / Todo o Período */}
      {exibeSeletorPeriodo && (
        <Select value={periodo} onValueChange={(val) => setPeriodo(val as TipoPeriodo)}>
          <SelectTrigger
            className="w-[170px] h-9 text-xs font-medium rounded-lg bg-card"
            aria-label="Período"
          >
            <SelectValue placeholder="Período" />
          </SelectTrigger>
          <SelectContent>
            {OPCOES_PERIODO.map((p) => (
              <SelectItem key={p.valor} value={p.valor}>
                {p.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Seletor Mês (visível apenas no período mensal) */}
      {periodo === 'mensal' && (
        <Select value={String(mes)} onValueChange={(val) => setMes(Number(val))}>
          <SelectTrigger
            className="w-[125px] h-9 text-xs font-medium rounded-lg bg-card"
            aria-label="Mês"
          >
            <SelectValue placeholder="Mês" />
          </SelectTrigger>
          <SelectContent>
            {MESES_PT_BR.map((m) => (
              <SelectItem key={m.valor} value={String(m.valor)}>
                {m.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Seletor Ano (visível apenas no período mensal) */}
      {periodo === 'mensal' && (
        <Select value={String(ano)} onValueChange={(val) => setAno(Number(val))}>
          <SelectTrigger
            className="w-[90px] h-9 text-xs font-medium rounded-lg bg-card"
            aria-label="Ano"
          >
            <SelectValue placeholder="Ano" />
          </SelectTrigger>
          <SelectContent>
            {anos.map((a) => (
              <SelectItem key={a} value={String(a)}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {/* Seletor Conta */}
      {pathname === '/' && (
        <Select value={contaId} onValueChange={setContaId}>
          <SelectTrigger
            className="w-[160px] h-9 text-xs font-medium rounded-lg bg-card"
            aria-label="Conta"
          >
            <SelectValue placeholder="Todas as Contas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as Contas</SelectItem>
            {contas.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  )
}

export default function Layout() {
  const { user, perfil, signOut } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)

  const [mobileOpen, setMobileOpen] = useState(false)
  const [modalNovaTransacao, setModalNovaTransacao] = useState(false)

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo({ top: 0, behavior: 'instant' })
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  const getPageTitle = () => {
    switch (pathname) {
      case '/':
        return 'Dashboard Financeiro'
      case '/transacoes':
        return 'Transações & Extratos'
      case '/analise':
        return 'Análise & Consultor de IA'
      case '/investimentos':
        return 'Carteira de Investimentos'
      case '/orcamentos':
        return 'Orçamentos Mensais'
      case '/categorias':
        return 'Categorias'
      case '/configuracoes':
        return 'Configurações do Sistema'
      case '/admin':
        return 'Administração'
      default:
        return 'FinPessoal'
    }
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'F'
  const userName = user?.user_metadata?.name || user?.email?.split('@')[0] || 'Gestor Financeiro'

  const renderNavLinks = (isMobile = false) => (
    <nav aria-label="Principal" className="flex flex-col gap-1.5 px-3 py-2">
      {navItems
        .filter((item) => !item.apenasAdmin || perfil?.role === 'admin')
        .map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => isMobile && setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border-l-4 border-emerald-500'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
                }`
              }
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          )
        })}
    </nav>
  )

  return (
    <FiltroProvider>
      <div className="flex min-h-dvh bg-background text-foreground antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring shadow-md"
        >
          Pular para o conteúdo principal
        </a>

        {/* Sidebar Desktop */}
        <aside className="hidden md:flex flex-col w-[260px] border-r bg-card shrink-0 select-none">
          {/* Logo */}
          <div className="h-16 flex items-center gap-3 px-6 border-b">
            <div className="size-10 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-sm shadow-emerald-500/20">
              <Coins className="size-6" aria-hidden="true" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight flex items-center gap-1 text-foreground">
                FinPessoal
              </span>
              <p className="text-[11px] text-muted-foreground font-medium -mt-0.5">
                Gestão Financeira
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 py-4 overflow-y-auto">{renderNavLinks(false)}</div>

          {/* User Profile and SignOut */}
          <div className="p-4 border-t bg-muted/20">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar className="size-9 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold border">
                  <AvatarFallback>{userInitial}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate text-foreground">{userName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{user?.email}</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleSignOut}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="shrink-0 text-muted-foreground hover:text-destructive"
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer (Sheet) */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-[280px] p-0 flex flex-col bg-card">
            <SheetTitle className="sr-only">Menu de Navegação</SheetTitle>
            <div className="h-16 flex items-center gap-3 px-6 border-b">
              <div className="size-9 rounded-xl bg-emerald-500 flex items-center justify-center text-white">
                <Coins className="size-5" aria-hidden="true" />
              </div>
              <span className="font-bold text-lg">FinPessoal</span>
            </div>

            <div className="flex-1 py-4 overflow-y-auto">{renderNavLinks(true)}</div>

            <div className="p-4 border-t">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Avatar className="size-8 bg-emerald-100 text-emerald-800">
                    <AvatarFallback>{userInitial}</AvatarFallback>
                  </Avatar>
                  <p className="text-xs font-semibold truncate">{userName}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sair">
                  <LogOut className="size-4" />
                </Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>

        {/* Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Topbar */}
          <header className="sticky top-0 z-30 h-16 border-b bg-card/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu de navegação"
              >
                <Menu className="size-5" />
              </Button>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
                {getPageTitle()}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <TopbarFiltros />

              <ThemeToggle />

              <Button
                onClick={() => setModalNovaTransacao(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl gap-2 shadow-sm shadow-emerald-600/20"
                size="sm"
              >
                <Plus className="size-4" />
                <span className="hidden sm:inline">Nova Transação</span>
              </Button>
            </div>
          </header>

          {/* Page Content */}
          <main
            id="main"
            ref={mainRef}
            tabIndex={-1}
            className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto focus:outline-none"
          >
            <Outlet />
          </main>

          {/* Footer */}
          <footer className="border-t py-4 px-6 text-center text-xs text-muted-foreground bg-card/50">
            <p>
              © {new Date().getFullYear()} FinPessoal — Gestão Financeira Pessoal Inteligente. Feito
              com segurança e privacidade.
            </p>
          </footer>
        </div>

        {/* Modal de Cadastro Rápido de Transação */}
        <ModalTransacao
          open={modalNovaTransacao}
          onOpenChange={setModalNovaTransacao}
          onSucesso={() => {
            // Recarregar dados se estiver na página de transações ou dashboard
            window.dispatchEvent(new CustomEvent('transacao-atualizada'))
          }}
        />
      </div>
    </FiltroProvider>
  )
}
