import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ThemeProvider } from 'next-themes'
import { Toaster } from '@/components/ui/sonner'

import { AuthProvider } from '@/hooks/use-auth'
import { ProtectedRoute, PublicOnlyRoute, AdminRoute } from '@/components/AuthRoutes'
import Layout from '@/components/Layout'

import Index from '@/pages/Index'
import Transacoes from '@/pages/Transacoes'
import Analise from '@/pages/Analise'
import Investimentos from '@/pages/Investimentos'
import Orcamentos from '@/pages/Orcamentos'
import Categorias from '@/pages/Categorias'
import Configuracoes from '@/pages/Configuracoes'
import Administracao from '@/pages/Administracao'
import Login from '@/pages/Login'
import Registro from '@/pages/Registro'
import NotFound from '@/pages/NotFound'

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Rotas Públicas (apenas desautenticados) */}
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/registro" element={<Registro />} />
            </Route>

            {/* Rotas Autenticadas Protegidas */}
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Index />} />
                <Route path="/transacoes" element={<Transacoes />} />
                <Route path="/analise" element={<Analise />} />
                <Route path="/investimentos" element={<Investimentos />} />
                <Route path="/orcamentos" element={<Orcamentos />} />
                <Route path="/categorias" element={<Categorias />} />
                <Route path="/configuracoes" element={<Configuracoes />} />
                <Route element={<AdminRoute />}>
                  <Route path="/admin" element={<Administracao />} />
                </Route>
              </Route>
            </Route>

            {/* 404 */}
            <Route path="/404" element={<NotFound />} />
            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </ThemeProvider>
  )
}
