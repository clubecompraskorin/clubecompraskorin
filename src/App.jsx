import { useState, useEffect, useCallback } from 'react'
import { getPedidos, salvarPedido, removerPedido, cancelarPedido, reabrirPedido, getTotaisPorProduto, getEntreguesPorProduto } from './lib/store'
import { useInstallPrompt } from './lib/pwa'
import { fmt, calcTotal, sortByCod, calcEstoque } from './lib/helpers'
import { printPedido, printTodos } from './lib/print'
import { CAT_COR, CATS_ORDEM, PAGAMENTOS, formasDaOrg } from './lib/catalog'
import WebScreen from './WebScreen'
import {
  getPeriodoCorrente, listarPeriodos, getProdutosDoPeriodo,
  salvarProdutoNoPeriodo, removerProdutoDoPeriodo, arquivarPeriodo, desarquivarPeriodo,
  getComparativoPeriodoAnterior, registrarCompraConfirmada,
  getSobraPeriodoAnterior, getComprasConfirmadas,
} from './lib/periodos'
import { parseQtdeEnviada } from './lib/importarPlanilha'
import { ToastHost, ConfirmHost, toast, confirmar } from './lib/dialog'
import { getUnidades } from './lib/unidades'
import { getMinhasUnidades } from './lib/auth'
import { listarClientes } from './lib/clientes'
import UnidadesManager from './UnidadesManager'
import ModoPdv from './Pdv'
import { getMapaFotos, fotoDoProduto } from './lib/fotos'
import PlanilhaKorinCard from './PlanilhaKorinCard'
import MeusLinksCard from './MeusLinksCard'


// ── SYNC BADGE ────────────────────────────────────────────────────────────────
function SyncBadge({ online, syncing }) {
  if (syncing) return (
    <div className="text-xs text-yellow-300 font-bold flex items-center gap-1">⟳ Sincronizando…</div>
  )
  if (!online) return (
    <div className="text-xs text-red-300 font-bold flex items-center gap-1">📴 Offline</div>
  )
  return (
    <div className="text-xs text-green-300 font-bold">☁️ Online</div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// APP
// ═══════════════════════════════════════════════════════════════════════════════
export default function App({ org, onOrgRefresh }) {
  const orgId = org?.orgId
  const [tab, setTab]         = useState('pedidos')
  const [webAbrirEm, setWebAbrirEm] = useState(null)
  const [produtos, setProdutos] = useState([])
  const [pedidos, setPedidos]   = useState([])
  // Estoque real (badge na aba Produtos) — mesma fonte que Config → Estoque usa.
  const [sobraAnterior, setSobraAnterior]           = useState({})
  const [comprasConfirmadas, setComprasConfirmadas] = useState([])
  const [periodoCorrente, setPeriodoCorrente] = useState(null)
  const [loaded, setLoaded]     = useState(false)
  const [online, setOnline]     = useState(navigator.onLine)
  const [syncing, setSyncing]   = useState(false)

  const [modal, setModal]           = useState(null)
  const { show: showInstall, isIOS: iosInstall, install: installApp, dismiss: dismissInstall } = useInstallPrompt('admin')
  const [editPedido, setEditPedido]   = useState(null)
  const [editProduto, setEditProduto] = useState(null)
  const [viewPedido, setViewPedido]   = useState(null)
  const [modoEntrega, setModoEntrega]     = useState(null)
  const [modoPdv, setModoPdv]             = useState(false)
  const [periodosLista, setPeriodosLista] = useState([])
  const [periodoViz, setPeriodoViz]       = useState(null)   // período (objeto) sendo visualizado; null = corrente
  const [pedidosViz, setPedidosViz]       = useState(null)
  const [produtosViz, setProdutosViz]     = useState(null)
  const [loadingHist, setLoadingHist]     = useState(false)
  const [unidades, setUnidades] = useState([])
  const recarregarUnidades = useCallback(() => { if (orgId) getUnidades(orgId).then(setUnidades) }, [orgId])
  useEffect(() => { recarregarUnidades() }, [recarregarUnidades])

  // Dedicante de unidade só enxerga (e só consegue lançar pedido/vender em) as
  // unidades que ele representa — a lista completa da organização continua
  // existindo em `unidades`, mas nenhuma tela abaixo usa ela diretamente.
  const isDedicanteUnidade = Boolean(org?.isDedicanteUnidade)
  const [minhasUnidades, setMinhasUnidades] = useState([])
  useEffect(() => {
    if (isDedicanteUnidade) getMinhasUnidades().then(setMinhasUnidades)
  }, [isDedicanteUnidade])
  const unidadesVisiveis = isDedicanteUnidade ? minhasUnidades : unidades
  const nomesUnidades = unidadesVisiveis.map(u => u.nome)
  const unidadePadrao = nomesUnidades[0] || ''
  const [filtroImpressao, setFiltroImpressao] = useState('Todas')

  // ── CARREGA TUDO (período corrente, seus produtos/pedidos, lista de períodos) ─
  const recarregarTudo = useCallback(async () => {
    if (!orgId) return
    setSyncing(true)
    try {
      const per = await getPeriodoCorrente(orgId)
      setPeriodoCorrente(per)
      const lista = await listarPeriodos(orgId)
      setPeriodosLista(lista)
      if (per) {
        const [prods, peds, sobra, compras] = await Promise.all([
          getProdutosDoPeriodo(per.id),
          getPedidos(per.id),
          getSobraPeriodoAnterior(orgId, per.id),
          getComprasConfirmadas(per.id),
        ])
        setProdutos(prods)
        setPedidos(peds.filter(p => p.status !== 'cancelado'))
        setSobraAnterior(sobra)
        setComprasConfirmadas(compras)
      } else {
        setProdutos([]); setPedidos([])
        setSobraAnterior({}); setComprasConfirmadas([])
      }
    } finally { setSyncing(false) }
  }, [orgId])

  // ── STARTUP ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => { await recarregarTudo(); setLoaded(true) }
    init()
  }, [orgId])

  // ── AUTO-REFRESH ───────────────────────────────────────────────────────────
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === 'visible' && navigator.onLine) recarregarTudo() }
    document.addEventListener('visibilitychange', onFocus)
    const interval = setInterval(() => { if (navigator.onLine) recarregarTudo() }, 60000)
    return () => { document.removeEventListener('visibilitychange', onFocus); clearInterval(interval) }
  }, [recarregarTudo])

  // ── DETECTA ONLINE/OFFLINE ─────────────────────────────────────────────────
  useEffect(() => {
    const goOnline = () => { setOnline(true); recarregarTudo() }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [recarregarTudo])

  const closeModal = () => { setModal(null); setEditPedido(null); setEditProduto(null); setViewPedido(null) }

  // ── AÇÕES — PEDIDOS ─────────────────────────────────────────────────────────
  // Pedido NOVO cai sempre no período corrente. Pedido que já existe (editar,
  // entregar, cancelar) fica no mês dele — inclusive mês anterior ainda não
  // arquivado, aberto na navegação de períodos. Mês arquivado é só leitura
  // (a tela esconde os botões e o banco recusa: periodo_editavel).
  const emMesAnterior = () => periodoViz !== null
  const periodoIdDaTela = () => (periodoViz ? periodoViz.id : periodoCorrente?.id)
  const atualizarListaDaTela = (fn) => (periodoViz ? setPedidosViz(prev => fn(prev || [])) : setPedidos(fn))

  const savePedidoForm = async (p) => {
    if (!periodoCorrente) return
    if (!p.id && emMesAnterior()) { toast('Pedido novo só no mês atual'); return }
    const payload = p.id
      ? p
      : { ...p, status: 'pendente', dataPedido: new Date().toISOString(), origem: p.origem || 'whatsapp', unidade: p.unidade || unidadePadrao }
    const periodoAlvo = p.id ? (p.periodoId || periodoIdDaTela()) : periodoCorrente.id
    const r = await salvarPedido(orgId, periodoAlvo, payload)
    if (!r.ok) { toast('Erro ao salvar: ' + r.error); return }
    if (p.id) atualizarListaDaTela(prev => prev.map(x => x.id === p.id ? r.pedido : x))
    else setPedidos(prev => [...prev, r.pedido])
    closeModal()
  }

  // Pedido manual exclui de verdade ("Excluir"); pedido do catálogo só cancela,
  // mantendo o histórico ("Cancelar") — mesma distinção que já existia antes
  // de unificar a tabela.
  const deletePedidoCombinado = async (pedido) => {
    const ehCatalogo = pedido.origem === 'catalogo'
    if (!await confirmar(ehCatalogo ? 'Cancelar este pedido?' : 'Remover este pedido?')) return
    const r = ehCatalogo ? await cancelarPedido(pedido.id) : await removerPedido(pedido.id)
    if (!r.ok) { toast('Erro ao remover: ' + r.error); return }
    atualizarListaDaTela(prev => prev.filter(x => x.id !== pedido.id))
  }

  // Finaliza entrega com itens ajustados + pagamento. Pedido manual e pedido
  // do catálogo usam a mesma tela de ajuste e a mesma tabela — sem distinção
  // de formato pra fazer aqui.
  const finalizarEntrega = async (id, itensAjustados, pagamento, troco, obs) => {
    const pedido = (periodoViz ? (pedidosViz || []) : pedidos).find(x => x.id === id)
    if (!pedido || !periodoCorrente) return
    const atualizado = { ...pedido, status: 'entregue', dataEntrega: new Date().toISOString(), itens: itensAjustados, pagamento, troco, obs, entreguePor: org?.responsavelNome || null }
    const r = await salvarPedido(orgId, pedido.periodoId || periodoIdDaTela(), atualizado)
    if (r.ok) atualizarListaDaTela(prev => prev.map(x => x.id === id ? r.pedido : x))
    else toast('Erro ao atualizar: ' + r.error)
  }

  // Entregue por engano: volta para pendente. Só o login de acesso total vê o
  // botão; o servidor confere de novo.
  const voltarParaEntrega = async (pedido) => {
    if (!await confirmar(`Voltar o pedido de ${pedido.clienteNome} para "pendente"? Ele volta para a lista de entregas.`)) return
    const r = await reabrirPedido(pedido.id)
    if (!r.ok) { toast('Erro: ' + r.error); return }
    atualizarListaDaTela(prev => prev.map(x => x.id === pedido.id ? r.pedido : x))
    closeModal()
    toast('Pedido voltou para entrega')
  }

  // ── AÇÕES — PRODUTOS (ajuste avulso dentro do período corrente) ─────────────
  const saveProduto = async (p) => {
    if (!periodoCorrente) return
    const payload = p.id ? p : { ...p, cod: Math.max(0, ...produtos.map(x => x.cod)) + 1 }
    const r = await salvarProdutoNoPeriodo(periodoCorrente.id, payload)
    if (!r.ok) { toast('Erro ao salvar: ' + r.error); return }
    setProdutos(prev => p.id ? prev.map(x => x.id === p.id ? r.produto : x) : [...prev, r.produto])
    closeModal()
  }

  const deleteProduto = async (id) => {
    if (!await confirmar('Remover este produto?')) return
    const r = await removerProdutoDoPeriodo(id, periodoCorrente.id)
    if (!r.ok) { toast('Erro ao remover: ' + r.error); return }
    setProdutos(prev => prev.filter(x => x.id !== id))
  }

  // ── PERÍODO VISUALIZADO (histórico, somente leitura) ─────────────────────────
  const viewPeriodo = async (periodoRow) => {
    if (!periodoRow || periodoRow.id === periodoCorrente?.id) {
      setPeriodoViz(null); setPedidosViz(null); setProdutosViz(null); return
    }
    setLoadingHist(true)
    const [prods, peds] = await Promise.all([
      getProdutosDoPeriodo(periodoRow.id),
      getPedidos(periodoRow.id),
    ])
    setPeriodoViz(periodoRow); setProdutosViz(prods)
    setPedidosViz(peds.filter(p => p.status !== 'cancelado'))
    setLoadingHist(false)
  }

  // ── ARQUIVAR / DESARQUIVAR (aba Fechamento; nunca o período corrente) ──────
  const handleArquivar = async (periodoId) => {
    if (!await confirmar('Arquivar este período? Os pedidos continuam visíveis no histórico, mas não poderão mais ser editados até desarquivar.')) return
    const r = await arquivarPeriodo(periodoId)
    if (!r.ok) { toast('Erro ao arquivar: ' + r.error); return }
    const lista = await listarPeriodos(orgId)
    setPeriodosLista(lista)
    const atualizado = lista.find(p => p.id === periodoId)
    if (periodoViz?.id === periodoId && atualizado) setPeriodoViz(atualizado)
  }

  const handleDesarquivar = async (periodoId) => {
    const r = await desarquivarPeriodo(periodoId)
    if (!r.ok) { toast('Erro ao desarquivar: ' + r.error); return }
    const lista = await listarPeriodos(orgId)
    setPeriodosLista(lista)
    const atualizado = lista.find(p => p.id === periodoId)
    if (periodoViz?.id === periodoId && atualizado) setPeriodoViz(atualizado)
  }

  // ── PERÍODO ATIVO (corrente ou histórico em visualização) ───────────────────
  const isHistorico    = periodoViz !== null
  // Mês anterior ainda aberto (não arquivado): dá pra entregar, registrar
  // pagamento, editar e cancelar. Arquivado: só leitura.
  const somenteLeitura = isHistorico && periodoViz?.status !== 'aberto'
  const pedidosAtivos  = (isHistorico ? (pedidosViz || []) : pedidos).map(p => ({ ...p, origem: p.origem || 'whatsapp', unidade: p.unidade || unidadePadrao }))
  const produtosAtivos = isHistorico ? (produtosViz || produtos) : produtos
  const periodoObjAtivo = isHistorico ? periodoViz : periodoCorrente
  const periodoAtivo    = periodoObjAtivo?.nome || ''
  const periodoNav      = periodosLista.length > 1 ? (
    <PeriodoNav periodoCorrente={periodoCorrente} periodoViz={periodoViz} periodosLista={periodosLista} onChange={viewPeriodo} loading={loadingHist} />
  ) : null

  // Mesma regra pra manual e catálogo: ela pode ajustar enquanto o período
  // estiver aberto. A data limite só vale pro cliente final, no catálogo.
  const handleIniciarEntrega = (p) => setModoEntrega(p)


  if (!loaded) return (
    <div className="flex items-center justify-center min-h-screen bg-stone-100">
      <div className="text-green-800 text-xl font-black animate-pulse">Carregando… 🌿</div>
    </div>
  )

  return (
    <div className="min-h-screen bg-stone-100 w-full relative">
      <ToastHost />
      <ConfirmHost />
      {/* HEADER */}
      <header className="bg-green-800 text-white sticky top-0 z-20 shadow-md">
        {/* Logo */}
        <div className="bg-white flex items-center justify-center px-3 py-2 border-b border-green-700">
          <img src="/logo-clube-unido.png" alt="Clube Unido" className="h-12 w-auto" />
        </div>
        {/* Título + período + sync */}
        <div className="px-4 py-2.5 flex items-center justify-between">
          <div>
            <div className="text-lg font-black leading-tight">Clube Unido</div>
            {org?.nome && <div className="text-xs text-green-300 font-bold leading-tight">{org.nome}</div>}
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <div className="text-base font-black">{periodoCorrente?.nome || 'Sem período'}</div>
            <SyncBadge online={online} syncing={syncing} />
          </div>
        </div>
      </header>

      {/* CONTEÚDO */}
      <main className="pb-36">
        {/* Banner de instalação PWA */}
        {showInstall && showInstall !== 'manual' && !iosInstall && (
          <div className="mx-4 mt-3 mb-1">
            <div className="bg-green-800 text-white rounded-2xl p-3 flex items-center gap-3 shadow-md">
              <img src="/icon-192.png" alt="" className="w-9 h-9 rounded-xl flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-black">Instalar app na tela inicial</div>
                <div className="text-xs text-green-300">Use sem internet, sempre disponível</div>
              </div>
              <button onClick={installApp} className="px-3 py-2 bg-white text-green-800 rounded-xl font-black text-xs flex-shrink-0 active:bg-green-100">Instalar</button>
              <button onClick={dismissInstall} className="text-green-400 text-xl leading-none flex-shrink-0 active:text-white">✕</button>
            </div>
          </div>
        )}
        {(showInstall === 'manual' || (showInstall && iosInstall)) && (
          <div className="mx-4 mt-3 mb-1 bg-white border-2 border-green-700 rounded-2xl p-4 shadow-md">
            <div className="text-sm font-black text-green-800 mb-2">📲 Instalar app na tela inicial</div>
            {iosInstall ? (
              <div className="text-sm text-stone-600">Toque em <strong>Compartilhar ↑</strong> → <strong>"Adicionar à tela de início"</strong></div>
            ) : (
              <div className="text-sm text-stone-600 space-y-1">
                <div>1. Toque nos <strong>⋮ três pontinhos</strong> do Chrome</div>
                <div>2. Toque em <strong>"Adicionar à tela inicial"</strong></div>
                <div>3. Confirme tocando em <strong>"Adicionar"</strong></div>
              </div>
            )}
            <button onClick={dismissInstall} className="mt-2 text-xs text-stone-400 underline">Fechar</button>
          </div>
        )}
        {org && !org.cadastroCompleto && !isDedicanteUnidade && (
          <div className="mx-4 mt-3 mb-1 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex items-center gap-3">
            <span className="text-xl flex-shrink-0">📋</span>
            <div className="flex-1 min-w-0 text-xs text-amber-700 font-semibold leading-tight">
              Cadastro incompleto — falta seu nome e CPF/CNPJ.
            </div>
            <button onClick={() => { setWebAbrirEm('dados'); setTab('web') }}
              className="px-3 py-1.5 bg-amber-600 text-white rounded-xl font-black text-xs flex-shrink-0 active:bg-amber-700">
              Completar
            </button>
          </div>
        )}
        {tab === 'pedidos' && isDedicanteUnidade && <MeusLinksCard org={org} />}
        {tab === 'pedidos'    && <PedidosScreen   pedidos={pedidosAtivos}  produtos={produtosAtivos} isHistorico={isHistorico} somenteLeitura={somenteLeitura} periodoAnteriorNome={isHistorico ? periodoViz?.nome : null} periodoNav={periodoNav} onAdd={() => { setEditPedido(null); setModal('pedido') }} onColar={() => setModal('colar')} onEdit={p => { setEditPedido(p); setModal('pedido') }} onDelete={deletePedidoCombinado} onView={p => { setViewPedido(p); setModal('detalhe') }} onIniciarEntrega={handleIniciarEntrega} onIniciarPdv={() => setModoPdv(true)} onPrintTodos={() => printTodos(pedidosAtivos.filter(p => filtroImpressao === 'Todas' || (p.unidade || unidadePadrao) === filtroImpressao), produtosAtivos, periodoAtivo)} unidades={nomesUnidades} filtroImpressao={filtroImpressao} setFiltroImpressao={setFiltroImpressao} />}
        {tab === 'entregas'   && <EntregasScreen  pedidos={pedidosAtivos}  produtos={produtosAtivos} isHistorico={isHistorico} somenteLeitura={somenteLeitura} periodoAnteriorNome={isHistorico ? periodoViz?.nome : null} periodoNav={periodoNav} onFinalizar={finalizarEntrega} onView={p => { setViewPedido(p); setModal('detalhe') }} onIniciarEntrega={handleIniciarEntrega} unidades={nomesUnidades} />}
        {tab === 'produtos' && !isDedicanteUnidade && <ProdutosScreen  produtos={produtos} pedidos={pedidos} sobraAnterior={sobraAnterior} comprasConfirmadas={comprasConfirmadas} unidades={nomesUnidades} onAdd={() => { setEditProduto(null); setModal('produto') }} onEdit={p => { setEditProduto(p); setModal('produto') }} onDelete={deleteProduto} />}
        {tab === 'fechamento' && <FechamentoScreen pedidos={pedidosAtivos} produtos={produtosAtivos} periodo={periodoAtivo} periodoNav={periodoNav} unidades={nomesUnidades} onPrintTodos={() => printTodos(pedidosAtivos.filter(p => filtroImpressao === 'Todas' || (p.unidade || unidadePadrao) === filtroImpressao), produtosAtivos, periodoAtivo)} filtroImpressao={filtroImpressao} setFiltroImpressao={setFiltroImpressao} periodoObj={periodoObjAtivo} isCorrente={!isHistorico} onArquivar={handleArquivar} onDesarquivar={handleDesarquivar} orgId={orgId} periodoAtualId={periodoObjAtivo?.id} onRecarregar={recarregarTudo} isDedicanteUnidade={isDedicanteUnidade} />}
        {tab === 'web' && !isDedicanteUnidade && <WebScreen produtos={produtos} periodo={periodoCorrente} org={org} onUnidadesChange={setUnidades} onRecarregar={recarregarTudo} abrirEm={webAbrirEm} onAbrirEmConsumido={() => setWebAbrirEm(null)} onOrgRefresh={onOrgRefresh} />}
      </main>

      {/* BOTTOM NAV */}
      <nav className="fixed bottom-8 left-0 w-full bg-white border-t border-stone-200 flex z-20 shadow-2xl">
        {[
          { id: 'pedidos',    icon: '🛒', label: 'Pedidos' },
          { id: 'entregas',   icon: '🚚', label: 'Entregas' },
          ...(isDedicanteUnidade ? [] : [{ id: 'produtos', icon: '📦', label: 'Produtos' }]),
          { id: 'fechamento', icon: '📊', label: 'Fechamento' },
          ...(isDedicanteUnidade ? [] : [{ id: 'web', icon: '⚙️', label: 'Config' }]),
        ].map(({ id, icon, label }) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex-1 flex flex-col items-center py-2.5 relative transition-colors ${tab === id ? 'text-green-700' : 'text-stone-400'}`}>
            <span className="text-2xl leading-none">{icon}</span>
            <span className={`text-xs mt-0.5 font-bold ${tab === id ? 'text-green-700' : 'text-stone-400'}`}>{label}</span>
            {tab === id && <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-1 bg-green-600 rounded-b-full" />}
          </button>
        ))}
      </nav>

      {/* RODAPÉ */}
      <footer className="fixed bottom-0 left-0 w-full bg-green-900 z-20 flex items-center justify-between px-3 py-1 gap-2">
        <span className="text-green-400 font-semibold truncate min-w-0" style={{fontSize:'10px'}}>© Todos os Direitos Reservados — Clube Unido</span>
        <a href="https://www.personalsupport.tec.br/" target="_blank" rel="noopener noreferrer"
          className="text-green-300 font-bold hover:text-white transition-colors underline underline-offset-2 flex-shrink-0 whitespace-nowrap" style={{fontSize:'10px'}}>
          Desenvolvido por Personal Support
        </a>
      </footer>

      {/* MODALS */}
      {modal === 'pedido'   && <ModalPedido   pedido={editPedido}   produtos={produtosAtivos} unidades={unidadesVisiveis} orgId={orgId} formas={formasDaOrg(org?.formasPagamento)} onSave={savePedidoForm}   onClose={closeModal} />}
      {modal === 'detalhe'  && viewPedido && <ModalDetalhe  pedido={viewPedido}  produtos={produtosAtivos} periodo={periodoAtivo} onReabrir={!isDedicanteUnidade && !somenteLeitura && viewPedido.status === 'entregue' ? () => voltarParaEntrega(viewPedido) : null} onClose={closeModal} onPrint={() => printPedido(viewPedido, produtosAtivos, periodoAtivo)} />}
      {modal === 'produto'  && !isDedicanteUnidade && <ModalProduto  produto={editProduto}               onSave={saveProduto}  onClose={closeModal} />}
      {modal === 'colar'    && <ModalColarPedido produtos={produtos} unidades={unidadesVisiveis} orgId={orgId} formas={formasDaOrg(org?.formasPagamento)} onSave={savePedidoForm} onClose={closeModal} />}

      {/* MODO ENTREGA — overlay global, acessível de qualquer tab */}
      {modoEntrega && (
        <div className="fixed inset-0 z-50 bg-stone-100 overflow-y-auto pb-4">
          <ModoEntrega
            pedido={modoEntrega}
            produtos={produtosAtivos}
            formas={formasDaOrg(org?.formasPagamento)}
            onCancelar={() => setModoEntrega(null)}
            onFinalizar={(itens, pagamento, troco, obs) => {
              finalizarEntrega(modoEntrega.id, itens, pagamento, troco, obs)
              setModoEntrega(null)
            }}
          />
        </div>
      )}

      {/* MODO PDV — venda no local (feira/culto), overlay global, só no período corrente */}
      {modoPdv && periodoCorrente && (
        <ModoPdv
          orgId={orgId} org={org} periodo={periodoCorrente} produtos={produtos} unidades={unidadesVisiveis} pedidos={pedidos}
          onSalvo={recarregarTudo}
          onSair={() => setModoPdv(false)}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// NAVEGADOR DE PERÍODO
// ═══════════════════════════════════════════════════════════════════════════════
function PeriodoNav({ periodoCorrente, periodoViz, periodosLista, onChange, loading }) {
  if (periodosLista.length <= 1) return null
  const ativoId = periodoViz?.id || periodoCorrente?.id
  return (
    <div className="overflow-x-auto -mx-4 px-4 mb-3">
      <div className="flex gap-2 min-w-max pb-1">
        {periodosLista.map(p => (
          <button key={p.id} onClick={() => onChange(p.id === periodoCorrente?.id ? null : p)}
            disabled={loading}
            className={`px-3 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${ativoId === p.id ? 'bg-green-700 text-white' : 'bg-white text-stone-500 border border-stone-200 active:bg-stone-50'}`}>
            {p.nome}{p.id === periodoCorrente?.id ? ' ●' : ''}{p.status === 'arquivado' ? ' 🔒' : ''}
          </button>
        ))}
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCREEN: PEDIDOS
// ═══════════════════════════════════════════════════════════════════════════════
function PedidosScreen({ pedidos, produtos, onAdd, onColar, onEdit, onDelete, onView, onIniciarEntrega, onIniciarPdv, onPrintTodos, isHistorico, somenteLeitura, periodoAnteriorNome, periodoNav, unidades = [], filtroImpressao, setFiltroImpressao }) {
  const [busca, setBusca]   = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [somenteCatalogo, setSomenteCatalogo] = useState(false)

  const lista = pedidos
    .filter(p => p.clienteNome.toLowerCase().includes(busca.toLowerCase()))
    .filter(p => filtro === 'todos' || p.status === filtro)
    .filter(p => !somenteCatalogo || p.origem === 'catalogo')
    .filter(p => filtroImpressao === 'Todas' || (p.unidade || 'Não informada') === filtroImpressao)
    .sort((a, b) => a.clienteNome.localeCompare(b.clienteNome))

  const totalGeral = pedidos.reduce((s, p) => s + calcTotal(p, produtos), 0)

  return (
    <div className="px-4 py-4 space-y-3">
      {periodoNav}
      {somenteLeitura && (
        <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-2.5 text-center">
          <div className="text-sm font-bold text-amber-700">👁️ Mês arquivado — somente leitura</div>
        </div>
      )}
      {isHistorico && !somenteLeitura && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 text-center">
          <div className="text-sm font-bold text-amber-700">📅 Você está em {periodoAnteriorNome}</div>
          <div className="text-xs text-amber-700/80 mt-0.5">Dá pra entregar, receber pagamento, editar e cancelar pedidos deste mês. Pedido novo só no mês atual.</div>
        </div>
      )}
      {!isHistorico && onIniciarPdv && (
        <button onClick={onIniciarPdv}
          className="w-full py-3 bg-green-700 text-white rounded-2xl font-black text-sm flex items-center justify-center gap-2 active:bg-green-800">
          🎪 Iniciar venda no local (PDV)
        </button>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Pedidos"  value={pedidos.length} color="green" />
        <Stat label="Pendentes" value={pedidos.filter(p => p.status === 'pendente').length} color="amber" />
        <Stat label="Total" value={`R$${totalGeral.toFixed(0)}`} color="teal" small />
      </div>

      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-base">🔍</span>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar membro…"
          className="w-full pl-9 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-green-500 shadow-sm" />
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[['todos', 'Todos'], ['pendente', 'Pendentes'], ['entregue', 'Entregues']].map(([v, l]) => (
          <button key={v} onClick={() => setFiltro(v)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${filtro === v ? 'bg-green-700 text-white' : 'bg-white text-stone-500 border border-stone-200'}`}>{l}</button>
        ))}
        <button onClick={() => setSomenteCatalogo(v => !v)}
          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${somenteCatalogo ? 'bg-blue-600 text-white' : 'bg-white text-stone-500 border border-stone-200'}`}>
          🌐 Só catálogo
        </button>
        {unidades.length > 0 && (
          <div className="ml-auto flex items-center gap-2 flex-wrap">
            {/* Filtra a lista abaixo por unidade E decide o que entra no
                "Imprimir" (sempre só pendentes) — os dois usam o mesmo select
                de propósito, pra não duplicar controle igual na tela. */}
            <select value={filtroImpressao} onChange={e => setFiltroImpressao(e.target.value)}
              className="border border-stone-200 rounded-full px-2.5 py-1.5 text-xs font-bold bg-white focus:outline-none focus:border-green-500">
              <option value="Todas">Todas unidades</option>
              {unidades.map(u => <option key={u}>{u}</option>)}
            </select>
            {pedidos.some(p => p.status === 'pendente') && (
              pedidos.filter(p => p.status === 'pendente' && (filtroImpressao === 'Todas' || (p.unidade || 'Não informada') === filtroImpressao)).length > 0 ? (
                <button onClick={onPrintTodos} className="px-3 py-1.5 rounded-full text-xs font-bold bg-stone-700 text-white">🖨️ Imprimir</button>
              ) : (
                <span className="text-xs text-stone-400 px-1">Sem pendentes</span>
              )
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {lista.length === 0 && <EmptyState icon="🛒" text="Nenhum pedido encontrado" />}
        {lista.map(pedido => {
          const vt = calcTotal(pedido, produtos)
          return (
            <div key={pedido.id} className="bg-white rounded-2xl shadow-sm border border-stone-100 overflow-hidden">
              <button className="w-full text-left p-4 flex items-center gap-3" onClick={() => onView(pedido)}>
                <div className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-black text-xl flex-shrink-0 ${pedido.status === 'entregue' ? 'bg-green-500' : 'bg-amber-500'}`}>
                  {pedido.clienteNome.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-black text-base text-stone-800 truncate">{pedido.clienteNome}</div>
                  <div className="text-xs text-stone-500 mt-0.5">{pedido.itens.length} item(ns) · <span className="font-bold text-green-700">{fmt(vt)}</span></div>
                </div>
                <span className={`text-xs px-2.5 py-1 rounded-full font-bold flex-shrink-0 ${pedido.status === 'entregue' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                  {pedido.status === 'entregue' ? '✓ Entregue' : '⏳ Pendente'}
                </span>
                <span className={`text-xs px-2 py-1 rounded-full font-bold ${pedido.origem === 'catalogo' ? 'bg-blue-50 text-blue-600' : 'bg-stone-100 text-stone-500'}`}>
                  {pedido.origem === 'catalogo' ? '🌐' : '📋'}
                </span>
              </button>
              {!somenteLeitura && (
                <div className="grid grid-cols-3 border-t border-stone-100">
                  {pedido._isWeb ? (
                    <>
                      <button onClick={e => { e.stopPropagation(); onView(pedido) }} className="py-2.5 text-xs font-bold text-blue-600 flex items-center justify-center gap-1 active:bg-blue-50">👁️ Detalhe</button>
                      {pedido.status === 'pendente'
                        ? <button onClick={e => { e.stopPropagation(); onIniciarEntrega(pedido) }} className="py-2.5 text-xs font-black text-white bg-green-700 flex items-center justify-center active:bg-green-800">✓ Entregar</button>
                        : <div className="py-2.5 text-xs text-stone-300 flex items-center justify-center border-x border-stone-100">✅ Entregue</div>
                      }
                      <button onClick={e => { e.stopPropagation(); onDelete(pedido) }} className="py-2.5 text-xs font-bold text-red-400 flex items-center justify-center active:bg-red-50">↩️ Cancelar</button>
                    </>
                  ) : (
                    <>
                      <button onClick={e => { e.stopPropagation(); onEdit(pedido) }} className="py-2.5 text-xs font-bold text-blue-600 flex items-center justify-center gap-1 active:bg-blue-50">✏️ Editar</button>
                      {pedido.status === 'pendente'
                        ? <button onClick={e => { e.stopPropagation(); onIniciarEntrega(pedido) }} className="py-2.5 text-xs font-black text-white bg-green-700 flex items-center justify-center active:bg-green-800">✓ Entregar</button>
                        : <div className="py-2.5 text-xs text-stone-300 flex items-center justify-center border-x border-stone-100">✅ Entregue</div>
                      }
                      <button onClick={e => { e.stopPropagation(); onDelete(pedido) }} className="py-2.5 text-xs font-bold text-red-500 flex items-center justify-center active:bg-red-50">🗑️ Excluir</button>
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Espaço no fim da lista: os botões flutuantes (＋ e Colar) ficam fixos
          acima do menu e, sem isso, cobrem o selo de status do último pedido. */}
      {!isHistorico && <div className="h-36" aria-hidden="true" />}

      {!isHistorico && (
        <>
          <button onClick={onAdd} className="fixed bottom-52 right-4 w-16 h-16 bg-green-700 text-white rounded-full shadow-xl flex items-center justify-center z-30 active:scale-95 text-3xl">＋</button>
          <button onClick={onColar} title="Colar pedido do WhatsApp" className="fixed bottom-[13.5rem] right-24 h-12 px-4 bg-white border-2 border-green-700 text-green-700 rounded-full shadow-xl flex items-center gap-2 z-30 active:scale-95">
            <span className="text-lg leading-none">📋</span>
            <span className="text-sm font-black leading-tight text-left">Colar pedido<br />do WhatsApp</span>
          </button>
        </>
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCREEN: ENTREGAS
// ═══════════════════════════════════════════════════════════════════════════════
function EntregasScreen({ pedidos, produtos, onFinalizar, onView, onIniciarEntrega, isHistorico, somenteLeitura, periodoAnteriorNome, periodoNav, unidades = [] }) {
  const [filtroUnidade, setFiltroUnidade] = useState('Todas')

  const base      = pedidos.filter(p => filtroUnidade === 'Todas' || (p.unidade || 'Não informada') === filtroUnidade)
  const pendentes = base.filter(p => p.status === 'pendente').sort((a, b) => a.clienteNome.localeCompare(b.clienteNome))
  const entregues = base.filter(p => p.status === 'entregue').sort((a, b) => a.clienteNome.localeCompare(b.clienteNome))

  return (
    <div className="px-4 py-4">
      {periodoNav}
      {somenteLeitura && (
        <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-2.5 text-center mb-3">
          <div className="text-sm font-bold text-amber-700">👁️ Mês arquivado — somente leitura</div>
        </div>
      )}
      {isHistorico && !somenteLeitura && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 text-center mb-3">
          <div className="text-sm font-bold text-amber-700">📅 Você está em {periodoAnteriorNome}</div>
          <div className="text-xs text-amber-700/80 mt-0.5">Toque num pedido pendente pra entregar e registrar o pagamento.</div>
        </div>
      )}
      {pedidos.length === 0 && <EmptyState icon="🚚" text="Nenhum pedido cadastrado ainda" />}
      {pedidos.length > 0 && (
        <select value={filtroUnidade} onChange={e => setFiltroUnidade(e.target.value)}
          className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white mb-3">
          <option value="Todas">Todas as unidades</option>
          {unidades.map(u => <option key={u}>{u}</option>)}
        </select>
      )}
      {pedidos.length > 0 && pendentes.length === 0 && entregues.length === 0 && (
        <EmptyState icon="🚚" text="Nenhum pedido para a unidade selecionada" />
      )}
      {pendentes.length > 0 && <>
        <SectionLabel icon="⏰" text={`Pendentes · ${pendentes.length}`} color="amber" />
        {pendentes.map(p => (
          <div key={p.id} className="bg-white rounded-2xl border border-stone-200 shadow-sm mb-3 overflow-hidden">
            <button className="w-full text-left p-4" onClick={() => !somenteLeitura && onIniciarEntrega(p)}>
              <div className="flex justify-between items-center">
                <div>
                  <div className="text-2xl font-black text-stone-800">{p.clienteNome}</div>
                  {p.clienteTel && <div className="text-sm text-stone-400 mt-0.5">📱 {p.clienteTel}</div>}
                  <div className="text-xs text-stone-400 mt-0.5">📍 {p.unidade || 'Não informada'}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-green-700">{fmt(calcTotal(p, produtos))}</div>
                  <div className="text-xs text-amber-600 font-bold mt-0.5">{p.itens.length} item(ns) · Toque para entregar →</div>
                </div>
              </div>
            </button>
          </div>
        ))}
      </>}
      {entregues.length > 0 && <>
        <SectionLabel icon="✅" text={`Entregues · ${entregues.length}`} color="green" />
        {entregues.map(p => (
          <div key={p.id} className="bg-white rounded-2xl border border-green-200 shadow-sm mb-3 overflow-hidden">
            <button className="w-full text-left p-4" onClick={() => onView(p)}>
              <div className="flex justify-between items-center">
                <div>
                  <div className="text-xl font-black text-stone-700">{p.clienteNome}</div>
                  <div className="text-xs text-stone-400 mt-0.5">📍 {p.unidade || 'Não informada'}</div>
                  <div className="text-xs text-green-600 font-bold mt-0.5">
                    ✅ Entregue em {new Date(p.dataEntrega).toLocaleDateString('pt-BR')} · {p.pagamento}
                    {p.troco ? ` · Troco R$${p.troco}` : ''}
                  </div>
                  {p.entreguePor && <div className="text-xs text-stone-400 mt-0.5">Por {p.entreguePor}</div>}
                </div>
                <div className="text-lg font-black text-green-700">{fmt(calcTotal(p, produtos))}</div>
              </div>
            </button>
          </div>
        ))}
      </>}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODO ENTREGA — fluxo 3 etapas
// ═══════════════════════════════════════════════════════════════════════════════
function ModoEntrega({ pedido, produtos, formas, onCancelar, onFinalizar }) {
  const [etapa, setEtapa]   = useState(1)
  const [itens, setItens]   = useState(pedido.itens.map(i => ({ ...i })))
  // Pedido feito antes do grupo deixar de aceitar uma forma (ex: crédito): não vem marcada, a pessoa
  // escolhe como o membro vai pagar entre as formas aceitas hoje.
  const formaAntiga = Boolean(pedido.pagamento && pedido.pagamento !== 'A Definir' && formas && !formas.includes(pedido.pagamento))
  const [pagamento, setPagamento] = useState(formaAntiga ? '' : (pedido.pagamento || 'PIX'))
  const [troco, setTroco]   = useState('')
  const [obs, setObs]       = useState(pedido.obs || '')
  const [busca, setBusca]   = useState('')
  const [adicionando, setAdicionando] = useState(false)

  const total = itens.reduce((s, it) => {
    const p = produtos.find(x => x.id === it.produtoId)
    return s + (p ? p.preco * it.qty : 0)
  }, 0)

  const setQty = (produtoId, qty) => {
    if (qty <= 0) setItens(prev => prev.filter(i => i.produtoId !== produtoId))
    else setItens(prev => prev.map(i => i.produtoId === produtoId ? { ...i, qty } : i))
  }

  const addItem = (produtoId) => {
    if (itens.find(i => i.produtoId === produtoId)) {
      setItens(prev => prev.map(i => i.produtoId === produtoId ? { ...i, qty: i.qty + 1 } : i))
    } else {
      setItens(prev => [...prev, { produtoId, qty: 1 }])
    }
    setBusca('')
    setAdicionando(false)
  }

  const prodFiltrados = produtos
    .filter(p => !itens.find(i => i.produtoId === p.id))
    .filter(p => p.nome.toLowerCase().includes(busca.toLowerCase()) || p.cod.toString() === busca.trim())
    .sort((a, b) => a.cod - b.cod)

  const itensSorted = sortByCod(itens, produtos)

  // ── ETAPA 1: Ajustar itens ──────────────────────────────────────────────────
  if (etapa === 1) return (
    <div className="px-4 py-4 space-y-3">
      <div className="flex items-center gap-3">
        <button onClick={onCancelar} className="text-stone-400 text-2xl active:text-stone-600">←</button>
        <div className="flex-1 min-w-0">
          <div className="text-xl font-black text-stone-800 truncate">{pedido.clienteNome}</div>
          {pedido.clienteTel && <div className="text-xs text-stone-400">📱 {pedido.clienteTel}</div>}
          <div className="text-xs text-stone-400">📍 {pedido.unidade || 'Não informada'}</div>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-xs text-stone-400 font-bold">ETAPA 1 DE 3</div>
          <div className="text-base font-black text-green-700">{fmt(total)}</div>
        </div>
      </div>

      {/* Indicador de etapas */}
      <div className="flex gap-1.5">
        {[1,2,3].map(e => <div key={e} className={`flex-1 h-1.5 rounded-full ${e <= etapa ? 'bg-green-600' : 'bg-stone-200'}`}/>)}
      </div>

      <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Conferir e Ajustar Itens</div>

      {/* Lista de itens com +/- inline */}
      <div className="bg-white rounded-2xl border border-stone-100 shadow-sm divide-y divide-stone-50">
        {itensSorted.map(it => {
          const p = produtos.find(x => x.id === it.produtoId)
          if (!p) return null
          return (
            <div key={it.produtoId} className="flex items-center px-4 py-3 gap-3">
              <span className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-black flex-shrink-0">{p.cod}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-stone-800 leading-tight">{p.nome}</div>
                <div className="text-xs text-stone-400">{p.unidade} · {fmt(p.preco)}</div>
              </div>
              <div className="flex-shrink-0 text-xs font-black text-green-700 mr-2">{fmt(p.preco * it.qty)}</div>
              <QtyCtrl qty={it.qty} onChange={qty => setQty(it.produtoId, qty)} />
            </div>
          )
        })}
        {itens.length === 0 && <div className="px-4 py-6 text-center text-stone-400 text-sm">Nenhum item</div>}
      </div>

      {/* Adicionar item extra */}
      {adicionando ? (
        <div className="bg-white rounded-2xl border border-green-200 shadow-sm p-4 space-y-2">
          <div className="text-xs font-black text-green-700 uppercase tracking-widest">Adicionar item</div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-sm">🔍</span>
            <input autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome ou código…"
              className="w-full pl-8 pr-3 py-2.5 border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-green-500"/>
          </div>
          {busca.length > 0 && prodFiltrados.map(p => (
            <button key={p.id} onClick={() => addItem(p.id)}
              className="w-full flex items-center gap-3 px-3 py-2.5 bg-stone-50 rounded-xl active:bg-green-50 text-left">
              <span className="text-xs bg-stone-200 text-stone-600 px-1.5 py-0.5 rounded font-black flex-shrink-0">{p.cod}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-stone-800">{p.nome}</div>
                <div className="text-xs text-stone-400">{p.unidade} · {fmt(p.preco)}</div>
              </div>
              <span className="text-green-700 text-lg font-black">＋</span>
            </button>
          ))}
          <button onClick={() => { setAdicionando(false); setBusca('') }} className="text-xs text-stone-400 font-bold mt-1">cancelar</button>
        </div>
      ) : (
        <button onClick={() => setAdicionando(true)}
          className="w-full py-3 border-2 border-dashed border-stone-300 rounded-2xl text-sm font-bold text-stone-500 active:border-green-500 active:text-green-700">
          ＋ Adicionar item extra
        </button>
      )}

      <input value={obs} onChange={e => setObs(e.target.value)} placeholder="Observação (opcional)…"
        className="w-full border border-stone-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 bg-white"/>

      <button onClick={() => setEtapa(2)} disabled={itens.length === 0}
        className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800 disabled:opacity-40">
        Confirmar Itens → {fmt(total)}
      </button>
    </div>
  )

  // ── ETAPA 2: Pagamento ──────────────────────────────────────────────────────
  if (etapa === 2) return (
    <div className="px-4 py-4 space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setEtapa(1)} className="text-stone-400 text-2xl active:text-stone-600">←</button>
        <div className="flex-1 min-w-0">
          <div className="text-xl font-black text-stone-800 truncate">{pedido.clienteNome}</div>
          {pedido.clienteTel && <div className="text-xs text-stone-400">📱 {pedido.clienteTel}</div>}
          <div className="text-xs text-stone-400">📍 {pedido.unidade || 'Não informada'}</div>
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-xs text-stone-400 font-bold">ETAPA 2 DE 3</div>
        </div>
      </div>

      <div className="flex gap-1.5">
        {[1,2,3].map(e => <div key={e} className={`flex-1 h-1.5 rounded-full ${e <= etapa ? 'bg-green-600' : 'bg-stone-200'}`}/>)}
      </div>

      {/* Total destacado */}
      <div className="bg-green-800 text-white rounded-3xl p-5 text-center">
        <div className="text-sm text-green-300 font-bold">TOTAL A RECEBER</div>
        <div className="text-5xl font-black mt-1">{fmt(total)}</div>
      </div>

      <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Forma de Pagamento</div>
      {formaAntiga && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 font-semibold">
          Este pedido foi feito como <strong>{pedido.pagamento.replace('Cartão ', '')}</strong>, que o grupo não aceita mais. Escolha abaixo como o membro vai pagar.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {PAGAMENTOS.filter(p => p !== 'A Definir' && (!formas || formas.includes(p))).map(p => (
          <button key={p} onClick={() => setPagamento(p)}
            className={`py-4 rounded-2xl font-black text-base transition-colors ${pagamento === p ? 'bg-green-700 text-white' : 'bg-white text-stone-600 border border-stone-200 active:bg-stone-50'}`}>
            {p === 'PIX' ? '📱 PIX' : p === 'Dinheiro' ? '💵 Dinheiro' : p === 'Cartão Crédito' ? '💳 Crédito' : '💳 Débito'}
          </button>
        ))}
      </div>

      {pagamento === 'Dinheiro' && (
        <div>
          <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-2">Valor Recebido (para calcular troco)</div>
          <input value={troco} onChange={e => setTroco(e.target.value)} placeholder={`Ex: ${(Math.ceil(total / 10) * 10).toFixed(2)}`}
            type="number" step="0.01"
            className="w-full border border-stone-200 rounded-xl px-4 py-3 text-xl font-bold focus:outline-none focus:border-green-500 bg-white"/>
          {troco && parseFloat(troco) >= total && (
            <div className="mt-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-center">
              <div className="text-xs text-amber-600 font-bold">TROCO</div>
              <div className="text-3xl font-black text-amber-700">{fmt(parseFloat(troco) - total)}</div>
            </div>
          )}
        </div>
      )}

      <button onClick={() => setEtapa(3)} disabled={!pagamento}
        className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800 disabled:opacity-40">
        Próximo → Finalizar
      </button>
    </div>
  )

  // ── ETAPA 3: Confirmação final ──────────────────────────────────────────────
  return (
    <div className="px-4 py-4 space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => setEtapa(2)} className="text-stone-400 text-2xl active:text-stone-600">←</button>
        <div className="flex-1 min-w-0">
          <div className="text-xl font-black text-stone-800 truncate">{pedido.clienteNome}</div>
          {pedido.clienteTel && <div className="text-xs text-stone-400">📱 {pedido.clienteTel}</div>}
          <div className="text-xs text-stone-400">📍 {pedido.unidade || 'Não informada'}</div>
        </div>
        <div className="text-xs text-stone-400 font-bold flex-shrink-0">ETAPA 3 DE 3</div>
      </div>

      <div className="flex gap-1.5">
        {[1,2,3].map(e => <div key={e} className={`flex-1 h-1.5 rounded-full ${e <= etapa ? 'bg-green-600' : 'bg-stone-200'}`}/>)}
      </div>

      <div className="bg-white rounded-2xl border border-stone-100 shadow-sm p-4 space-y-2">
        <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-2">Resumo Final</div>
        {itensSorted.map(it => {
          const p = produtos.find(x => x.id === it.produtoId)
          if (!p) return null
          return (
            <div key={it.produtoId} className="flex justify-between text-sm">
              <span className="text-stone-700"><span className="text-xs bg-stone-100 text-stone-500 px-1 rounded font-black mr-1">{p.cod}</span>{it.qty}× {p.nome}</span>
              <span className="font-black text-stone-700">{fmt(p.preco * it.qty)}</span>
            </div>
          )
        })}
        <div className="border-t border-stone-100 pt-2 flex justify-between font-black text-base">
          <span>Total</span><span className="text-green-700">{fmt(total)}</span>
        </div>
        <div className="flex justify-between text-sm text-stone-500">
          <span>Pagamento</span><span className="font-bold text-stone-700">{pagamento}</span>
        </div>
        {pagamento === 'Dinheiro' && troco && parseFloat(troco) >= total && (
          <div className="flex justify-between text-sm text-stone-500">
            <span>Troco</span><span className="font-bold text-amber-700">{fmt(parseFloat(troco) - total)}</span>
          </div>
        )}
        {obs && <div className="text-xs text-stone-400 italic mt-1">"{obs}"</div>}
      </div>

      <button onClick={() => onFinalizar(itens, pagamento, pagamento === 'Dinheiro' && troco ? (parseFloat(troco) - total).toFixed(2) : null, obs)}
        className="w-full py-5 bg-green-700 text-white rounded-2xl font-black text-xl active:bg-green-800 shadow-lg">
        ✅ Confirmar Entrega e Recebimento
      </button>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCREEN: PRODUTOS
// ═══════════════════════════════════════════════════════════════════════════════
// Filtro por unidade. Cada compra confirmada guarda a unidade da planilha que
// a originou (compras_confirmadas.unidade; NULL = grupo todo / ajuste manual).
// - "Todas as unidades": igual sempre foi — saldo do grupo inteiro.
// - Uma unidade: Pedido/Entregue/Reservado dela, "Compra da unidade" (só as
//   planilhas dela) e o saldo da unidade = compra da unidade − pedido dela.
//   Ao lado, o TOTAL DO GRUPO (compra de todas as unidades e saldo geral),
//   que é o que decide quanto a Korin tem que entregar no todo.
function ProdutosScreen({ produtos, pedidos = [], sobraAnterior = {}, comprasConfirmadas = [], unidades = [], onAdd, onEdit, onDelete }) {
  const [filtroUnidade, setFiltroUnidade] = useState('Todas')
  const porUnidade = filtroUnidade !== 'Todas'
  const cats = [...new Set([...CATS_ORDEM, ...produtos.map(p => p.categoria)])]
  // Totais do grupo (sempre) e da unidade selecionada (só quando filtrando)
  const totaisGrupo = getTotaisPorProduto(pedidos)
  const entreguesGrupo = getEntreguesPorProduto(pedidos)
  const pedidosUnidade = porUnidade ? pedidos.filter(p => (p.unidade || 'Não informada') === filtroUnidade) : []
  const totaisUnidade = getTotaisPorProduto(pedidosUnidade)
  const entreguesUnidade = getEntreguesPorProduto(pedidosUnidade)
  const confirmadoPorProdutoId = {}
  const confirmadoUnidadePorProdutoId = {}
  comprasConfirmadas.forEach(c => {
    confirmadoPorProdutoId[c.periodoProdutoId] = (confirmadoPorProdutoId[c.periodoProdutoId] || 0) + c.quantidadeUnd
    if (porUnidade && c.unidade === filtroUnidade) {
      confirmadoUnidadePorProdutoId[c.periodoProdutoId] = (confirmadoUnidadePorProdutoId[c.periodoProdutoId] || 0) + c.quantidadeUnd
    }
  })
  return (
    <div className="px-4 py-4 space-y-4">
      <div className="bg-stone-50 border border-stone-100 rounded-2xl px-4 py-3 text-sm text-stone-500 font-semibold text-center">
        Pra importar tabela nova ou virar o mês, use 📥 na aba Config.
      </div>
      {unidades.length > 1 && (
        <>
          <select value={filtroUnidade} onChange={e => setFiltroUnidade(e.target.value)}
            className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
            <option value="Todas">Todas as unidades</option>
            {unidades.map(u => <option key={u}>{u}</option>)}
          </select>
          {porUnidade && (
            <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-2.5 text-xs text-amber-700 font-semibold">
              Saldo da unidade = compra das planilhas de {filtroUnidade} − pedidos dela. O total do grupo aparece em "Grupo".
            </div>
          )}
        </>
      )}
      {cats.map(cat => {
        const list = produtos.filter(p => p.categoria === cat).sort((a, b) => a.cod - b.cod)
        if (!list.length) return null
        return (
          <div key={cat}>
            <div className="text-xs font-black uppercase tracking-widest mb-2 px-1 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: CAT_COR[cat] || '#888' }} />
              <span style={{ color: CAT_COR[cat] || '#555' }}>{cat}</span>
            </div>
            <div className="space-y-2">
              {list.map(prod => {
                const totalPedido = totaisGrupo[prod.id] || 0
                const totalEntregue = entreguesGrupo[prod.id] || 0
                const sobra = sobraAnterior[prod.cod] || 0
                const confirmado = confirmadoPorProdutoId[prod.id] ?? null
                const { restante, entregue, reservado } = calcEstoque(prod, totalPedido, sobra, confirmado, totalEntregue)
                const pedUn = totaisUnidade[prod.id] || 0
                const entUn = entreguesUnidade[prod.id] || 0
                const compraUn = confirmadoUnidadePorProdutoId[prod.id] ?? null
                const saldoUn = compraUn != null ? compraUn - pedUn : null
                return (
                <div key={prod.id} className={`bg-white rounded-2xl border px-3 py-3 flex items-center gap-3 shadow-sm ${prod.foraDaTabela ? 'border-amber-300' : 'border-stone-100'}`}>
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm font-black flex-shrink-0" style={{ background: CAT_COR[prod.categoria] || '#888' }}>
                    {prod.cod}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-stone-800 leading-tight">{prod.nome}</div>
                    <div className="text-xs text-stone-400">{prod.unidade}</div>
                    {prod.foraDaTabela && (
                      <div className="text-xs text-amber-700 font-bold mt-0.5">⚠️ Fora da última tabela importada — mantido por ter pedido em aberto</div>
                    )}
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <div className="text-base font-black text-green-700">{fmt(prod.preco)}</div>
                    {porUnidade ? (
                      (pedUn > 0 || compraUn != null || confirmado != null) && (
                        <>
                          <div className="text-[11px] text-stone-400 font-semibold whitespace-nowrap">
                            Pedido: {pedUn} · Entregue: {entUn} · Reservado: {Math.max(0, pedUn - entUn)}
                          </div>
                          {compraUn != null ? (
                            <div className={`text-xs font-black ${saldoUn < 0 ? 'text-red-600' : saldoUn === 0 ? 'text-amber-600' : 'text-stone-500'}`}>
                              Compra da unidade: {compraUn} → Saldo: {saldoUn}
                            </div>
                          ) : pedUn > 0 ? (
                            <div className="text-[11px] font-bold text-amber-600 whitespace-nowrap">Sem compra confirmada p/ esta unidade</div>
                          ) : null}
                          {confirmado != null && (
                            <div className="text-[11px] text-stone-400 font-semibold whitespace-nowrap border-t border-stone-100 mt-0.5 pt-0.5">
                              Grupo: compra {confirmado} · saldo <b className={restante < 0 ? 'text-red-600' : 'text-stone-600'}>{restante}</b>
                            </div>
                          )}
                        </>
                      )
                    ) : restante != null && (
                      <>
                        <div className="text-[11px] text-stone-400 font-semibold whitespace-nowrap">
                          Entregue: {entregue} · Reservado: {reservado}
                        </div>
                        <div className={`text-xs font-black ${restante < 0 ? 'text-red-600' : restante === 0 ? 'text-amber-600' : 'text-stone-500'}`}>
                          → Saldo: {restante}
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex gap-1.5 flex-shrink-0">
                    <button onClick={() => onEdit(prod)} className="p-2 rounded-xl bg-blue-50 text-base active:bg-blue-100">✏️</button>
                    <button onClick={() => onDelete(prod.id)} className="p-2 rounded-xl bg-red-50 text-base active:bg-red-100">🗑️</button>
                  </div>
                </div>
              )})}
            </div>
          </div>
        )
      })}
      <div style={{ height: 80 }} />
      <button onClick={onAdd} className="fixed bottom-20 right-4 w-16 h-16 bg-green-700 text-white rounded-full shadow-xl flex items-center justify-center z-10 active:scale-95 text-3xl">＋</button>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCREEN: DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
// Barra proporcional simples (CSS puro, sem lib de gráfico) — usada nos
// rankings e nos comparativos atual×anterior do Dashboard.
function BarraProporcional({ valor, max, color = '#15803d' }) {
  const pct = max > 0 ? Math.min(100, (Math.abs(valor) / max) * 100) : 0
  return (
    <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

function DashboardScreen({ pedidos, produtos, unidades = [], orgId, periodoAtualId, periodo }) {
  const [filtroUnidade, setFiltroUnidade] = useState('Todas')
  const [filtroOrigem, setFiltroOrigem]   = useState('Todas')
  const [comparativo, setComparativo]     = useState(undefined) // undefined = carregando, null = sem período anterior

  useEffect(() => {
    if (!orgId) return
    setComparativo(undefined)
    getComparativoPeriodoAnterior(orgId, periodoAtualId).then(setComparativo)
  }, [orgId, periodoAtualId])

  const getVal = p => calcTotal(p, produtos)
  const filtrar = (lista) => lista
    .filter(p => filtroUnidade === 'Todas' || (p.unidade || 'Não informada') === filtroUnidade)
    .filter(p => filtroOrigem === 'Todas' || p.origem === filtroOrigem)

  const lista = filtrar(pedidos)
  const listaEntregue = lista.filter(p => p.status === 'entregue')

  const clientesUnicos  = new Set(lista.map(p => p.clienteNome)).size
  const totalItens      = lista.reduce((s, p) => s + p.itens.reduce((a, i) => a + i.qty, 0), 0)
  const totalValor      = lista.reduce((s, p) => s + getVal(p), 0)

  // Ticket médio, membros atendidos e comparativo com o período anterior são
  // sempre em cima do que foi ENTREGUE — pedido pendente ainda pode mudar
  // (cancelar, ajustar item), não é venda realizada ainda.
  const membrosEntregues = new Set(listaEntregue.map(p => p.clienteNome)).size
  const valorEntregue    = listaEntregue.reduce((s, p) => s + getVal(p), 0)
  const ticketMedio      = listaEntregue.length > 0 ? valorEntregue / listaEntregue.length : 0

  const porOrigem = { whatsapp: lista.filter(p => p.origem !== 'catalogo'), catalogo: lista.filter(p => p.origem === 'catalogo') }

  const porPag = {}
  lista.forEach(p => { const k = p.pagamento || 'A Definir'; if (!porPag[k]) porPag[k] = { qtd:0, val:0 }; porPag[k].qtd++; porPag[k].val += getVal(p) })

  const montarPorProduto = (listaPedidos, produtosDoPeriodo) => {
    const mp = {}
    listaPedidos.forEach(p => {
      p.itens.forEach(it => {
        const pr = produtosDoPeriodo.find(x => x.id === it.produtoId)
        if (!pr) return
        if (!mp[pr.cod]) mp[pr.cod] = { cod: pr.cod, nome: pr.nome, preco: pr.preco, qty: 0, val: 0 }
        mp[pr.cod].qty += it.qty
        mp[pr.cod].val += pr.preco * it.qty
      })
    })
    return mp
  }
  const porProd  = montarPorProduto(lista, produtos)
  const prodList = Object.values(porProd).sort((a,b) => b.qty - a.qty)
  const maxProdQty = prodList[0]?.qty || 0

  const porUnidade = {}
  lista.forEach(p => { const u = p.unidade || 'Não informada'; if (!porUnidade[u]) porUnidade[u] = {qtd:0,val:0}; porUnidade[u].qtd++; porUnidade[u].val += getVal(p) })
  const unidList = Object.entries(porUnidade).sort(([,a],[,b]) => b.qtd - a.qtd)
  const maxUnidQtd = unidList[0]?.[1]?.qtd || 0

  // ── COMPARATIVO COM O PERÍODO ANTERIOR (sempre entregues, mesmo filtro) ──
  let comparativoView = null
  if (comparativo) {
    const pedidosAntEntregues = filtrar(comparativo.pedidos).filter(p => p.status === 'entregue')
    const membrosAnt  = new Set(pedidosAntEntregues.map(p => p.clienteNome)).size
    const valorAnt     = pedidosAntEntregues.reduce((s, p) => s + calcTotal(p, comparativo.produtos), 0)
    const ticketAnt     = pedidosAntEntregues.length > 0 ? valorAnt / pedidosAntEntregues.length : 0
    const porProdAnt = montarPorProduto(pedidosAntEntregues, comparativo.produtos)
    // Recalcula "atual" só com pedidos ENTREGUES (o ranking geral acima usa todos os status)
    const porProdAtualEntregue = montarPorProduto(listaEntregue, produtos)
    const cods = new Set([...Object.keys(porProdAnt), ...Object.keys(porProdAtualEntregue)])

    const produtosComparativo = [...cods].map(cod => {
      const atual = porProdAtualEntregue[cod]?.qty || 0
      const ant   = porProdAnt[cod]?.qty || 0
      const nome  = porProdAtualEntregue[cod]?.nome || porProdAnt[cod]?.nome || `Cód. ${cod}`
      return { cod, nome, atual, ant, delta: atual - ant }
    }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    const maxComparativoQty = Math.max(1, ...produtosComparativo.map(p => Math.max(p.atual, p.ant)))

    comparativoView = { nomeAnterior: comparativo.periodo.nome, membrosAnt, membrosAtual: membrosEntregues, ticketAnt, produtosComparativo, maxComparativoQty }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        <select value={filtroUnidade} onChange={e => setFiltroUnidade(e.target.value)}
          className="flex-1 min-w-0 border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
          <option value="Todas">Todas as unidades</option>
          {(unidades).map(u => <option key={u}>{u}</option>)}
        </select>
        <select value={filtroOrigem} onChange={e => setFiltroOrigem(e.target.value)}
          className="border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
          <option value="Todas">Todas</option>
          <option value="whatsapp">📋 WhatsApp</option>
          <option value="catalogo">🌐 Catálogo</option>
        </select>
      </div>

      {lista.length === 0 ? (
        <EmptyState icon="📊" text="Nenhum pedido para os filtros selecionados" />
      ) : (<>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Membros" value={clientesUnicos} color="teal" />
          <Stat label="Pedidos" value={lista.length} color="teal" />
          <Stat label="Itens" value={totalItens} color="amber" />
          <Stat label="Total" value={fmt(totalValor)} color="green" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Membros atendidos" value={membrosEntregues} color="teal" />
          <Stat label="Ticket médio" value={fmt(ticketMedio)} color="green" />
        </div>
        <div className="text-xs text-stone-400 -mt-2 px-1">Membros atendidos e ticket médio contam só pedido já entregue.</div>

        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm space-y-2">
          <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-1">Origem</div>
          {[['whatsapp','📋 WhatsApp'],['catalogo','🌐 Catálogo']].map(([orig, label]) => {
            const grp = porOrigem[orig]; if (!grp?.length) return null
            return <div key={orig} className="flex justify-between text-sm"><span className="font-semibold text-stone-700">{label} · {grp.length} pedido{grp.length!==1?'s':''}</span><span className="font-black text-green-700">{fmt(grp.reduce((s,p)=>s+getVal(p),0))}</span></div>
          })}
        </div>

        {Object.keys(porPag).length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
            <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-2">Pagamento</div>
            {Object.entries(porPag).sort(([,a],[,b])=>b.val-a.val).map(([k,d]) => (
              <div key={k} className="flex justify-between text-sm py-1.5 border-b border-stone-50 last:border-0">
                <span className="font-semibold text-stone-700">{k} · {d.qtd}×</span>
                <span className="font-black text-green-700">{fmt(d.val)}</span>
              </div>
            ))}
          </div>
        )}

        {prodList.length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
            <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-2">Top produtos mais vendidos</div>
            {prodList.slice(0,5).map((p,i) => (
              <div key={p.cod} className="py-2 border-b border-stone-50 last:border-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-stone-400 w-5">{i+1}</span>
                  <div className="flex-1 min-w-0"><div className="text-sm font-bold text-stone-800 truncate">{p.nome}</div><div className="text-xs text-stone-400">{p.qty} un.</div></div>
                  <span className="text-sm font-black text-green-700">{fmt(p.val)}</span>
                </div>
                <div className="pl-7"><BarraProporcional valor={p.qty} max={maxProdQty} /></div>
              </div>
            ))}
            {prodList.length > 5 && <>
              <div className="text-xs font-black text-stone-400 uppercase tracking-widest my-3">Menos vendidos</div>
              {/* Só entre os que já não apareceram no "Top produtos" acima (ranks 6+) —
                  senão, com poucos produtos no catálogo, as duas listas quase se repetem. */}
              {prodList.slice(5).slice(-5).reverse().map((p,i) => (
                <div key={`b${p.cod}`} className="flex items-center gap-2 py-2 border-b border-stone-50 last:border-0">
                  <span className="text-sm font-black text-stone-300 w-5">{prodList.length-i}</span>
                  <div className="flex-1 min-w-0"><div className="text-sm font-semibold text-stone-600 truncate">{p.nome}</div><div className="text-xs text-stone-300">{p.qty} un.</div></div>
                  <span className="text-sm font-bold text-stone-500">{fmt(p.val)}</span>
                </div>
              ))}
            </>}
          </div>
        )}

        {unidList.length > 0 && (
          <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
            <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-2">Ranking unidades</div>
            {unidList.map(([u,d],i) => (
              <div key={u} className="py-2 border-b border-stone-50 last:border-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-black w-5 ${i===0?'text-green-600':'text-stone-400'}`}>{i+1}</span>
                  <div className="flex-1 min-w-0"><div className="text-sm font-bold text-stone-800 truncate">{u}</div><div className="text-xs text-stone-400">{d.qtd} pedido{d.qtd!==1?'s':''}</div></div>
                  <span className="text-sm font-black text-green-700">{fmt(d.val)}</span>
                </div>
                <div className="pl-7"><BarraProporcional valor={d.qtd} max={maxUnidQtd} color="#0e7490" /></div>
              </div>
            ))}
          </div>
        )}

        {comparativo === undefined && (
          <div className="text-center text-sm text-stone-400 font-semibold py-2">Carregando comparativo…</div>
        )}
        {comparativoView && (
          <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm space-y-4">
            <div>
              <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Comparativo com o período anterior</div>
              <div className="text-xs text-stone-400">{comparativoView.nomeAnterior} × {periodo}</div>
            </div>

            <div>
              <div className="text-xs font-bold text-stone-500 mb-1.5">Membros atendidos (entregues)</div>
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <div className="flex justify-between text-xs text-stone-500 mb-0.5"><span>Atual</span><span className="font-black text-stone-700">{comparativoView.membrosAtual}</span></div>
                  <BarraProporcional valor={comparativoView.membrosAtual} max={Math.max(1, comparativoView.membrosAtual, comparativoView.membrosAnt)} />
                  <div className="flex justify-between text-xs text-stone-400 mt-2 mb-0.5"><span>{comparativoView.nomeAnterior}</span><span className="font-bold">{comparativoView.membrosAnt}</span></div>
                  <BarraProporcional valor={comparativoView.membrosAnt} max={Math.max(1, comparativoView.membrosAtual, comparativoView.membrosAnt)} color="#a8a29e" />
                </div>
                <div className={`text-sm font-black px-2 py-1 rounded-full flex-shrink-0 ${comparativoView.membrosAtual >= comparativoView.membrosAnt ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                  {comparativoView.membrosAtual >= comparativoView.membrosAnt ? '+' : ''}{comparativoView.membrosAtual - comparativoView.membrosAnt}
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center border-t border-stone-50 pt-3">
              <span className="text-xs font-bold text-stone-500">Ticket médio (entregues)</span>
              <span className="text-sm font-black text-stone-700">{fmt(ticketMedio)} <span className="text-stone-300 font-bold">vs</span> {fmt(comparativoView.ticketAnt)}</span>
            </div>

            {comparativoView.produtosComparativo.length > 0 && (
              <div className="border-t border-stone-50 pt-3">
                <div className="text-xs font-bold text-stone-500 mb-2">Produtos vendidos (entregues) — maiores variações</div>
                {comparativoView.produtosComparativo.slice(0, 8).map(p => (
                  <div key={p.cod} className="py-2 border-b border-stone-50 last:border-0">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-bold text-stone-800 truncate">{p.nome}</div>
                      <span className={`text-xs font-black px-1.5 py-0.5 rounded-full flex-shrink-0 ml-2 ${p.delta > 0 ? 'bg-green-100 text-green-700' : p.delta < 0 ? 'bg-red-100 text-red-600' : 'bg-stone-100 text-stone-500'}`}>
                        {p.delta > 0 ? '+' : ''}{p.delta}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-stone-400 w-16 flex-shrink-0">Atual {p.atual}</span>
                      <BarraProporcional valor={p.atual} max={comparativoView.maxComparativoQty} />
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-stone-300 w-16 flex-shrink-0">Ant. {p.ant}</span>
                      <BarraProporcional valor={p.ant} max={comparativoView.maxComparativoQty} color="#a8a29e" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </>)}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCREEN: FECHAMENTO
// ═══════════════════════════════════════════════════════════════════════════════
function FechamentoScreen({ pedidos, produtos, periodo, unidades, onPrintTodos, periodoNav, periodoObj, isCorrente, onArquivar, onDesarquivar, filtroImpressao, setFiltroImpressao, orgId, periodoAtualId, onRecarregar, isDedicanteUnidade }) {
  const [subTab, setSubTab]   = useState('resumo')
  const [filtroUnidadeResumo, setFiltroUnidadeResumo] = useState('Todas')
  const [mostrarConfirmarCompra, setMostrarConfirmarCompra] = useState(false)

  const pedidosResumo = pedidos.filter(p => filtroUnidadeResumo === 'Todas' || (p.unidade || 'Não informada') === filtroUnidadeResumo)

  const getV = p => calcTotal(p, produtos)
  const getCusto = p => p.itens.reduce((s, it) => { const pr = produtos.find(x => x.id === it.produtoId); return s + (pr?.precoCusto || 0) * it.qty }, 0)
  const total       = pedidosResumo.reduce((s, p) => s + getV(p), 0)
  const totalItensResumo = pedidosResumo.reduce((s, p) => s + p.itens.reduce((a, i) => a + i.qty, 0), 0)
  const totalCusto  = pedidosResumo.reduce((s, p) => s + getCusto(p), 0)
  const valorLiq    = total - totalCusto
  const margem      = total > 0 && totalCusto > 0 ? ((valorLiq / total) * 100).toFixed(1) : null
  const entregue    = pedidosResumo.filter(p => p.status === 'entregue').reduce((s, p) => s + getV(p), 0)

  const porPag = {}
  pedidosResumo.forEach(p => { const k = p.pagamento || 'A Definir'; porPag[k] = (porPag[k] || 0) + getV(p) })

  const porItem = {}
  pedidosResumo.forEach(p => p.itens.forEach(it => {
    const prod = produtos.find(x => x.id === it.produtoId)
    if (!prod) return
    if (!porItem[prod.id]) porItem[prod.id] = { cod: prod.cod, nome: prod.nome, unidade: prod.unidade, qty: 0, total: 0, custo: 0 }
    porItem[prod.id].qty   += it.qty
    porItem[prod.id].total += prod.preco * it.qty
    porItem[prod.id].custo += (prod.precoCusto || 0) * it.qty
  }))
  const itensList = Object.values(porItem).sort((a, b) => a.cod - b.cod)

  return (
    <div className="px-4 py-4 space-y-4">
      {periodoNav}
      {!isCorrente && periodoObj && !isDedicanteUnidade && (
        <div className="bg-white border border-stone-100 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
          <div className="text-sm text-stone-500 font-semibold">
            {periodoObj.status === 'arquivado' ? '🔒 Período arquivado' : '📂 Período aberto, mas não é o corrente'}
          </div>
          {periodoObj.status === 'arquivado' ? (
            <button onClick={() => onDesarquivar(periodoObj.id)}
              className="px-4 py-2 bg-stone-100 text-stone-700 rounded-xl font-black text-sm active:bg-stone-200 flex-shrink-0">
              🔓 Desarquivar
            </button>
          ) : (
            <button onClick={() => onArquivar(periodoObj.id)}
              className="px-4 py-2 bg-amber-100 text-amber-700 rounded-xl font-black text-sm active:bg-amber-200 flex-shrink-0">
              📦 Arquivar
            </button>
          )}
        </div>
      )}
      <div className="flex gap-2">
        {[['resumo','📋 Resumo'],['dashboard','📊 Dashboard']].map(([id,label]) => (
          <button key={id} onClick={() => setSubTab(id)}
            className={`px-4 py-2 rounded-full text-sm font-bold transition-colors ${subTab === id ? 'bg-green-700 text-white' : 'bg-white text-stone-500 border border-stone-200'}`}>
            {label}
          </button>
        ))}
      </div>
      {subTab === 'dashboard' && <DashboardScreen pedidos={pedidos} produtos={produtos} unidades={unidades} orgId={orgId} periodoAtualId={periodoAtualId} periodo={periodo} />}
      {subTab === 'resumo' && <>
      <div className="text-center">
        <div className="text-2xl font-black text-green-800">{periodo}</div>
        <div className="text-sm text-stone-500 font-semibold">Resumo do Clube Unido</div>
      </div>

      <select value={filtroUnidadeResumo} onChange={e => setFiltroUnidadeResumo(e.target.value)}
        className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
        <option value="Todas">Todas as unidades</option>
        {unidades.map(u => <option key={u}>{u}</option>)}
      </select>

      <div className="bg-green-800 text-white rounded-3xl p-5 shadow-lg space-y-3">
        <div>
          <div className="text-xs font-black text-green-400 uppercase tracking-widest">Total de vendas</div>
          <div className="text-5xl font-black">{fmt(total)}</div>
          <div className="text-sm text-green-300 mt-1">
            {pedidosResumo.length} pedido{pedidosResumo.length!==1?'s':''} · {totalItensResumo} {totalItensResumo!==1?'itens':'item'}
          </div>
        </div>
        {totalCusto > 0 && (
          <div className="border-t border-green-700 pt-3 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold text-green-300">Custo total</span>
              <span className="text-lg font-black text-green-200">{fmt(totalCusto)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm font-black text-white">Valor líquido</span>
              <span className="text-2xl font-black text-white">{fmt(valorLiq)}</span>
            </div>
            {margem && (
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-green-400">Margem geral</span>
                <span className={`text-sm font-black px-2 py-0.5 rounded-full ${parseFloat(margem) >= 0 ? 'bg-green-600 text-white' : 'bg-red-500 text-white'}`}>{margem}%</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
          <div className="text-xs text-stone-400 font-bold mb-1">ENTREGUE</div>
          <div className="text-xl font-black text-green-600">{fmt(entregue)}</div>
          <div className="text-xs text-stone-400">{pedidosResumo.filter(p => p.status === 'entregue').length} membros</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
          <div className="text-xs text-stone-400 font-bold mb-1">PENDENTE</div>
          <div className="text-xl font-black text-amber-600">{fmt(total - entregue)}</div>
          <div className="text-xs text-stone-400">{pedidosResumo.filter(p => p.status === 'pendente').length} membros</div>
        </div>
      </div>

      {Object.keys(porPag).length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
          <div className="text-xs font-black text-stone-500 uppercase tracking-widest mb-3">Por Forma de Pagamento</div>
          {Object.entries(porPag).map(([pag, val]) => (
            <div key={pag} className="flex justify-between py-2 border-b border-stone-50 last:border-0">
              <span className="text-sm font-semibold text-stone-700">{pag}</span>
              <span className="text-sm font-black text-green-700">{fmt(val)}</span>
            </div>
          ))}
        </div>
      )}

      {itensList.length > 0 && (
        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm">
          <div className="text-xs font-black text-stone-500 uppercase tracking-widest mb-3">Itens Pedidos (ordem catálogo)</div>
          {itensList.map((item, i) => (
            <div key={i} className="flex justify-between items-center py-2.5 border-b border-stone-50 last:border-0">
              <div>
                <div className="text-sm font-bold text-stone-800">
                  <span className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-black mr-1.5">{item.cod}</span>
                  {item.nome}
                </div>
                <div className="text-xs text-stone-400">{item.unidade}</div>
              </div>
              <div className="text-right flex-shrink-0 ml-3">
                <div className="text-base font-black text-green-700">{item.qty}× · {fmt(item.total)}</div>
                {item.custo > 0 && (
                  <div className="text-xs text-stone-400">
                    custo {fmt(item.custo)} · liq {fmt(item.total - item.custo)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {isDedicanteUnidade ? (
        <PlanilhaKorinCard produtos={produtos} pedidos={pedidos} periodo={periodo} unidades={unidades} />
      ) : (
        <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm space-y-2">
          <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Planilha pra Korin</div>
          <p className="text-sm text-stone-500">A exportação da planilha do pedido agora fica em <strong>Config → 🖨️ Relatórios</strong>.</p>
        </div>
      )}

      {isCorrente && !isDedicanteUnidade && (
        <div className="bg-white rounded-2xl border border-stone-100 shadow-sm p-4 space-y-2">
          <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Depois que a Korin entregar</div>
          <p className="text-sm text-stone-500">Suba a mesma planilha, agora com a quantidade que você realmente comprou. É esse passo que liga o estoque real do período.</p>
          <button onClick={() => setMostrarConfirmarCompra(true)}
            className="w-full py-3.5 bg-stone-100 text-stone-700 rounded-2xl font-black text-sm active:bg-stone-200">
            📥 Confirmar o que foi realmente comprado
          </button>
        </div>
      )}

      {pedidos.some(p => p.status === 'pendente') && (
        <>
          <select value={filtroImpressao} onChange={e => setFiltroImpressao(e.target.value)}
            className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
            <option value="Todas">Todas as unidades</option>
            {unidades.map(u => <option key={u}>{u}</option>)}
          </select>
          {pedidos.filter(p => p.status === 'pendente' && (filtroImpressao === 'Todas' || (p.unidade || 'Não informada') === filtroImpressao)).length > 0 ? (
            <button onClick={onPrintTodos} className="w-full py-4 bg-stone-800 text-white rounded-2xl font-black text-base flex items-center justify-center gap-2 active:bg-stone-900">
              🖨️ Imprimir Todos os Pedidos Pendentes
            </button>
          ) : (
            <div className="text-center text-sm text-stone-400 font-semibold py-2">Nenhum pedido pendente nessa unidade</div>
          )}
        </>
      )}
      </>}
      {mostrarConfirmarCompra && (
        <ModalConfirmarCompra
          periodoId={periodoAtualId}
          unidades={unidades}
          produtosAtuais={produtos}
          onConcluido={() => { setMostrarConfirmarCompra(false); onRecarregar?.() }}
          onClose={() => setMostrarConfirmarCompra(false)}
        />
      )}
      <div style={{ height: 20 }} />
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: CONFIRMAR COMPRA REALMENTE ENVIADA PRA KORIN
// ═══════════════════════════════════════════════════════════════════════════════
// Reimporta a MESMA planilha da Korin, só que agora preenchida com a
// quantidade (QTDE (CX)) que a Dedicante de fato mandou — mais confiável que
// o cálculo estimado dos pedidos. É esse upload que liga o estoque real do
// período (ver calcEstoque em lib/helpers.js): a partir daqui o "disponível"
// de cada produto passa a valer o que foi realmente comprado, não mais a
// estimativa de caixas abertas. Estoque é único por organização, não por
// unidade — a Korin vende só pra org inteira, então não faz sentido dividir
// aqui; separar por unidade continua sendo trabalho da entrega, não da compra.
const GRUPO_TODO = '__grupo_todo__'
function ModalConfirmarCompra({ periodoId, produtosAtuais, unidades = [], onConcluido, onClose }) {
  const [etapa, setEtapa]         = useState('upload') // upload | preview
  const [arquivo, setArquivo]     = useState(null)
  const [itens, setItens]         = useState([])
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando]   = useState(false)
  const [erro, setErro]           = useState('')
  // '' = ainda não escolheu · GRUPO_TODO = compra sem unidade · senão, nome da unidade
  const [unidade, setUnidade]     = useState('')
  const exigeUnidade = unidades.length > 0

  // Sugere a unidade pelo nome do arquivo ("...MAGALHAES BASTOS.xlsx" → "JC Magalhães Bastos").
  // É só sugestão: o select continua editável.
  const sugerirUnidade = (nomeArquivo) => {
    const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    const alvo = ` ${norm(nomeArquivo)} `
    const achadas = unidades.filter(u => {
      const miolo = norm(u).replace(/^(JC|IG|DIFUSAO|DIFUSÃO)\s+/, '')
      return miolo.length > 2 && alvo.includes(` ${miolo} `)
    })
    return achadas.length === 1 ? achadas[0] : ''
  }

  const handleFile = e => {
    const file = e.target.files?.[0]
    if (!file) return
    setErro('')
    setArquivo(file)
    setUnidade(sugerirUnidade(file.name))
  }

  const processar = async () => {
    if (!arquivo) return
    setCarregando(true); setErro('')
    try {
      const { produtos, diag } = await parseQtdeEnviada(arquivo)
      const comQtde = produtos
        .filter(p => p.qtdeEnviada > 0)
        .map(p => {
          const atual = produtosAtuais.find(x => x.cod === p.cod)
          return { cod: p.cod, nome: atual?.nome || p.nome, qtdeCaixas: p.qtdeEnviada, qtdCaixa: atual?.qtdCaixa || p.qtdCaixa || 0, achouNoCatalogo: !!atual }
        })
      if (!comQtde.length) {
        if (!diag.linhasComCodigo) {
          setErro(`Não achei nenhuma linha de produto (código numérico + descrição) nessa planilha. Abas lidas: ${diag.abasInfo.join(', ') || 'nenhuma'}.`)
        } else {
          const lido = diag.amostraQtde.length ? ` Valores lidos: ${diag.amostraQtde.join(' · ')}.` : ' A coluna estava vazia em todas as linhas.'
          setErro(`Li ${diag.linhasComCodigo} produtos, mas nenhum com quantidade na coluna ${diag.colunaQtde}${diag.cabecalhoAchado ? ' ("QTDE (CX)")' : ''}.${lido}`)
        }
        return
      }
      setItens(comQtde)
      setEtapa('preview')
    } catch {
      setErro('Erro ao ler a planilha. Confira se é um arquivo .xlsx válido.')
    } finally { setCarregando(false) }
  }

  const confirmarSalvar = async () => {
    setSalvando(true)
    // Cada envio SOMA ao estoque (não substitui). Subir a mesma planilha duas
    // vezes dobra as quantidades, então avisa antes se esse arquivo já entrou
    // neste período. Pode confirmar mesmo assim (ex.: planilha corrigida com o
    // mesmo nome), mas nunca por engano.
    if (arquivo?.name) {
      const jaEnviadas = (await getComprasConfirmadas(periodoId)).filter(c => c.observacao === arquivo.name)
      if (jaEnviadas.length) {
        const quando = new Date(Math.max(...jaEnviadas.map(c => new Date(c.criadoEm).getTime())))
          .toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        const seguir = await confirmar(`Esta planilha já foi enviada neste período (${quando}).\n\nEnviar de novo SOMA as quantidades outra vez e o estoque fica em dobro.\n\nEnviar mesmo assim?`)
        if (!seguir) { setSalvando(false); return }
      }
    }
    const payload = itens.map(it => ({ cod: it.cod, qtdeCaixas: it.qtdeCaixas }))
    const r = await registrarCompraConfirmada(periodoId, payload, arquivo?.name || null, unidade && unidade !== GRUPO_TODO ? unidade : null)
    setSalvando(false)
    if (!r.ok) { toast('Erro ao registrar: ' + r.error); return }
    toast(`Compra confirmada pra ${r.atualizados} produto${r.atualizados > 1 ? 's' : ''}`)
    onConcluido()
  }

  const naoAchados = itens.filter(i => !i.achouNoCatalogo)

  if (etapa === 'upload') return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end">
      <div className="bg-white w-full rounded-t-3xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div className="text-xl font-black">Confirmar compra enviada</div>
          <button onClick={onClose} className="p-2 rounded-full bg-stone-100 text-xl">✕</button>
        </div>
        <div className="bg-stone-50 border border-stone-100 rounded-2xl px-4 py-3 text-sm text-stone-500 font-semibold">
          Suba a mesma planilha da Korin, mas a que você já preencheu com as quantidades e enviou de
          verdade — não a tabela em branco. É esse número que passa a valer como estoque do período,
          em vez de só uma estimativa.
        </div>
        {!arquivo ? (
          <label>
            <div className="border-2 border-dashed border-green-300 rounded-2xl p-10 text-center cursor-pointer active:bg-green-50">
              <div className="text-5xl mb-3">📊</div>
              <div className="text-base font-black text-green-700">Escolher a planilha enviada</div>
              <div className="text-sm text-stone-400 mt-1">Arquivo .xlsx com "QTDE (CX)" preenchida</div>
            </div>
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} />
          </label>
        ) : (
          <div className="flex items-center gap-3 bg-stone-50 rounded-2xl p-4 border border-stone-100">
            <div className="text-3xl flex-shrink-0">📊</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-stone-800 truncate">{arquivo.name}</div>
              <button onClick={() => setArquivo(null)} className="text-xs text-stone-400 underline mt-0.5">Trocar arquivo</button>
            </div>
          </div>
        )}
        {arquivo && exigeUnidade && (
          <div>
            <div className="text-xs font-black text-stone-500 uppercase tracking-widest mb-1.5">Esta planilha é de qual unidade?</div>
            <select value={unidade} onChange={e => setUnidade(e.target.value)}
              className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-bold focus:outline-none focus:border-green-500 bg-white">
              <option value="">Escolha a unidade…</option>
              {unidades.map(u => <option key={u} value={u}>{u}</option>)}
              <option value={GRUPO_TODO}>Grupo todo (sem unidade)</option>
            </select>
          </div>
        )}
        {erro && <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700 font-semibold">{erro}</div>}
        <button onClick={processar} disabled={!arquivo || carregando || (exigeUnidade && !unidade)}
          className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800 disabled:opacity-50 flex items-center justify-center gap-2">
          {carregando ? <><span className="animate-spin inline-block">⟳</span> Lendo planilha…</> : '📊 Ler planilha'}
        </button>
      </div>
    </div>
  )

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end">
      <div className="bg-white w-full rounded-t-3xl flex flex-col" style={{ maxHeight: '90vh' }}>
        <div className="p-4 border-b border-stone-100 flex-shrink-0">
          <div className="flex justify-between items-center">
            <div>
              <div className="text-xl font-black">Conferir compra</div>
              <div className="text-sm text-stone-400">{itens.length} produtos com quantidade</div>
            </div>
            <button onClick={onClose} className="p-2 rounded-full bg-stone-100 text-xl">✕</button>
          </div>
        </div>

        {naoAchados.length > 0 && (
          <div className="px-4 pt-3 flex-shrink-0">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-800">
              ⚠️ {naoAchados.length} produto{naoAchados.length > 1 ? 's' : ''} da planilha não {naoAchados.length > 1 ? 'batem' : 'bate'} com o catálogo deste período (código não encontrado) — {naoAchados.length > 1 ? 'serão' : 'será'} ignorado{naoAchados.length > 1 ? 's' : ''}.
            </div>
          </div>
        )}

        <div className="overflow-y-auto flex-1 px-4 py-3 space-y-2 mt-2">
          {itens.filter(i => i.achouNoCatalogo).map(it => (
            <div key={it.cod} className="flex items-center gap-3 rounded-xl px-3 py-2.5 bg-stone-50">
              <div className="w-8 h-8 rounded-lg bg-green-700 text-white flex items-center justify-center text-xs font-black flex-shrink-0">{it.cod}</div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-stone-800 truncate">{it.nome}</div>
                <div className="text-xs text-stone-400">
                  {it.qtdeCaixas} caixa{it.qtdeCaixas !== 1 ? 's' : ''}{it.qtdCaixa > 0 ? ` × ${it.qtdCaixa} = ${it.qtdeCaixas * it.qtdCaixa} un.` : ' (sem un./embalagem configurada)'}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-stone-100 flex gap-3 flex-shrink-0">
          <button onClick={() => setEtapa('upload')}
            className="px-5 py-3.5 bg-stone-100 text-stone-600 rounded-2xl font-black active:bg-stone-200">← Voltar</button>
          <button onClick={confirmarSalvar} disabled={salvando}
            className="flex-1 py-3.5 bg-green-700 text-white rounded-2xl font-black text-base active:bg-green-800 disabled:opacity-50">
            {salvando ? '⟳ Salvando…' : '✅ Confirmar compra'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: PEDIDO
// ═══════════════════════════════════════════════════════════════════════════════
function ModalPedido({ pedido, produtos, unidades = [], orgId, formas, onSave, onClose }) {
  const [nome,  setNome]  = useState(pedido?.clienteNome || '')
  const [tel,   setTel]   = useState(pedido?.clienteTel  || '')
  const [pagto, setPagto] = useState(pedido?.pagamento   || 'A Definir')
  const [unidade, setUnidade] = useState(pedido?.unidade || '')
  const [itens, setItens] = useState(pedido?.itens       || [])
  const [busca, setBusca] = useState('')
  const [clientesConhecidos, setClientesConhecidos] = useState([])
  useEffect(() => { if (orgId) listarClientes(orgId).then(setClientesConhecidos) }, [orgId])

  // Autocompletar (datalist nativo) — só pra pedido novo, e só preenche o que
  // ainda está vazio, pra nunca sobrescrever o que a coordenadora já digitou.
  const handleNome = v => {
    setNome(v)
    if (pedido) return
    const match = clientesConhecidos.find(c => c.nome.trim().toLowerCase() === v.trim().toLowerCase())
    if (match) {
      if (!tel.trim()) setTel(match.telefone)
      // Não preenche sozinho uma unidade que foi encerrada nesse meio-tempo —
      // ela precisa escolher outra de propósito.
      const unidadeAinda = unidades.find(u => u.nome === match.unidade)
      if (match.unidade && unidadeAinda?.aberto !== false) setUnidade(match.unidade)
    }
  }

  const getQty = (id) => itens.find(i => i.produtoId === id)?.qty || 0
  const setQty = (id, qty) => {
    if (qty <= 0) setItens(prev => prev.filter(i => i.produtoId !== id))
    else setItens(prev => {
      const ex = prev.find(i => i.produtoId === id)
      return ex ? prev.map(i => i.produtoId === id ? { ...i, qty } : i) : [...prev, { produtoId: id, qty }]
    })
  }

  const total = itens.reduce((s, it) => { const p = produtos.find(x => x.id === it.produtoId); return s + (p ? p.preco * it.qty : 0) }, 0)
  const cats  = [...new Set([...CATS_ORDEM, ...produtos.map(p => p.categoria)])]
  const prodFiltrados = produtos
    .filter(p => p.nome.toLowerCase().includes(busca.toLowerCase()) || p.cod.toString() === busca.trim())
    .sort((a, b) => a.cod - b.cod)

  const handleSave = () => {
    if (!nome.trim())      { toast('Informe o nome do membro'); return }
    if (!unidade)          { toast('Selecione a unidade de retirada'); return }
    // "Encerrar pedidos" bloqueia só pedido NOVO — ajustar um pedido que já
    // existia antes de encerrar (item, quantidade) continua permitido, senão
    // ela fica impedida de corrigir algo que ainda precisa entregar.
    if (!pedido && unidades.find(u => u.nome === unidade)?.aberto === false) {
      toast('Esta unidade está com pedidos encerrados — escolha outra')
      return
    }
    if (!itens.length)     { toast('Adicione pelo menos 1 item'); return }
    onSave({ ...pedido, clienteNome: nome.trim(), clienteTel: tel, pagamento: pagto, itens, unidade, origem: pedido?.origem || 'whatsapp' })
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex flex-col justify-end">
      <div className="bg-stone-50 rounded-t-3xl flex flex-col overflow-hidden" style={{ maxHeight: '93vh' }}>
        <div className="bg-white flex items-center justify-between px-5 py-4 border-b border-stone-100 rounded-t-3xl flex-shrink-0">
          <div>
            <div className="text-lg font-black text-stone-800">{pedido ? 'Editar Pedido' : 'Novo Pedido'}</div>
            {itens.length > 0 && <div className="text-sm font-bold text-green-700">{fmt(total)} · {itens.length} item(ns)</div>}
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-stone-100 text-xl">✕</button>
        </div>

        <div className="overflow-y-auto flex-1 px-4 py-4 space-y-4">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-100 space-y-3">
            <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Membro</div>
            <input value={nome} onChange={e => handleNome(e.target.value)} placeholder="Nome completo *" list="clientes-lista"
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base font-semibold focus:outline-none focus:border-green-500" />
            <datalist id="clientes-lista">
              {clientesConhecidos.map(c => <option key={c.telefone} value={c.nome} />)}
            </datalist>
            <input value={tel} onChange={e => setTel(e.target.value)} placeholder="WhatsApp (opcional)"
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-green-500" />
            <select value={unidade} onChange={e => setUnidade(e.target.value)}
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base bg-white focus:outline-none focus:border-green-500 font-semibold">
              <option value="" disabled>Selecione a unidade de retirada *</option>
              {unidades.map(u => (
                <option key={u.id} value={u.nome} disabled={u.aberto === false && u.nome !== pedido?.unidade}>
                  {u.nome}{u.aberto === false ? ' (pedidos encerrados)' : ''}
                </option>
              ))}
            </select>
            <select value={pagto} onChange={e => setPagto(e.target.value)}
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base bg-white focus:outline-none focus:border-green-500 font-semibold">
              {PAGAMENTOS.filter(p => p === 'A Definir' || !formas || formas.includes(p) || p === pagto).map(p => <option key={p}>{p}</option>)}
            </select>
          </div>

          {itens.length > 0 && (
            <div className="bg-green-50 rounded-2xl p-4 border border-green-100">
              <div className="text-xs font-black text-green-700 uppercase tracking-widest mb-3">✅ Selecionados ({itens.length})</div>
              {sortByCod(itens, produtos).map(it => {
                const p = produtos.find(x => x.id === it.produtoId)
                if (!p) return null
                return (
                  <div key={it.produtoId} className="flex items-center justify-between py-2 border-b border-green-100 last:border-0">
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="text-sm font-bold text-stone-700 truncate">
                        <span className="text-xs bg-green-200 text-green-800 px-1.5 py-0.5 rounded font-black mr-1.5">{p.cod}</span>
                        {p.nome}
                      </div>
                      <div className="text-xs text-green-700 font-bold">{fmt(p.preco * it.qty)}</div>
                    </div>
                    <QtyCtrl qty={it.qty} onChange={qty => setQty(p.id, qty)} />
                  </div>
                )
              })}
              <div className="flex justify-between pt-3 mt-1">
                <span className="text-sm font-black text-stone-700">Total</span>
                <span className="text-base font-black text-green-800">{fmt(total)}</span>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-100">
            <div className="text-xs font-black text-stone-400 uppercase tracking-widest mb-3">Catálogo Korin</div>
            <div className="relative mb-3">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-sm">🔍</span>
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome ou código (ex: 09)…"
                className="w-full pl-8 pr-3 py-2.5 border border-stone-200 rounded-xl text-sm focus:outline-none focus:border-green-500" />
            </div>
            {(busca ? [null] : cats).map((cat, ci) => {
              const list = (busca ? prodFiltrados : produtos.filter(p => p.categoria === cat)).sort((a, b) => a.cod - b.cod)
              if (!list.length) return null
              return (
                <div key={cat || ci}>
                  {cat && <div className="text-xs font-black uppercase tracking-widest mt-3 mb-2" style={{ color: CAT_COR[cat] || '#888' }}>{cat}</div>}
                  {list.map(prod => (
                    <div key={prod.id} className="flex items-center py-2.5 border-b border-stone-50 last:border-0">
                      <span className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-black mr-2 flex-shrink-0">{prod.cod}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-stone-700 leading-tight">{prod.nome}</div>
                        <div className="text-xs text-stone-400">{prod.unidade} · <span className="font-black text-green-700">{fmt(prod.preco)}</span></div>
                      </div>
                      <QtyCtrl qty={getQty(prod.id)} onChange={qty => setQty(prod.id, qty)} />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        </div>

        <div className="bg-white border-t border-stone-100 px-4 py-4 flex-shrink-0">
          <button onClick={handleSave} className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800">
            {pedido ? 'Salvar Alterações' : `Salvar Pedido${itens.length ? ' — ' + fmt(total) : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: DETALHE
// ═══════════════════════════════════════════════════════════════════════════════
function ModalDetalhe({ pedido, produtos, onClose, onPrint, onReabrir }) {
  const total = calcTotal(pedido, produtos)
  const [fotos, setFotos] = useState({})
  useEffect(() => { getMapaFotos().then(setFotos) }, [])
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex flex-col justify-end">
      <div className="bg-stone-50 rounded-t-3xl flex flex-col overflow-hidden" style={{ maxHeight: '90vh' }}>
        <div className="bg-white flex items-center justify-between px-5 py-4 border-b border-stone-100 rounded-t-3xl flex-shrink-0">
          <div>
            <div className="text-2xl font-black text-stone-800">{pedido.clienteNome}</div>
            {pedido.clienteTel && <div className="text-xs text-stone-400 mt-0.5">📱 {pedido.clienteTel}</div>}
          </div>
          <div className="flex gap-2">
            <button onClick={onPrint} className="p-2.5 rounded-full bg-stone-100 text-xl active:bg-stone-200">🖨️</button>
            <button onClick={onClose} className="p-2.5 rounded-full bg-stone-100 text-xl active:bg-stone-200">✕</button>
          </div>
        </div>
        <div className="overflow-y-auto flex-1 p-4 space-y-2">
          {sortByCod(pedido.itens, produtos).map((it, i) => {
            const p = produtos.find(x => x.id === it.produtoId)
            if (!p) return null
            const foto = fotoDoProduto(p, fotos)
            return (
              <div key={i} className="bg-white rounded-2xl px-4 py-3.5 border border-stone-100 shadow-sm flex justify-between items-center gap-3">
                {foto && <img src={foto} alt="" className="w-11 h-11 rounded-xl object-cover flex-shrink-0 bg-stone-50" loading="lazy" />}
                <div className="flex-1 min-w-0">
                  <div className="text-base font-black text-stone-800">
                    <span className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded font-black mr-1.5">{p.cod}</span>
                    <span className="text-green-700">{it.qty}×</span> {p.nome}
                  </div>
                  <div className="text-xs text-stone-400 mt-0.5">{p.unidade} · {fmt(p.preco)} cada</div>
                </div>
                <div className="text-base font-black text-green-700 flex-shrink-0 ml-3">{fmt(p.preco * it.qty)}</div>
              </div>
            )
          })}
          <div className="bg-green-800 text-white rounded-2xl p-5 mt-2">
            <div className="flex justify-between items-center">
              <span className="text-base font-black">TOTAL</span>
              <span className="text-3xl font-black">{fmt(total)}</span>
            </div>
            {pedido.pagamento && <div className="text-xs text-green-300 font-bold mt-1">{pedido.pagamento}</div>}
          </div>
          {onReabrir && (
            <button onClick={onReabrir}
              className="w-full py-3 rounded-2xl border-2 border-amber-400 bg-amber-50 text-amber-700 font-black text-sm active:bg-amber-100">
              ↩️ Voltar para entrega (marcar como pendente)
            </button>
          )}
        </div>
      </div>
    </div>
  )
}


// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: PRODUTO
// ═══════════════════════════════════════════════════════════════════════════════
function LabelField({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-black text-stone-500 uppercase tracking-widest mb-1.5">{label}</label>
      {children}
    </div>
  )
}

function ModalProduto({ produto, onSave, onClose }) {
  const [nome,       setNome]       = useState(produto?.nome          || '')
  const [un,         setUn]         = useState(produto?.unidade       || '')
  const [preco,      setPreco]      = useState(produto?.preco?.toString()      || '')
  const [precoCusto, setPrecoCusto] = useState(produto?.precoCusto?.toString() || '')
  const [cat,        setCat]        = useState(produto?.categoria     || 'Frangos 1kg')

  const margem = preco && precoCusto && parseFloat(precoCusto) > 0
    ? (((parseFloat(preco) - parseFloat(precoCusto)) / parseFloat(precoCusto)) * 100).toFixed(1)
    : null

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-end">
      <div className="bg-white w-full rounded-t-3xl p-5 space-y-3" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="flex justify-between items-center mb-1">
          <div className="text-xl font-black">{produto ? 'Editar Produto' : 'Novo Produto'}</div>
          <button onClick={onClose} className="p-2 rounded-full bg-stone-100 text-xl">✕</button>
        </div>

        <LabelField label="Nome do produto *">
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: Coxa S/Transg Cong"
            className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base font-semibold focus:outline-none focus:border-green-500" />
          {produto?.nomeOriginalKorin && produto.nomeOriginalKorin !== nome && (
            <div className="text-xs text-stone-400 mt-1">Nome na tabela da Korin: {produto.nomeOriginalKorin}</div>
          )}
        </LabelField>

        <LabelField label="Unidade / Embalagem">
          <input value={un} onChange={e => setUn(e.target.value)} placeholder="Ex: Pacote 1kg, Bandeja 600gr"
            className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-green-500" />
        </LabelField>

        <LabelField label="Categoria">
          <select value={cat} onChange={e => setCat(e.target.value)}
            className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base bg-white focus:outline-none focus:border-green-500 font-semibold">
            {CATS_ORDEM.map(c => <option key={c}>{c}</option>)}
          </select>
        </LabelField>

        <div className="grid grid-cols-2 gap-3">
          <LabelField label="Preço de venda (R$) *">
            <input value={preco} onChange={e => setPreco(e.target.value)} placeholder="0,00" type="number" step="0.01" min="0"
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base font-bold text-green-700 focus:outline-none focus:border-green-500" />
          </LabelField>
          <LabelField label="Preço de custo (R$)">
            <input value={precoCusto} onChange={e => setPrecoCusto(e.target.value)} placeholder="0,00" type="number" step="0.01" min="0"
              className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base font-bold text-stone-500 focus:outline-none focus:border-amber-400" />
          </LabelField>
        </div>

        {margem !== null && (
          <div className={`rounded-xl px-4 py-2.5 text-sm font-bold text-center ${parseFloat(margem) >= 0 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            Margem: {margem}% {parseFloat(margem) >= 0 ? '📈' : '📉'}
          </div>
        )}

        <button onClick={() => {
          if (!nome.trim() || !preco) { toast('Preencha nome e preço de venda'); return }
          const nomeMudou = !produto || produto.nome !== nome.trim()
          onSave({ ...produto, nome: nome.trim(), unidade: un, preco: parseFloat(preco), precoCusto: precoCusto ? parseFloat(precoCusto) : null, categoria: cat, nomeCustomizado: nomeMudou ? true : (produto?.nomeCustomizado || false) })
        }} className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800 mt-2">
          {produto ? 'Salvar Alterações' : 'Adicionar Produto'}
        </button>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENTES MICRO
// ═══════════════════════════════════════════════════════════════════════════════
function QtyCtrl({ qty, onChange }) {
  return (
    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
      {qty > 0 && <>
        <button onClick={() => onChange(qty - 1)} className="w-8 h-8 rounded-full bg-stone-100 text-stone-600 font-black text-lg flex items-center justify-center active:bg-stone-200">−</button>
        <span className="text-base font-black text-green-700 w-5 text-center">{qty}</span>
      </>}
      <button onClick={() => onChange(qty + 1)}
        className={`w-8 h-8 rounded-full font-black text-lg flex items-center justify-center ${qty > 0 ? 'bg-green-600 text-white active:bg-green-700' : 'bg-green-100 text-green-700 active:bg-green-200'}`}>
        +
      </button>
    </div>
  )
}

function Stat({ label, value, color, small }) {
  const c = { green: 'text-green-700', amber: 'text-amber-600', teal: 'text-teal-700' }
  return (
    <div className="bg-white rounded-2xl p-3 text-center shadow-sm border border-stone-100">
      <div className={`${small ? 'text-lg' : 'text-3xl'} font-black ${c[color]}`}>{value}</div>
      <div className="text-xs font-bold text-stone-600">{label}</div>
    </div>
  )
}

function EmptyState({ icon, text }) {
  return (
    <div className="text-center py-16 text-stone-400 space-y-2">
      <div className="text-5xl">{icon}</div>
      <p className="text-sm font-bold">{text}</p>
    </div>
  )
}

function SectionLabel({ icon, text, color }) {
  const c = { green: 'text-green-600', amber: 'text-amber-600' }
  return <div className={`text-xs font-black uppercase tracking-widest mb-2 flex items-center gap-1.5 ${c[color]}`}>{icon} {text}</div>
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: COLAR PEDIDO DO WHATSAPP
// ═══════════════════════════════════════════════════════════════════════════════
function ModalColarPedido({ produtos, unidades = [], orgId, formas, onSave, onClose }) {
  const [etapa, setEtapa]     = useState(1)       // 1=colar, 2=confirmar
  const [texto, setTexto]     = useState('')
  const [unidade, setUnidade] = useState('')
  const [loading, setLoading] = useState(false)
  const [erro, setErro]       = useState('')
  const [parsed, setParsed]   = useState(null)    // { nome, itens }
  const [nome, setNome]       = useState('')
  const [tel, setTel]         = useState('')
  const [pagto, setPagto]     = useState('A Definir')
  const [clientesConhecidos, setClientesConhecidos] = useState([])
  useEffect(() => { if (orgId) listarClientes(orgId).then(setClientesConhecidos) }, [orgId])

  // Autocompletar (datalist nativo) — preenche telefone/unidade quando o nome
  // (digitado ou já vindo da interpretação por IA) bate com cliente conhecido.
  const handleNome = v => {
    setNome(v)
    const match = clientesConhecidos.find(c => c.nome.trim().toLowerCase() === v.trim().toLowerCase())
    if (match) {
      if (!tel.trim()) setTel(match.telefone)
      // Não preenche sozinho uma unidade que foi encerrada nesse meio-tempo.
      const unidadeAinda = unidades.find(u => u.nome === match.unidade)
      if (match.unidade && unidadeAinda?.aberto !== false) setUnidade(match.unidade)
    }
  }

  const interpretar = async () => {
    if (!texto.trim()) return
    setLoading(true)
    setErro('')
    try {
      const res = await fetch('/api/interpretar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texto,
          catalogo: produtos.map(p => ({ cod: p.cod, nome: p.nome, unidade: p.unidade })),
        })
      })
      const data = await res.json()
      const raw  = data.content?.[0]?.text || ''
      const obj  = JSON.parse(raw.replace(/```json|```/g, '').trim())

      // Resolver cod → produtoId
      const itensResolvidos = (obj.itens || []).reduce((acc, it) => {
        const prod = produtos.find(p => p.cod === it.cod)
        if (prod && it.qty > 0) acc.push({ produtoId: prod.id, qty: it.qty })
        return acc
      }, [])

      if (!itensResolvidos.length) throw new Error('Nenhum item reconhecido. Verifique os códigos ou o nome dos produtos.')

      setParsed({ nome: obj.nome || '', itens: itensResolvidos })
      handleNome(obj.nome || '')
      setEtapa(2)
    } catch (e) {
      setErro(e.message || 'Erro ao interpretar. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  const confirmar = () => {
    if (!nome.trim()) { toast('Informe o nome do membro'); return }
    if (!unidade)     { toast('Selecione a unidade de retirada'); return }
    if (unidades.find(u => u.nome === unidade)?.aberto === false) {
      toast('Esta unidade está com pedidos encerrados — escolha outra')
      return
    }
    onSave({ clienteNome: nome.trim(), clienteTel: tel, pagamento: pagto, itens: parsed.itens, unidade, origem: 'whatsapp' })
  }

  const total = parsed
    ? parsed.itens.reduce((s, it) => {
        const p = produtos.find(x => x.id === it.produtoId)
        return s + (p ? p.preco * it.qty : 0)
      }, 0)
    : 0

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex flex-col justify-end">
      <div className="bg-stone-50 rounded-t-3xl flex flex-col overflow-hidden" style={{ maxHeight: '92vh' }}>

        {/* Header */}
        <div className="bg-white flex items-center justify-between px-5 py-4 border-b border-stone-100 rounded-t-3xl flex-shrink-0">
          <div>
            <div className="text-lg font-black text-stone-800">📋 Colar Pedido do WhatsApp</div>
            <div className="text-xs text-stone-400">{etapa === 1 ? 'Cole a mensagem do membro' : 'Confirme os dados'}</div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-stone-100 text-xl">✕</button>
        </div>

        <div className="overflow-y-auto flex-1 px-4 py-4 space-y-4">

          {/* ETAPA 1: colar texto */}
          {etapa === 1 && <>
            <textarea
              value={texto}
              onChange={e => setTexto(e.target.value)}
              placeholder={"Cole aqui a mensagem do WhatsApp:\n\nJane\nCódigo 8: 2 bandejas\nCódigo 9: 2 bandejas\n..."}
              rows={10}
              className="w-full border border-stone-200 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 bg-white resize-none"
            />
            {erro && <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700 font-semibold">{erro}</div>}
            <button onClick={interpretar} disabled={loading || !texto.trim()}
              className="w-full py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800 disabled:opacity-40 flex items-center justify-center gap-2">
              {loading ? <><span className="animate-spin">⟳</span> Interpretando…</> : '🤖 Interpretar Pedido'}
            </button>
          </>}

          {/* ETAPA 2: confirmar */}
          {etapa === 2 && parsed && <>
            <div className="bg-white rounded-2xl p-4 border border-stone-100 shadow-sm space-y-3">
              <div className="text-xs font-black text-stone-400 uppercase tracking-widest">Membro</div>
              <input value={nome} onChange={e => handleNome(e.target.value)} placeholder="Nome completo *" list="clientes-lista-colar"
                className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base font-semibold focus:outline-none focus:border-green-500"/>
              <datalist id="clientes-lista-colar">
                {clientesConhecidos.map(c => <option key={c.telefone} value={c.nome} />)}
              </datalist>
              <input value={tel} onChange={e => setTel(e.target.value)} placeholder="WhatsApp (opcional)"
                className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-green-500"/>
              <select value={unidade} onChange={e => setUnidade(e.target.value)}
                className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base bg-white focus:outline-none focus:border-green-500 font-semibold">
                <option value="" disabled>Selecione a unidade de retirada *</option>
                {unidades.map(u => (
                  <option key={u.id} value={u.nome} disabled={u.aberto === false}>
                    {u.nome}{u.aberto === false ? ' (pedidos encerrados)' : ''}
                  </option>
                ))}
              </select>
              <select value={pagto} onChange={e => setPagto(e.target.value)}
                className="w-full border border-stone-200 rounded-xl px-4 py-3 text-base bg-white focus:outline-none focus:border-green-500 font-semibold">
                {PAGAMENTOS.filter(p => p === 'A Definir' || !formas || formas.includes(p) || p === pagto).map(p => <option key={p}>{p}</option>)}
              </select>
            </div>

            <div className="bg-green-50 rounded-2xl p-4 border border-green-100">
              <div className="text-xs font-black text-green-700 uppercase tracking-widest mb-3">✅ Itens Identificados ({parsed.itens.length})</div>
              {sortByCod(parsed.itens, produtos).map(it => {
                const p = produtos.find(x => x.id === it.produtoId)
                if (!p) return null
                return (
                  <div key={it.produtoId} className="flex justify-between items-center py-2 border-b border-green-100 last:border-0">
                    <span className="text-sm font-bold text-stone-700">
                      <span className="text-xs bg-green-200 text-green-800 px-1.5 py-0.5 rounded font-black mr-1.5">{p.cod}</span>
                      {it.qty}× {p.nome}
                    </span>
                    <span className="text-sm font-black text-green-700">{fmt(p.preco * it.qty)}</span>
                  </div>
                )
              })}
              <div className="flex justify-between pt-3 mt-1 font-black">
                <span className="text-stone-700">Total</span>
                <span className="text-green-800">{fmt(total)}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setEtapa(1)} className="px-5 py-4 bg-stone-100 text-stone-600 rounded-2xl font-black active:bg-stone-200">← Redigitar</button>
              <button onClick={confirmar} className="flex-1 py-4 bg-green-700 text-white rounded-2xl font-black text-lg active:bg-green-800">
                Salvar Pedido — {fmt(total)}
              </button>
            </div>
          </>}

        </div>
      </div>
    </div>
  )
}
