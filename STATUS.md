# STATUS — Clube de Compras Korin (Sistema 2)

> Status vivo do projeto. Atualizar a cada mudança relevante (merge feito, feature nova, decisão
> tomada, teste realizado) e sempre commitar na `main` — é o mecanismo pra qualquer sessão nova
> retomar o contexto sem o Junior precisar reexplicar tudo de novo.
>
> **Próximo assunto a retomar (sinalizado pelo Junior em 09/09, ainda não iniciado)**: a
> integração com Asaas — ver itens 16 e 17 do Pendente e a seção "Integração com Asaas" mais
> abaixo. Resumindo: Pix não apareceu no único teste real (sandbox) feito até agora, e o ciclo
> completo (cobrança → pagamento confirmado → webhook atualiza `pago_ate` sozinho) nunca foi
> validado ponta a ponta com pagamento de verdade. Junior pediu só pra anotar por enquanto —
> "veremos depois", nada a fazer aqui até ele retomar o assunto.
>
> **Atualização 01/10/2026 — Asaas em produção e validado ponta a ponta**: a pendência "Asaas"
> deste topo foi resolvida. Cobrança real por Pix, webhook, liberação de acesso e estorno foram
> testados em produção (conta Asaas de produção). Detalhes, decisões e pendências na seção
> **"Asaas em produção (01/10/2026)"** logo antes de "Pendente / próximos passos". Os itens 16 e
> 17 do Pendente ficaram obsoletos (eram do sandbox) e foram substituídos por esse registro.
>
> **Atualização (mesmo dia, complementar)**: **bug real corrigido — "there is no unique or
> exclusion constraint matching the ON CONFLICT specification" ao salvar foto pela nova tela do
> `/gestor`.** Causa: o índice único de `cod` criado pra essa feature (`fotos_produtos_korin_
> add_cod`) era **parcial** (`WHERE cod IS NOT NULL`) — Postgres só usa um índice parcial como alvo
> de `ON CONFLICT` se a cláusula repetir o mesmo `WHERE`, e o upsert do supabase-js não faz isso,
> só manda `ON CONFLICT (cod)` puro. **Corrigido**: trocado pra índice único comum (sem `WHERE`) —
> Postgres já trata `NULL` como "não repetido" por padrão em índice único, então continua
> permitindo várias linhas com `cod` vazio, sem precisar do parcial. Migração
> `fotos_produtos_korin_cod_key_nao_parcial`. Testado direto no banco (insert + upsert reais numa
> transação revertida) confirmando que resolve, e conferido que os dados reais continuam intactos
> (39 fotos, 38 com código, nada mudou). **Confirmado pelo Junior em produção: tela de cadastro de
> foto funcionando ponta a ponta** (login como platform_admin, upload de arquivo, casamento por
> código).
>
> **Atualização (mesmo dia, complementar)**: **tela de cadastro de foto em `/gestor` — implementado
> e mesclado na `main`.** Antes, cadastrar foto de produto era 100% manual — eu (Claude) chamava
> `api/gestor-fotos.js` direto por API a pedido do Junior, sem UI nenhuma. Agora tem uma aba "📷
> Fotos" no painel do gestor: lista todo produto já visto em qualquer organização (código + nome,
> cruzado com `periodo_produtos` — RLS pública), o que já tem foto e o que falta (sem foto aparece
> primeiro); clica, escolhe a imagem do próprio aparelho (upload de arquivo de verdade, não
> precisa mais de link pronto em outro site) e salva; também dá pra cadastrar produto novo na mão
> (código + nome) se ele ainda não apareceu em nenhum período importado. `api/gestor-fotos.js`
> ganhou autenticação por sessão de platform_admin (Bearer token, validado direto na API REST do
> GoTrue — mesmo padrão de `api/dedicante.js`), mantendo o token estático `CRON_SECRET` de antes
> pra automação; endpoint aceita `imagemBase64`+`mimeType` (upload real, limite 4MB) além do
> `urlOrigem` de sempre. `src/lib/fotosGestor.js` novo. Continua em 12/12 funções do Hobby
> (endpoint reaproveitado). Validado: `npx vite build` limpo; QA visual via harness Playwright
> descartável em desktop e mobile — achado e corrigido um bug real no processo (botão "📷 Foto" do
> cadastro manual cortava fora da tela no mobile, corrigido pra empilhar em vez de estourar).
> **Testado em produção pelo Junior — funcionando.** Achou 1 bug real no meio do caminho (erro de
> índice parcial no `ON CONFLICT`, ver entrada acima com o fix) — depois de corrigido, confirmou
> tudo certo ponta a ponta.
>
> **Atualização (mesmo dia, complementar)**: **foto de produto passa a casar por código da Korin,
> não só por nome — implementado e mesclado na `main`.** Motivo: investigando por que a planilha
> própria da coordenadora (ver entrada anterior) achou foto pra só 3 de 40 produtos, achei a causa
> raiz — o banco de fotos (`fotos_produtos_korin`, 39 linhas, compartilhado entre organizações) era
> casado 100% por texto do nome normalizado, e esse texto foi catalogado a partir da planilha
> **oficial** da Korin, que embute a embalagem na própria descrição (ex: "COXA NGMO CONG PCT **CX
> C/17KG C/17 PCT**"). Planilha caseira de coordenadora não tem esse trecho na célula do nome —
> mesmo produto real, texto diferente, casamento falhava. Código, por outro lado, é idêntico em
> qualquer planilha. Mudanças: migração `fotos_produtos_korin_add_cod` (coluna `cod` nullable +
> índice único parcial); `fotoDoProduto`/`getMapaFotos` (`lib/fotos.js`) tentam casar por código
> primeiro, nome normalizado só de reserva (não perde cobertura, só ganha via mais forte);
> `api/gestor-fotos.js` (endpoint que só o Junior usa via `/gestor` pra cadastrar foto nova) passa
> a aceitar `cod` opcional, upserta por ele quando informado. **Backfill das 39 fotos existentes**:
> cruzei contra o histórico de `periodo_produtos` de todas as organizações — 38/39 recuperaram o
> código sozinhas; a última ("LINGUICA FRANGO C/ ERVAS") o Junior resolveu mandando a planilha
> oficial de Setembro/2026 direto — nesse processo também confirmamos que o código certo dela é
> **40035**, não 41042 (bate com o bug de código duplicado documentado antes: a coordenadora tinha
> digitado 41042 por engano pra dois produtos diferentes). **Resultado real comprovado**: o mesmo
> import que antes achava foto pra 3 de 40 produtos agora acha pra **34 de 40** — os 6 restantes
> são produtos genuinamente sem foto cadastrada em lugar nenhum (Pescoço, Ovos, Hambúrguer Bovino,
> as 2 Salsichas "novidade" e Milho Pipoca), não mais um problema de casamento de texto. Nota pro
> futuro: a Valéria (Sistema 1, projeto Supabase totalmente separado) usa numeração própria em vez
> do código real da Korin — quando/se ela migrar pra este sistema, precisa decidir como tratar os
> códigos dela (hoje não tem risco de colisão nenhum, os dois sistemas nem compartilham banco).
> Validado: `npx vite build` limpo; `get_advisors` (segurança) sem achado novo; resultado do
> casamento conferido direto no banco (SQL) contra os dados reais do import da coordenadora — não
> precisou de harness visual, é lógica de dados, sem UI nova.
>
> **Atualização (mesmo dia, complementar)**: **"Trocar minha senha" self-service — implementado e
> mesclado na `main`.** Complementa o botão da coordenadora (abaixo): agora qualquer pessoa logada
> (representante OU dedicante de unidade) troca a própria senha sozinha, sem depender de ninguém —
> só cobre quem **lembra a senha atual** e quer trocar (não é recuperação de senha esquecida, que
> continua precisando de alguém com acesso total, por não ter e-mail envolvido pra confirmar
> identidade de quem está fora do sistema). Botão "🔑 Senha" novo ao lado do "Sair" (flutuante,
> canto inferior direito, `AuthGate.jsx` — visível pra qualquer papel, é o único lugar em comum
> entre admin e dedicante). Pede senha atual + nova + confirmação; `trocarSenha()` (`lib/auth.js`)
> reautentica com a senha atual antes de trocar (`auth.updateUser`), pra não deixar quem pegou o
> aparelho destravado mudar a senha de outra pessoa. **100% client-side via supabase-js — não
> criou endpoint novo, não mexe no limite de funções do Hobby.** Validado: `npx vite build` limpo;
> revisão visual do modal + dos 2 botões lado a lado via harness Playwright descartável (mobile
> 390px). **Ainda não testado em produção.**
>
> **Atualização (mesmo dia)**: **coordenadora pode gerar senha nova pro dedicante direto pelo app
> — implementado e mesclado na `main`.** Motivo: não existia nenhum jeito de trocar senha (nem
> "esqueci senha", nem nada) — a única forma era manual, direto no banco. Decisão consciente de
> não usar o fluxo padrão de recuperação por e-mail do Supabase pro dedicante, porque foi o mesmo
> motivo de origem da senha auto-gerada (nem todos lidam bem com e-mail). Fluxo agora: dedicante
> esqueceu a senha → avisa a coordenadora (WhatsApp/pessoalmente, como já fariam) → ela clica
> "🔑 Nova senha" do lado do nome dele em Config → Dedicantes → sistema gera e mostra a senha nova
> (mesmo padrão/alfabeto de quando cria) → ela reenvia por WhatsApp. `api/dedicante.js` ganhou
> `PATCH { orgId, memberId }` (reaproveita `autenticarOrgAdmin`/`gerarSenha` que já existiam, só
> chama `auth.admin.updateUserById`) — continua no mesmo arquivo, 12/12 funções do Hobby. Validado:
> `npx vite build` limpo; revisão visual do botão + modal via harness Playwright descartável
> (mobile 390px, botões "Nova senha"/"Remover" cabem lado a lado sem quebrar). **Ainda não testado
> em produção** — falta confirmar clicando de verdade num dos 13 acessos reais.
>
> Atualização anterior (mesmo dia, sessão seguinte): **importação de planilha própria da coordenadora +
> custo em cascata — implementado e mesclado na `main`, confirmado pelo Junior.** Motivo: uma
> coordenadora do Grupo Campo Grande usa o próprio modelo de
> planilha (não a tabela oficial da Korin, que trava a célula de preço de venda) — mesma lógica da
> Valéria com foto própria, só que em Excel. Quando a planilha não bate com o layout oficial, cai
> num parser novo (`src/lib/importarPlanilhaGenerica.js`) que pede pra IA (mesmo endpoint que já
> classifica categoria, `/api/classificar-categorias`, dispatch por `acao` — sem quebrar o uso
> existente nem passar de 12/12 funções do Hobby) mapear qual coluna é código/nome/unidade/
> qtd-por-caixa/preço, em vez de depender de letra fixa. **Achado real testando com uma planilha
> de coordenadora de verdade** (anexada pelo Junior): o parser oficial "aceitava" o arquivo por
> coincidência de coluna (B/C/F bateram por acaso com cód/nome/venda) mas lia quantidade por caixa
> sempre zero — corrigido com uma checagem de plausibilidade (maioria dos produtos com qtd/caixa
> > 0) antes de confiar no resultado do parser oficial.
>
> **Custo em cascata** (pedido do Junior): planilha própria nunca tem coluna de custo separada da
> venda (igual foto). Quem importa por planilha agora tenta, pra cada produto sem custo: 1) o que
> já está configurado no período corrente pro mesmo código, 2) senão, o período anterior — mostra
> **amarelo** quando o valor veio de uma dessas duas fontes (com aviso "mês atual/anterior —
> confira"), **vermelho** quando não achou em lugar nenhum, e **trava o botão Salvar** enquanto
> sobrar vermelho (editável ali mesmo na revisão). Só entra em ação em importação de **planilha**
> — foto continua exatamente como sempre funcionou, sem custo visível nem trava nova, decisão
> deliberada pra não mudar nada do que já está validado em produção.
>
> Validado: `npx vite build` sem erro; testado com Node standalone contra a planilha real anexada
> (41 produtos extraídos corretamente, parser oficial corretamente rejeitado); revisão visual das
> 4 cores de custo via harness Playwright descartável (revertido depois).
> **Status no GitHub: mesclada na `main`.** Commit `6706d30` (branch `feat/import-planilha-
> flexivel`), merge commit na `main` (`3653a88..` — build revalidado depois do merge, 12/12
> funções confirmado).
>
> **Teste real do Junior (mesma sessão) achou 2 bugs, os dois corrigidos**: modal ilegível em
> desktop (só tinha estilo mobile — corrigido, largura limitada e fontes maiores em telas
> grandes) e "erro de conflict" ao salvar (a planilha real tem 2 produtos com o mesmo código —
> confirmado: 41042 duplicado — que batia direto no upsert em lote do Supabase; agora detecta e
> trava com mensagem clara antes de tentar salvar). Commit `165726e` (branch `fix/import-planilha-
> ux-conflito`), mesclado na `main`. **Ainda não reconfirmado pelo Junior** — ver item 23 do
> Pendente.
>
> Última atualização anterior: 08/09/2026. **Organização "parati" (conta de testes) excluída a pedido do
> Junior** — junto com "Igreja Gloria" (org de teste sem cliente real associado). Só ficou
> **"Clube de Compras Natural"** como organização preexistente. No lugar da "parati", **o
> primeiro cliente real foi recadastrado com os dados definitivos**: pessoa jurídica **Produtos
> Makoto Attilio Ltda** (CNPJ 67.847.703/0001-20, Realengo, Rio de Janeiro/RJ) — ela vai operar
> com **2 organizações separadas no sistema, uma por grupo** (não uma org só com dedicantes
> dentro, como estava desenhado antes): **"Grupo Campo Grande"** (login
> `clubecompras.grupocampogranderj@gmail.com`, slug `grupo-campo-grande`) e **"Grupo Costa
> Verde"** (login `clubecompras.grupocostaverde@gmail.com`, slug `grupo-costa-verde`). As 2 contas
> foram criadas direto no banco (mesmo padrão de senha auto-gerada do dedicante de unidade — pedido
> explícito do Junior pra não depender dela passar pelo cadastro sozinha), com e-mail já confirmado
> e vínculo `org_members.role = 'admin'`. **Senhas não ficam registradas aqui** (segurança — arquivo
> vai pro git) — foram passadas ao Junior direto no chat da sessão em que foram geradas, pra ele
> repassar por WhatsApp. Nenhuma das 2 tem unidade cadastrada ainda nem recurso de dedicante de
> unidade ligado — ambos ficam pendentes de configuração (cadastro das unidades de cada grupo, e
> ligar `permite_dedicante_unidade` em cada uma se for o caso, via `/gestor`). **Atualização no
> mesmo dia**: as 15 unidades reais das 2 organizações foram cadastradas (8 em Grupo Campo Grande,
> 7 em Grupo Costa Verde — unidades da Igreja Messiânica Mundial do Brasil), `permite_dedicante_unidade`
> ativado nas duas, e **13 logins de representante de unidade criados** (mesmo padrão de senha
> auto-gerada, direto no banco). 2 unidades (JC Sepetiba em Campo Grande, JC Frade em Costa Verde)
> não têm login próprio — a pedido do Junior, ficam sob a coordenadora geral (Camile), que já
> tem acesso total via login principal de cada organização. **Endereço**: pesquisado no site
> oficial da Igreja Messiânica (`enderecos.messianica.org.br` — domínio bloqueado pro fetch direto
> neste ambiente, só busca funcionou; 7 unidades ficaram sem endereço na primeira rodada). **Junior
> mandou os links certos das 7 páginas em seguida** e os endereços foram atualizados: JC Magalhães
> Bastos, Difusão Bangu, JC Mangaratiba, JC Muriqui, JC Angra dos Reis, JC Parque Mambucaba e
> JC Ubatuba — e, por último, JC Frade também. **As 15 unidades têm endereço completo agora.**
>
> Última atualização anterior: 01/09/2026. Resumo das entregas recentes (detalhes em cada seção
> abaixo):
> **Dedicante de unidade — implementado, testado e confirmado pelo Junior em produção com o
> primeiro cliente real** (organização "parati"): login restrito por unidade, sem custo, sem
> editar produto/estoque/planilha, sem abrir/fechar mês — feature isolada por organização (só
> liga quem o Junior habilitar no `/gestor`). Levou 4 correções reais no meio do teste (client de
> auth em ambiente serverless, validação de token via API REST em vez do SDK, checkbox
> invisível) — tudo documentado na seção dedicada abaixo. **Sessão seguinte (01/09)**: a pendência
> acima foi fechada — dedicante de unidade ganhou o export "Planilha pra Korin" (soma/separado,
> sem custo) direto na aba Fechamento, e um card "Meus links" na aba Pedidos com o link do
> catálogo e o link de entrega por PIN da própria unidade (mesclado na `main`, ainda não testado
> em uso real — ver seção dedicada abaixo).
> **sessão de lançamento de 28/08 — confirmada OK pelo Junior em teste real**: estoque
> redesenhado (Alerta de caixa + Comprado/Entregue/Reservado→Sobra, sem mais "caixas abertas"
> travando o catálogo público); push pro membro avisando abertura/fechamento do catálogo (com
> fechamento automático por prazo vencido); nova aba Config→Relatórios (5 relatórios A4 pra
> imprimir/PDF, incluindo a planilha pra Korin que saiu de Fechamento); seção de Preço na Home e
> **trava de trial real até 08/09/2026** (bloqueia painel/catálogo/API pra quem não pagar, com
> "Marcar pago" manual em `/gestor`); nome de produto limpo automaticamente (com fix de bug que
> apagava nome customizado a cada reimportação) e foto de produto automática (banco
> compartilhado, em Pedidos/PDV/Catálogo) — ver seção dedicada "Sessão de lançamento (28/08)"
> mais abaixo; e, antes disso (24/08):
> gaps de integridade produto↔pedido corrigidos; cadastro leve de clientes **com tela de gestão**
> (buscar, editar, cadastrar/excluir manualmente, exportar planilha); unidade de retirada
> obrigatória; encerramento por unidade + export consolidado; renomear/excluir unidade corrigidos;
> **link de entrega por PIN pro representante da unidade** (separação/entrega sem login completo);
> **sobra do período anterior + confirmação de compra real** enviada pra Korin (substitui a
> estimativa, é só informativo); **logo oficial nova** em todo o sistema (headers, ícones PWA,
> favicon novo, imagem de compartilhamento); **página inicial reformulada** com prints reais em
> vez de mockup e nova seção de entrega por unidade; **terminologia oficial trocada em todo
> texto visível pro usuário**: "coordenadora" → "Dedicante" (forma curta de "Dedicante do Clube
> de Compras"), "cliente" → "membro" — não mexeu em nome de variável/coluna do banco;
> **Dashboard do Fechamento ganhou ticket médio, membros atendidos e comparativo com o período
> anterior** (membros/ticket/produtos vendidos, sempre em cima de pedido entregue), com barra
> proporcional em CSS puro nos rankings — sem instalar biblioteca de gráfico; **auditoria
> completa de responsividade** (mobile/tablet/desktop) em todas as telas do app e na landing
> page — único problema real encontrado (overflow do filtro de Pedidos no mobile) corrigido;
> **reenvio automático offline nos 2 pontos "de rua"** (checkout do catálogo pelo membro,
> confirmação de entrega pelo representante) — se a conexão cair no meio da ação, ela é
> guardada no aparelho e reenviada sozinha quando a internet voltar, com id de idempotência
> pro pedido novo do catálogo nunca duplicar; correções pequenas de UX no painel real (logo
> na tela de login, destaque no botão Entregar, plural e duplicação no Dashboard) e um bug
> real de auth corrigido (a tela resetava sozinha toda vez que voltava o foco da aba) — **Junior
> confirmou em teste real que resolveu de vez**; e
> **estoque real não-travante + PDV ágil pra feira/culto implementados e mesclados na `main`**:
> sobra do período anterior agora é um número vivo (some ao estoque disponível o tempo todo, não
> só um aviso no início do mês seguinte) e existe um modo de venda rápida em tela cheia, com
> estoque alocado por unidade religiosa (nova tabela `unidade_estoque_pdv`, sem mexer no pool
> orçamentário por organização que já existia) (ver seção dedicada); a **página inicial ganhou
> uma seção de gancho** pro PDV, com print real da tela de venda e nova pergunta no FAQ; e o
> sistema passou a ter **marca própria — "Clube Unido"** (nome e símbolo novos, desenhados do
> zero) em vez de usar o nome/logo oficial da Korin, já que o app não é um produto oficial dela
> — mantidas todas as menções reais à Korin como fornecedora (tabela de preços, planilha, etc);
> **catálogo público passou a esconder produto "fora da tabela"** (decisão do Junior, mesmo
> padrão do produto esgotado); e o **artefato técnico publicado foi atualizado** com a
> importação por planilha (implementada), o gap de integridade produto↔pedido, o link de
> entrega por PIN e a sobra/compra confirmada.
>
> **30/08**: **material comercial publicado** — apresentação em slides (`/apresentacao.html`) e
> cartões de estudo interativos (`/cartoes.html`), pra divulgar o Clube Unido e ensinar o uso na
> prática; ver seção dedicada abaixo.
>
> **30-31/08 (sessão seguinte)**: **guia interativo (avatar + tour) na Home implementado e
> mesclado** — botão "Como funciona" abre modal com avatar narrando os 7 passos (efeito de
> digitação) ao lado de mockup de navegador com print real de cada tela, em vez de navegar pra
> `/ajuda`; bug de responsividade (modal mais alto que a viewport, sem scroll) encontrado e
> corrigido logo em seguida; **integração com Asaas implementada e mesclada** — módulo
> Financeiro no painel (Configuração Guiada R$150 avulsa, Mensalidade recorrente por unidade,
> pedido de cancelamento que só sinaliza pro gestor efetivar), webhook idempotente que confirma
> pagamento e libera acesso sozinho, migração de banco (colunas em `organizacoes` + tabela
> `cobrancas` + RPCs) e visibilidade completa no `/gestor` — **no processo, descoberto e corrigido
> um limite real do Vercel Hobby (máx. 12 Serverless Functions por deploy)**, resolvido
> consolidando endpoints relacionados num arquivo só com `vercel.json` fazendo rewrite das URLs
> antigas (ver seção dedicada — **importante pra qualquer sessão futura que for criar um novo
> arquivo em `api/`**); Junior configurou `ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN` e reativou o
> webhook no Asaas, mas **o Pix não apareceu no primeiro teste real — ainda não confirmado se
> resolveu** (ver Pendente); **proposta comercial de Entrega em Domicílio** planejada e
> precificada com o Junior (R$499 único pro primeiro Dedicante, R$9,90/unidade/mês recorrente
> pros próximos) — publicada como artifact e como página real do produto (`/proposta_001.html`),
> mas **ainda não implementada em código**; e, puxado por uma reflexão sobre o sistema depender
> indiretamente da Korin, **apresentação dedicada pra Korin Alimentos publicada**
> (`/apresentacao-korin.html`) contando a origem real do sistema (Valéria/Lattuga Orgânicos,
> validado na Jornada Korin 2026) e uma ideia de "portal" pra Korin em duas fases — só a Fase 1
> (painel de leitura com o pedido consolidado da rede) ficou de fato planejada em detalhe, **nada
> disso foi implementado**; ver seções dedicadas abaixo pra tudo isso.

---

## Os dois sistemas

| | Sistema 1 | Sistema 2 (este repo) |
|---|---|---|
| Nome | Ação Social Korin (Valéria/Lattuga) | Clube de Compras Korin |
| Repo | `jucimarlopes/korin-acao-social` | `clubecompraskorin/clubecompraskorin` |
| Supabase | `bfvafuvqftmnarielfby` | `nbfvkmdcbfvgpqpvvspv` |
| Vercel | (não conectado nesta sessão) | projeto `clubecompraskorin`, domínio `clubecompraskorin.vercel.app` |
| Natureza | Single-tenant, **produção real** | Multi-tenant SaaS, em validação com outras coordenadoras |
| Regra crítica | Nenhuma alteração sem autorização explícita do Junior, dada na conversa atual — já gravado em `CLAUDE.md` na raiz do repo do S1. | Pode evoluir, mas confirmar antes de merge na `main` / deploy de produção |

---

## O que já está feito e publicado

1. **Inventário técnico completo dos dois sistemas** — arquitetura, modelo de dados, segurança,
   cada tela/modal/botão dos dois apps, comparativo de paridade/superação entre S1×S2, linha do
   tempo de commits, governança.
   - Artefato publicado: `https://claude.ai/code/artifact/3cae4755-c3cf-4998-8c37-5e4fb05f2325`
   - Espelhado em markdown no repo do S1: `docs/HISTORICO-E-ARQUITETURA.md` (na `main`)

2. **Levantamento de campo do Junior** (evento na Korin Alimentos, conversando com outros
   coordenadores de clube de compras Korin de várias regiões) e **análise de uma planilha real da
   Korin** — documentado em `docs/PLANEJAMENTO-IMPORTACAO-PLANILHA-KORIN.md` (na `main`,
   commit `ccb9bc7`, mesclado em `d9e3d62`). Principais achados:
   - A Valéria é exceção: ela cura a tabela da Korin e gera imagem própria. A maioria dos outros
     coordenadores repassa a tabela cheia da Korin como está (ou usa e-mail/Forms).
   - A fonte oficial que a Korin distribui é sempre **planilha Excel/Google Sheets** (confirmado,
     não varia por região).
   - Restrição de produto importante: grande parte desses coordenadores tem pouca familiaridade
     com tecnologia — tudo precisa ser o mais simples possível.
   - Códigos reais da Korin são SKUs estáveis (sem o risco de deslocamento que os códigos 1-29 da
     Valéria têm). Existe categoria "Peixes" na planilha real que não existia na taxonomia fixa.

3. **3 decisões de escopo fechadas com o Junior** (antes de implementar):
   - Botão único de importar, detecta sozinho se o arquivo é foto ou planilha (sem escolha extra
     pro coordenador).
   - Categoria de cada produto é classificada por IA e fica **editável na pré-visualização** (pra
     corrigir se a IA errar).
   - Taxonomia de categorias continua **fixa** (só acrescenta "Peixes", não vira dinâmica por
     organização).

4. **Feature implementada, testada e mesclada** — importação de catálogo direto da planilha
   `.xlsx` da Korin, alternativa ao fluxo de foto+IA que já existia:
   - `src/lib/importarPlanilha.js` — parser client-side (lib `xlsx`, já dependência do projeto).
     Lê por **endereço de célula absoluto** (ex: `B12`), não por índice de array — o range da
     planilha começa na coluna B, o que quebraria leitura por índice.
   - `api/classificar-categorias.js` — function nova (Claude Haiku, só texto) que classifica cada
     produto numa das 6 categorias.
   - `src/WebScreen.jsx` (`ModalImportarCatalogo`) — botão único com autodetecção, categoria vira
     `<select>` editável na prévia.
   - `src/lib/catalog.js` — `CATS_ORDEM`/`CAT_COR` ganham "Peixes".
   - Validado linha a linha contra uma planilha real da Korin: 44/44 produtos extraídos
     corretamente.
   - **Limitação conhecida e aceita**: produtos líquidos (ex: mel, própolis em ml) ficam com
     unidade expressa em gramas em vez de ml — cosmético, não afeta preço/quantidade.
   - `npx vite build` passa sem erro.
   - **Status no GitHub: mesclada na `main`.** Commit da feature: `fea3552`
     (branch `feature/importar-planilha-korin`). Merge commit na `main`: `a4236c7`
     (`d9e3d62..a4236c7`).

---

## Gap de integridade produto↔pedido — identificado e corrigido

**Achado**: `korin_pedidos.itens` (jsonb, `{produtoId, qty}`) **não tem FK** com `periodo_produtos`
no banco (confirmado direto no schema via Supabase MCP). O casamento entre importação/edição de
catálogo e produtos existentes é feito só pelo `cod`, via `upsert(..., { onConflict:
'periodo_id,cod' })`. Isso abria 3 cenários de quebra silenciosa, sem erro nem aviso:

1. **Reimportar o catálogo no mesmo período** (planilha ou foto) **sem incluir um código** que já
   tinha pedido em aberto: `substituirProdutosDoPeriodo` deletava a linha de `periodo_produtos`
   porque ela some não é mais associada a um pedido. Como não há FK, a deleção não é bloqueada —
   e o pedido pendente que referenciava aquele `produtoId` fica órfão.
2. **Coordenadora deleta manualmente um produto** com pedido em aberto vinculado (`ModalProduto` /
   `removerProdutoDoPeriodo`) — mesmo efeito do item 1.
3. Em ambos os casos, o sintoma é **silencioso**: `itensComProduto` (`WebScreen.jsx`) faz
   `.filter(Boolean)` e o item some da tela do pedido; `calcTotal` (`helpers.js`) trata produto
   não encontrado como preço `0` — o total do pedido **cai sozinho**, sem log nem aviso. Depois,
   mesmo reimportando o código de volta, o pedido não se recupera: o `upsert` cria uma linha nova
   (id novo), a antiga já foi apagada.
   - Cenário adjacente, **corrigido numa segunda rodada** (ver seção abaixo): se um código é
     reaproveitado por um produto *diferente* (ex: numeração sequencial deslocando, como já
     documentado pro fluxo manual da Valéria), o `upsert` **atualiza a linha existente** em vez de
     criar uma nova — um pedido pendente podia passar a exibir/cobrar como se fosse o produto
     errado. A planilha oficial da Korin (SKU estável) não sofre isso; a numeração sequencial
     manual, sim.

**Correção aplicada** (`src/lib/periodos.js`): nova função interna `produtosVinculadosAPedidos`
consulta `korin_pedidos` do período com `status <> 'cancelado'` e monta o conjunto de `produtoId`
ainda em uso.
- `removerProdutoDoPeriodo(produtoId, periodoId)` agora recebe o período e bloqueia a remoção
  (retorna erro) se o produto está vinculado a pedido ativo.
- `substituirProdutosDoPeriodo` exclui da lista de remoção qualquer produto vinculado a pedido
  ativo — ele é **mantido no período mesmo fora da tabela nova** em vez de apagado, e o retorno
  ganhou `mantidosPorPedido` (contagem) pra UI avisar a coordenadora.
- Chamadores atualizados: `App.jsx` (`deleteProduto` passa `periodoCorrente.id`) e
  `WebScreen.jsx` (`confirmarSalvar` mostra toast com a contagem de produtos mantidos, quando > 0).
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix: `dd3d8b0`
  (branch `fix/protege-produtos-com-pedido-vinculado`). Merge commit na `main`: `44564fe`
  (`8b25aaa..44564fe`).

---

## Aviso de código reaproveitado por produto diferente — corrigido

Segunda parte do gap acima (item 3 do "Pendente" da rodada anterior). Como o casamento na
importação é só por `cod`, se o mesmo código já pertencia a um produto de **nome diferente**, o
sistema sobrescrevia a linha existente sem aviso — um pedido pendente que referenciava esse
produto por trás dos panos passava a exibir/cobrar o produto novo, silenciosamente.

**Correção aplicada** (`src/WebScreen.jsx`, `ModalImportarCatalogo`):
- `mesclarComExistentes` agora compara o nome normalizado do produto existente (mesmo `cod`) com
  o nome vindo da importação; marca `conflitoCod` + `nomeAnterior` quando diverge.
- Pré-visualização ganhou um banner de aviso (mesmo padrão visual do aviso de mês diferente)
  listando cada conflito — `código: era "X", agora é "Y"` — e destaca em âmbar o item conflitante
  na lista.
- Salvar exige um checkbox de confirmação explícita ("Revisei e confirmo...") quando há
  conflito — **não bloqueia** a importação (pode ser uma mudança legítima, ex: Korin renomeou o
  produto mantendo o código), só exige revisão consciente em vez de aceitar direto.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix: `e388ad7`
  (branch `fix/avisa-reaproveitamento-codigo`). Merge commit na `main`: `43d2768`
  (`71d9a8e..43d2768`).

---

## Produto "fora da tabela" agora sinalizado na UI da coordenadora

Consequência direta do fix de "impedir deletar produto com pedido vinculado": um produto mantido
no período (não apagado) por ter pedido ativo, mesmo sem estar mais na última tabela importada,
ficava **indistinguível** de um produto normal — a coordenadora não tinha como saber que aquele
item não reflete mais a planilha/foto mais recente.

**Correção aplicada**:
- Migration no Supabase (projeto `nbfvkmdcbfvgpqpvvspv`): `periodo_produtos` ganhou coluna
  `fora_da_tabela` (boolean, default `false`).
- `src/lib/periodos.js`: `produtoFromDb`/`produtoToDb` mapeiam o campo novo (`foraDaTabela` no
  app). `substituirProdutosDoPeriodo` agora marca `fora_da_tabela = true` explicitamente nos
  produtos mantidos por pedido vinculado; qualquer produto que **vem** na lista nova importada sai
  com `fora_da_tabela = false` via upsert — inclusive se ele tinha sido marcado numa importação
  anterior e voltou a aparecer.
- UI: `App.jsx` (`ProdutosScreen`, aba Produtos) e `WebScreen.jsx` (`TabProdutos`, aba Embalagens)
  mostram borda âmbar + aviso "⚠️ Fora da última tabela importada — mantido por ter pedido em
  aberto" no produto marcado.
- Escopo: só a tela da coordenadora (painel). **Não alterei** o catálogo público
  (`CatalogoApp.jsx`) — o produto continua comprável por um cliente novo mesmo estando fora da
  tabela atual; isso não foi pedido nesta rodada, fica como possível próximo passo.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit da feature: `7a43d4f`
  (branch `feat/marca-produto-fora-da-tabela`). Merge commit na `main`: `88f7304`
  (`5069fdc..88f7304`).

---

## Cadastro leve de clientes + tela de gestão — implementado

Sistema não tinha nenhum cadastro de cliente — `cliente_nome`/`cliente_tel` eram só texto solto
em cada pedido, sem entidade nenhuma amarrando isso, sem histórico entre meses, sem autocomplete
(levantamento registrado numa conversa anterior). O Junior confirmou que vai usar isso no futuro
("te digo depois") — esta rodada só constrói a base, sem tela de gestão nova.

**Restrições de design que guiaram a implementação** (analfabetismo digital dos dois lados — a
coordenadora e o cliente final — e cada passo/campo a mais é risco de desistência):
- **Zero campo novo, zero passo novo** em qualquer fluxo existente (manual, colado do WhatsApp,
  catálogo público). O cadastro se alimenta sozinho, como efeito colateral de salvar um pedido.
- Onde ajudou a coordenadora (menos digitação), usei o **mesmo input que já existia**, com
  autocomplete nativo do navegador (`<datalist>`) — não é um componente novo pra ela aprender.
- No catálogo público, **não toquei em nada visível** — o cliente final nem sabe que esse cadastro
  existe.

**Implementado**:
- Migration no Supabase (`nbfvkmdcbfvgpqpvvspv`): tabela `clientes` (`org_id`, `nome`, `telefone`,
  `telefone_normalizado`, `unidade`), `unique (org_id, telefone_normalizado)` — telefone só
  dígitos é a chave de dedup. RLS: **SELECT restrito** a `is_org_member`/`is_platform_admin` (é
  PII — nome+telefone de pessoas — mesmo padrão de `korin_pedidos`, nunca leitura pública, ao
  contrário de `periodos`/`periodo_produtos`/`org_unidades` que são `SELECT true`). INSERT/UPDATE
  por `is_org_member`.
- `src/lib/clientes.js`: `normalizarTelefone`, `upsertCliente` (nunca derruba o pedido se falhar
  — é efeito colateral, não o dado principal), `listarClientes`.
- `src/lib/store.js` (`salvarPedido`): upsert automático a cada pedido manual/colado salvo.
- `api/pedido.js`: mesmo upsert no caminho do catálogo público, via `service_role`, em try/catch
  próprio — nunca quebra a confirmação do pedido pro cliente se o upsert de cliente falhar.
- `src/App.jsx` (`ModalPedido`, `ModalColarPedido`): `<datalist>` no campo de nome já existente —
  ao bater com cliente conhecido, preenche telefone/unidade sozinho (só quando ainda vazio, nunca
  sobrescreve o que a coordenadora já digitou). No `ModalColarPedido`, roda também sobre o nome
  que a IA já extrai do texto colado do WhatsApp.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit da feature: `f5e29b7`
  (branch `feat/cadastro-leve-de-clientes`). Merge commit na `main`: `face932`
  (`ebcf71f..face932`).

### Tela de gestão "Clientes" — implementada depois, escopo confirmado pelo Junior

Antes: "ainda não existe tela, aguardando o Junior trazer o requisito". Junior confirmou que
precisa, com escopo: **editar dados**, **cadastrar/excluir manualmente** e **exportar planilha**
(buscar/listar já vem junto, é a base da tela).

**Implementado**:
- Migração `add_clientes_delete_policy`: a tabela só tinha SELECT/INSERT/UPDATE — faltava
  política de DELETE (`is_org_member(org_id)`, mesmo padrão das outras).
- `src/lib/clientes.js`: `criarClienteManual` (erro aparece pra coordenadora, ao contrário do
  `upsertCliente` do fluxo de pedido que falha calado de propósito), `atualizarCliente`,
  `excluirCliente`. `listarClientes` passou a trazer `id`/`created_at` (precisa do id pra
  editar/excluir).
- `src/ClientesManager.jsx` (novo): mesmo padrão visual/estrutural do `UnidadesManager.jsx` —
  lista com form inline de criar/editar, exclusão com confirmação (não afeta pedido já feito,
  só remove o cadastro). Busca por nome/telefone. Botão "Exportar" gera `.xlsx` (nome, telefone,
  unidade) com a mesma lib `xlsx` já usada no export de pedidos.
- Nova sub-aba **"👥 Clientes"** em Web, ao lado de "📍 Unidades" (`WebScreen.jsx`).
- `npx vite build` validado sem erro; revisado visualmente via harness descartável (estado vazio,
  formulário de cadastro, lista com clientes fictícios) — harness revertido, não ficou no repo.
- **Status no GitHub: mesclada na `main`.** Commit `03bd988`
  (branch `feat/cadastro-clientes-tela-gestao`). Merge `d52a74d` (`cbadf53..d52a74d`).
- **Ainda não testado por ninguém em uso real** — ver Pendente.

---

## Unidade de retirada agora obrigatória nos 3 fluxos de pedido

Levantamento de campo: existem coordenadoras que gerenciam **até 15 unidades de retirada** numa
mesma organização (mesmo catálogo, mesmo período — "unidade" aqui é local de entrega/retirada,
não organização separada; confirmado que multi-org de verdade não existe no sistema, só
single-org por login). Verifiquei os 3 fluxos de criação de pedido e **nenhum exigia de fato**
escolher a unidade certa — o campo nunca ficava vazio (sempre pré-selecionado com a primeira da
lista, ordenada por `ordem`), então nada travava se ninguém tocasse nele. Risco real: pedido
criado sem atenção ia parar silenciosamente na unidade #1 de até 15.

**Correção aplicada**:
- `ModalPedido`/`ModalColarPedido` (`App.jsx`, pedido manual e colado do WhatsApp): unidade nasce
  vazia (sem default), `<select>` ganhou opção placeholder "Selecione a unidade de retirada *", e
  `handleSave`/`confirmar` bloqueiam salvar sem escolha — mesmo padrão já usado pra nome do
  cliente.
- `CatalogoApp.jsx` (catálogo público): já existia uma validação (`if (!clienteDados.unidade)`)
  que nunca disparava porque o campo vinha pré-preenchido com `unis[0]?.nome` pra quem nunca
  comprou antes. Removido só esse fallback — **cliente que já comprou continua vendo a última
  unidade dele pré-selecionada** (pedido explícito do Junior: é conveniência real, normalmente é
  sempre o mesmo local). Cliente novo agora começa sem nada selecionado, e a validação que já
  existia passa a funcionar de verdade.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix: `4f098f7`
  (branch `fix/unidade-obrigatoria-nos-pedidos`). Merge commit na `main`: `4d3b0ac`
  (`bd42db1..4d3b0ac`).

---

## Código morto de entrega removido (achado ao explicar o fluxo de Entregas)

Ao documentar como o sistema trata entregas, achei `entregarPedidoCombinado` (`App.jsx`): marcava
pedido como `entregue` **direto**, sem passar pelos 3 passos do `ModoEntrega` (ajustar itens,
forma de pagamento, troco). Estava conectada como prop em `PedidosScreen` e `EntregasScreen`, mas
**nenhum botão da UI a chamava** — inalcançável, e perigosa se algum dia fosse conectada por
engano: entregaria pedido sem registrar como ele saiu de verdade, quebrando o Resumo/Fechamento
(que depende de itens ajustados + pagamento + troco pra faturamento real).

**Removida** (função + as duas props + os dois parâmetros nas assinaturas dos componentes). Único
caminho de entrega continua sendo o `ModoEntrega` completo. `npx vite build` validado sem erro.

**Status no GitHub: mesclada na `main`.** Commit do chore: `77149f6`
(branch `chore/remove-entregarPedidoCombinado-morto`). Merge commit na `main`: `37af194`
(`67f4b76..37af194`).

---

## Nome/telefone/unidade visíveis nas 3 etapas do fluxo de entrega

Ao verificar o `ModoEntrega` (achado documentado no bloco anterior), ficou claro que nome do
cliente aparecia nas 3 etapas, telefone só na etapa 1, e **unidade de retirada em nenhuma delas**
— inclusive na etapa 3 (confirmação final, o clique que fecha o pedido de verdade). Com
coordenadora gerenciando até 15 unidades, perder essa referência no meio do fluxo é risco real de
confusão entre pedidos.

**Correção aplicada** (`ModoEntrega`, `App.jsx`): header padronizado nas 3 etapas — nome (linha
principal), telefone (quando existe) e `📍 unidade` sempre visíveis, do início ao fim da entrega.
`npx vite build` validado sem erro.

**Status no GitHub: mesclada na `main`.** Commit da feature: `c1fc23e`
(branch `feat/mostra-cliente-unidade-em-toda-entrega`). Merge commit na `main`: `20eca6f`
(`51af97a..20eca6f`).

---

## Fechamento de período — como funciona hoje (levantamento)

Documentando pra não perder: **fechamento é por organização inteira, nunca por unidade
religiosa.** `periodos` só tem `org_id`, sem relação com `org_unidades` — arquivar um período
trava todos os pedidos/produtos daquele mês, de todas as unidades juntas. O botão "📦 Arquivar"
só aparece na aba Fechamento quando ela **não** está olhando o período corrente — ou seja, não
existe "encerrar o mês agora": o mês vira passado sozinho quando ela importa uma tabela nova de
mês diferente (`criarPeriodoComCopia`), e só depois disso, navegando até aquele período antigo,
é que aparece a opção de arquivar de verdade.

## Prática real trazida pelo Junior: unidades não fecham todas juntas

Coordenadora que cuida de várias unidades (até 15) não fecha todas ao mesmo tempo — tem casos de
unidades próximas onde ela soma os pedidos de X, Y, Z e manda **um pedido consolidado** pra Korin.
Depois de mandar, ninguém deveria mais conseguir criar pedido novo pra essas unidades específicas.
Isso não existia no sistema (só existia abrir/fechar o período inteiro). Duas frentes de solução
discutidas — a segunda (encerramento por unidade) foi implementada nesta rodada; a primeira
(export consolidado somando unidades pra Korin) fica pendente:

1. **Export consolidado por seleção livre de unidades** (Fechamento → XLSX) — **implementado**
   (ver bloco "Export consolidado" mais abaixo).
2. **Encerrar pedidos por unidade — implementado** (ver bloco abaixo).

## Encerramento de pedidos por unidade — implementado

**Correção aplicada**:
- Migration no Supabase (`nbfvkmdcbfvgpqpvvspv`): `org_unidades` ganhou coluna `aberto` (boolean,
  default `true`) — interruptor manual, não data de corte automática (ela decide na hora que
  manda o pedido pra Korin, não precisa programar com antecedência).
- `src/lib/unidades.js`: `getUnidades`/`addUnidade` retornam o campo; `setUnidadeAberto(id, aberto)`
  novo.
- `UnidadesManager.jsx`: botão "🔒 Encerrar pedidos desta unidade" / "🔓 Reabrir" em cada unidade,
  com confirmação só pra fechar (reabrir é reversível). Unidade encerrada fica marcada
  visualmente (borda âmbar + aviso) — inclusive vira o mecanismo de "exceção": se ela precisar
  lançar algo manual depois de fechar, reabre, lança, fecha de novo — sem precisar de um caminho
  separado de override.
- **Bloqueia só pedido NOVO, nos 3 caminhos** (catálogo público, manual, colado do WhatsApp) —
  nunca trava pedido que já existia antes de encerrar (continua editável e vai pra Entregas
  normalmente, senão travaria a entrega de quem já comprou).
- `ModalPedido`/`ModalColarPedido` (`App.jsx`): `<select>` desabilita unidade encerrada com aviso;
  bloqueio antes de salvar; autocomplete de cliente não preenche sozinho uma unidade que foi
  encerrada nesse meio-tempo.
- `CatalogoApp.jsx`: unidade encerrada aparece **desabilitada com aviso**, não some — evita
  confusão de cliente que não entende por que o local sumiu. Última unidade comprada não é
  reaproveitada como pré-seleção se foi encerrada.
- `api/pedido.js`: revalida no servidor, nunca confia no cliente — mesmo padrão já usado pra
  período/prazo.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit da feature: `1b331b9`
  (branch `feat/encerrar-pedidos-por-unidade`). Merge commit na `main`: `0f56e73`
  (`2049fb4..0f56e73`).

---

## Export consolidado (pedido único somando unidades) — implementado

Segunda parte da prática real trazida pelo Junior: coordenadora que agrupa unidades próximas
manda pra Korin um pedido só, com as quantidades somadas — não um por unidade.

**Correção aplicada** (`FechamentoScreen`, `App.jsx`):
- `montarLinhasExport` extraído da função de export original (soma itens por produto, calcula
  embalagens fechadas pra Korin) — agora reutilizável pelos dois modos.
- `exportarSeparado`: exatamente o comportamento que já existia (uma aba por unidade marcada,
  mesmo nome de arquivo `pedido-korin-{periodo}.xlsx`) — nada mudou pra quem já usa assim.
- `exportarConsolidado` (novo): soma os pedidos de todas as unidades marcadas numa aba só
  ("Consolidado"), arquivo `pedido-korin-consolidado-{periodo}.xlsx` (sufixo diferente pra não
  confundir com o separado).
- UI: reaproveita a mesma seleção de unidades que já existia (checkboxes) — dois botões diretos,
  "📦 Pedido único (soma as unidades marcadas)" e "📄 Separado por unidade (uma aba cada)", em vez
  de um interruptor + confirmação. Resolve em 1 toque.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit da feature: `08c5e35`
  (branch `feat/export-consolidado-por-unidades`). Merge commit na `main`: `8120d9f`
  (`f8336ea..8120d9f`).

---

## Matemática das planilhas — validada

O Junior pediu conferência da conta das planilhas de export (Fechamento → XLSX). Simulei
`montarLinhasExport` com Node e casos numéricos concretos (não só li o código):

- Soma de quantidade por produto, inclusive somando entre unidades diferentes no consolidado: ✅
  correto.
- Arredondamento pra caixa fechada (`Math.ceil`): ✅ correto — 15un com caixa de 12 vira 2 caixas
  (24un), nunca fração.
- Custo total usa a quantidade **arredondada pra caixa fechada** (o que ela paga a Korin de
  verdade); venda total usa a quantidade **exata pedida** (o que ela cobra do cliente) — bases
  diferentes de propósito, confirmado correto.
- Produto sem custo/sem `qtdCaixa` cadastrado: fica em branco, não quebra nem gera `NaN`.
- **Testei o cenário que motiva juntar unidades**: unidade A pede 5un, unidade C pede 4un
  (caixa=12). Separado = 1+1 = 2 caixas (R$ 228). Consolidado = 1 caixa só (R$ 114) — a planilha
  captura a economia real de arredondamento que justifica consolidar.

**Achado durante a validação (não é bug novo, é comportamento pré-existente)**: pedido com
`unidade` em branco, ou com nome que não bate mais com nenhuma `org_unidades` cadastrada (ex:
unidade renomeada/excluída depois do pedido feito), fica de fora de **qualquer** exportação,
silenciosamente — porque os checkboxes vêm de `org_unidades`, não dos pedidos. Checagem no banco
confirmou zero pedido órfão hoje (organização ainda em fase de teste, sem pedido real). Esse
achado motivou a correção abaixo.

## Renomear unidade propaga; excluir bloqueia com histórico — implementado

`unidade` em `korin_pedidos` e `clientes` é texto solto, nunca foi migrado pra FK — excluir ou
renomear uma unidade sem cuidado deixa pedido antigo "grudado" no nome velho, sumindo de
filtro/export silenciosamente (achado documentado acima).

**Correção aplicada** (`src/lib/unidades.js`, `UnidadesManager.jsx`):
- `updateUnidade` agora propaga o rename pra `korin_pedidos` e `clientes` que referenciavam o
  nome antigo. Pedido de período **arquivado** não é tocado — bloqueado pela própria RLS
  (`periodo_editavel`), o que é o comportamento certo: histórico fechado não deveria mudar
  retroativamente.
- `deleteUnidade` bloqueia excluir **só quando a unidade tem pedido no histórico**
  (`unidadeTemHistorico`, qualquer status) — decisão deliberada de não bloquear sempre: unidade
  cadastrada por engano ou nunca usada continua podendo ser excluída livremente. Erro claro
  explica o motivo e sugere renomear ou encerrar em vez de excluir.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix: `cbbcb0a`
  (branch `fix/renomear-com-propagacao-e-bloquear-exclusao`). Merge commit na `main`: `9a8ddba`
  (`cffed90..9a8ddba`).

---

## Link de entrega por PIN pro representante da unidade — implementado

**Contexto trazido pelo Junior**: nem toda coordenadora entrega pessoalmente. Em algumas
unidades, um representante local pega o lote de pedidos daquela unidade num dia combinado e
entrega pros clientes de lá — a coordenadora não está presente pra separar/dar baixa.

**Opção escolhida (dentre 3 propostas)**: link público por unidade, protegido por PIN, sem
login completo, reaproveitando a mesma lógica de negócio do `ModoEntrega` do painel — a lista
de pedidos pendentes da unidade serve tanto de lista de separação quanto de tela de confirmação
de entrega, escrevendo na mesma tabela `korin_pedidos` que a coordenadora já vê em tempo real.

**Decisões confirmadas pelo Junior**: PIN variável por unidade (não fixo pro grupo todo);
registra quem confirmou cada entrega (`entregue_por`); link deve ser instalável como PWA igual
ao catálogo.

**O que foi construído**:
- **Banco** (migração `add_pin_entrega_e_entregue_por`, já aplicada em produção):
  `org_unidades.pin_entrega` (texto, nulo = link ainda não habilitado nessa unidade) e
  `korin_pedidos.entregue_por` (texto). A política pública de `org_unidades` foi trocada por uma
  view `org_unidades_publicas` (sem `pin_entrega`) com `GRANT SELECT` pra `anon` — mesmo padrão
  já usado em `organizacoes_publicas`, garantindo que o PIN nunca vaza pra leitura anônima.
  `CatalogoApp.jsx` foi migrado pra ler dessa view (`getUnidadesPublicas`) em vez da tabela
  direta, que passou a exigir login.
- **`UnidadesManager.jsx`**: cada unidade agora tem um bloco "Link de entrega (representante)" —
  botão pra gerar (PIN de 4 dígitos aleatório), link copiável (`/{slug}/entrega?u={unidadeId}`),
  e botão pra trocar o PIN a qualquer momento (ex: trocou o representante).
- **`api/entrega-lista.js`** e **`api/entrega-confirmar.js`**: endpoints públicos (service_role,
  mesmo padrão de `api/pedido.js`) que revalidam PIN + unidade + organização + período corrente
  no servidor antes de listar ou alterar qualquer pedido — nunca confiam no que o cliente manda.
- **`entrega.html` / `src/entrega.jsx` / `src/EntregaApp.jsx`**: nova página pública. Tela de
  entrada pede nome do representante + PIN (ambos salvos no `localStorage` do aparelho pra não
  pedir de novo); depois mostra a lista de pendentes/entregues da unidade (mesmo formato da tela
  "Entregas" do painel) e reaproveita o fluxo de 3 etapas (ajustar itens → pagamento →
  confirmação) — só que gravando via API pública em vez do cliente Supabase autenticado.
  Instalável como PWA (`api/manifest-entrega.js` + `public/sw-entrega.js`, `start_url` já carrega
  o id da unidade pra abrir direto nela).
- **Painel da coordenadora**: `finalizarEntrega` (`App.jsx`) agora grava `entregue_por` com o
  nome da coordenadora (`org.responsavelNome`) quando ela mesma confirma a entrega; a lista
  "Entregues" mostra "Por {nome}" quando preenchido.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix/feature: `03aee7d`
  (branch `feat/entrega-representante-por-unidade`). Merge commit na `main`: `b700503`
  (`4e3e46f..b700503`).

---

## Sobra entre caixa fechada e pedido real + compra confirmada — implementado

**Contexto trazido pelo Junior**: a Korin só vende caixa fechada. Se venderam 15 unidades de um
produto e a caixa vem 10, ela compra 2 caixas (20 un.) e sobra 5, que hoje ela controla de
cabeça/no papel — o sistema não guardava esse número em lugar nenhum, e ele se perdia a cada
período novo (pior ainda: `criar_periodo_com_copia` copiava `caixas_abertas` cru do período
anterior pro novo, sem descontar o que já tinha sido vendido — um número enganoso, não a sobra
real). Separado disso, também identificamos que o sistema nunca registrava o que foi de fato
**comprado/recebido** da Korin — só a estimativa calculada a partir dos pedidos.

**Decisão de escopo** (confirmada pelo Junior): implementar só isso agora — carry-forward de
sobra + confirmação de compra real — **sem tocar no PDV/estoque persistente por unidade**
(ficou registrado como ideia pra quando houver mais clareza de quantas coordenadoras operam em
modo "feira" contínua, ver Pendente). E confirmado explicitamente: **isso é só controle,
não trava nada** — a sobra é só informativa; quem decide quantas caixas marcar como abertas
continua sendo a coordenadora.

**O que foi construído**:
- **Banco**: `periodo_produtos.compra_confirmada_und` (unidades, nulo = usa estimativa) e
  `compra_confirmada_unidades` (texto[], nomes das unidades que aquela compra atende —
  informativo). Deliberadamente fora do upsert genérico de produto (`produtoToDb`) — só
  `registrarCompraConfirmada()` escreve nessas colunas, pra edição comum de embalagem ou
  reimportação de catálogo nunca apagar sem querer.
- **`getSobraPeriodoAnterior(orgId, periodoAtualId)`** (`src/lib/periodos.js`): busca o período
  arquivado mais recente da org, calcula sobra por produto = `compra_confirmada_und` (se
  existir) ou estimativa (pedidos arredondados pra caixa fechada) **menos** o total pedido
  naquele período. Mostrado como badge informativo na aba Web → Produtos/Embalagens: "📦
  Sobrou N un. do período anterior — considere antes de marcar caixas abertas". Não altera
  `caixasAbertas` sozinho, não bloqueia nada.
- **`registrarCompraConfirmada(periodoId, itens, unidadesAtendidas)`**: registra a quantidade
  real comprada, casada por código de produto. **Sempre substitui** o que já estava gravado
  pro período (não soma) — decisão explícita do Junior.
- **Reimportação da planilha realmente enviada pra Korin** (aba Web → Resumo → "📥 Confirmar o
  que foi realmente comprado"): reaproveita o mesmo parser da importação de catálogo
  (`parseTabelaKorin`), agora também lendo a coluna `QTDE (CX)` (coluna D — a que a Korin deixa
  em branco pra coordenadora preencher e devolver). Mostra pré-visualização antes de salvar
  (código, quantidade, produtos não encontrados no catálogo) e pede pra marcar quais unidades
  aquele envio atende, antes de confirmar.
- **Coluna `QTDE (CX)` = coluna D confirmada pelo Junior** — a inferência (feita a partir da
  estrutura já validada do parser, sem testar contra arquivo real) estava certa.
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit da feature: `21f9aa8`
  (branch `feat/sobra-e-compra-confirmada`). Merge commit na `main`: `2741a2e`
  (`783e61d..2741a2e`).

---

## Logo oficial nova aplicada em todo o sistema — implementado, depois substituída (ver rebrand)

> **Superada**: a logo oficial da Korin aplicada aqui foi removida do sistema inteiro na sessão
> seguinte, junto com o rebrand pra "Clube Unido" (ver seção dedicada mais abaixo) — o app não é
> um produto oficial da Korin. Fica registrado por histórico.

O Junior forneceu a logo oficial (`public/logo_clube_compras_korin.png`, 295×195, fundo branco),
substituindo a marca antiga (o "pote/lata Korin" que era usada até então). Aplicada em:

- **Headers do app**: painel (`App.jsx`), catálogo público (`CatalogoApp.jsx`), tela de entrega
  por PIN (`EntregaApp.jsx`), home (`Home.jsx`) e ajuda (`Ajuda.jsx`) — logo em tamanho natural
  nos espaços largos (`h-X w-auto`).
- **Ícones PWA e favicon**: como a logo nova é retangular (a antiga era praticamente quadrada),
  gerada uma versão quadrada derivada com margem de segurança (fundo branco, logo ocupando ~60%
  do canvas, centralizada) — usada em `icon-192.png`, `icon-512.png` (mantém `purpose: maskable`
  sem cortar o desenho) e no novo `apple-touch-icon.png` (180×180). **Favicon não existia antes**
  — criado `favicon.ico` (16/32px) + fallback PNG, linkado em todas as páginas.
- **Espaços quadrados inline** (ícone de instalação no banner PWA, badge de navbar em
  Home/Ajuda) trocados de `/logo-korin.png` pra `/icon-192.png` — usar a logo retangular ali
  esticaria/cortaria o desenho.
- **Compartilhamento de link no WhatsApp** (`og-image.png`, 1200×630): banner de marketing já
  existente mantido, só o badge pequeno da logo (canto superior esquerdo) foi recortado e
  substituído pela logo nova — não foi redesenhado do zero.
- **Cache dos service workers versionado** (`sw-catalogo.js` v1→v2, `sw-entrega.js` v1→v2,
  `sw.js` v7→v8) — sem isso, quem já tem o PWA instalado continuaria vendo os ícones antigos até
  o cache expirar sozinho.
- `npx vite build` validado sem erro; preview de `og-image.png`, `icon-192.png` e
  `apple-touch-icon.png` enviado pro Junior antes do merge.
- **Status no GitHub: mesclada na `main`.** Commit: `9a599e3`
  (branch `chore/atualiza-logo-clube-compras-korin`). Merge commit na `main`: `f33f18e`
  (`25c965f..f33f18e`).

---

## Página inicial: logo maior e prints reais em vez de mockups — implementado

**Contexto trazido pelo Junior**: a logo ficou pequena no nav depois da troca, e a ideia de
mostrar prints reais das telas do sistema (em vez de mockup desenhado) é um bom gatilho de venda
pra coordenadora que visita pela primeira vez — "era isso que eu tava procurando".

**O que foi feito**:
- **Nav**: logo completa (retangular, com "Clube de Compras") em vez do ícone pequeno recortado
  com o nome repetido do lado.
- **Hero**: o mockup falso (`ManifestCard`, componente desenhado à mão com "Sobra: 0" fixo) foi
  removido e substituído por um print real da tela de Fechamento/Resumo — mostra de verdade
  quantas caixas comprar, o que falta e a compra confirmada.
- **Nova seção "Separação por unidade"**: print real da lista de entrega que o representante vê
  pelo link com PIN (feature do dia anterior) — diferencial que nenhum fluxo manual de WhatsApp
  tem.
- **Copy reforçada**: seção "Foto + IA" agora menciona que a mesma planilha oficial da Korin
  serve tanto pra montar o catálogo quanto pra confirmar a compra depois; seção "Pro seu cliente"
  ganhou uma frase deixando explícito que a coordenadora não fica digitando pedido um por um.
- **Prints antigos corrigidos**: `screenshot-embalagens.jpg` e `screenshot-catalogo.jpg` tiveram
  a faixa com a logo antiga recortada — senão ficariam inconsistentes com a logo nova no resto da
  página.
- **Como os prints novos foram gerados**: sem acesso a login real, os componentes de tela usados
  (`TabResumo` de `WebScreen.jsx`, `TelaLista` de `EntregaApp.jsx`) foram temporariamente
  exportados, renderizados com dado fictício realista (nomes/telefones inventados, nunca dado de
  cliente real) numa página `showcase.html` descartável, capturados via Playwright e depois a
  página e as exportações temporárias foram revertidas — não sobrou nenhum código de teste no
  repositório.
- `npx vite build` validado sem erro; preview enviado pro Junior antes do merge.
- **Status no GitHub: mesclada na `main`.** Commit: `3fa7415`
  (branch `feat/landing-page-prints-reais`). Merge commit na `main`: `6210566`
  (`558fb56..6210566`).

---

## Terminologia oficial: "coordenadora" → "Dedicante", "cliente" → "membro" — implementado

**Pedido do Junior**: o termo correto pro papel da coordenadora é **"Dedicante"** (forma curta de
"Dedicante do Clube de Compras" — confirmado que "Dedicante" sozinho está certo pra uso corrente,
igual "coordenadora" nunca foi escrito por extenso antes). O cliente final vira **"membro"**.

**O que foi trocado**: todo texto **visível pro usuário** — Home, Ajuda, painel (`App.jsx`),
catálogo público (`CatalogoApp.jsx`), tela de entrega por PIN (`EntregaApp.jsx`),
`WebScreen.jsx`, `UnidadesManager.jsx`, `Login.jsx`. Mapeamento feito com grep em todo `src/` (17
arquivos tinham "cliente" ou "coordenador" em algum lugar) e revisado ocorrência por ocorrência.

**O que ficou como estava (deliberado)**: identificadores internos — `clienteNome`, `clienteTel`,
a tabela `clientes` e colunas `cliente_nome`/`cliente_tel` no banco, funções como
`listarClientes`/`upsertCliente`, e comentários de código. Mexer nisso seria migração de banco +
risco de quebrar referência em cascata, sem nenhum ganho — ninguém vê essas strings, só o texto
renderizado na tela importa pro pedido do Junior.

**Aproveitado o embalo pra fechar 2 gaps encontrados numa revisão completa de Home e Ajuda** (a
pedido do Junior, que perguntou se eu tinha analisado as páginas inteiras — não tinha, revisei na
hora): "Como funciona" na Home não citava a Entrega (a página já tinha seção dedicada a isso mais
abaixo); FAQ da Home e da Ajuda não mencionavam entrega por PIN nem confirmação de compra real; a
Ajuda tinha o nav no padrão antigo (ícone pequeno + nome repetido) e passo-a-passo desatualizado.

- `npx vite build` validado sem erro; nav da Ajuda conferido visualmente antes do merge.
- **Status no GitHub: mesclada na `main`.** Commit: `2847545`
  (branch `feat/terminologia-dedicante-membro`). Merge commit na `main`: `a03c064`
  (`f1d7530..a03c064`).

---

## Dashboard: ticket médio, membros atendidos e comparativo com período anterior — implementado

**Contexto trazido pelo Junior**: perguntou o que já existia de acompanhamento no Fechamento
(valores, preços, pedidos, membros) — mapeei tudo que já tinha (Resumo e Dashboard) e identifiquei
4 gaps: sem ticket médio, sem contagem de membros filtrável por unidade que já respeitasse o
filtro (na real já respeitava, só não tinha ticket médio), sem comparação membros/produtos entre
o mês atual e o anterior, e **nenhum gráfico** — o `package.json` não tinha biblioteca de gráfico
nenhuma instalada, e não tinha nenhum SVG/barra desenhada na mão em lugar nenhum do app.

**Decisão confirmada pelo Junior**: fechar os 3 gaps de dado, sempre em cima de pedido
**entregue** (pendente ainda pode mudar, não é venda realizada) — e também comparativo de
produtos vendidos mês × mês anterior, com filtro.

**O que foi construído**:
- **`src/lib/periodos.js`**: extraída `getPeriodoAnteriorArquivado(orgId, periodoAtualId)`,
  compartilhada entre `getSobraPeriodoAnterior` (feature de ontem) e a nova
  `getComparativoPeriodoAnterior(orgId, periodoAtualId)` (retorna produtos+pedidos crus do
  período anterior, sem filtrar — quem chama aplica o mesmo filtro que já está usando no atual).
  **Correção de bug junto**: a busca antes pegava "o arquivado mais recente que não é o atual",
  o que dava errado ao visualizar um período histórico antigo (pegava o mês passado em vez do
  mês *imediatamente anterior ao período visualizado*) — agora compara por `created_at <`.
- **`DashboardScreen` (`App.jsx`)**: novos cards "Membros atendidos" e "Ticket médio", os dois só
  com pedido `entregue`, respeitando o filtro de unidade/origem já existente na tela. Novo bloco
  "Comparativo com o período anterior": membros atendidos e ticket médio lado a lado, e produtos
  vendidos casados por **código** (não por ID, que muda a cada período) — trata certo produto
  novo (sem histórico anterior) e produto que saiu do catálogo (sem venda no período atual),
  ordenado pela maior variação absoluta primeiro.
- **`BarraProporcional`**: barra em CSS puro (só `width: %`, sem SVG nem lib) — aplicada nos
  rankings que já existiam (top produtos, ranking unidades, que eram só texto antes) e nos
  comparativos novos. Decisão deliberada de não instalar biblioteca de gráfico — o bundle do
  painel já é o maior do build (`592KB`), e o resto do app inteiro é Tailwind à mão.
- **Validação**: matemática conferida com script Node espelhando a lógica exata do componente —
  11 checagens (pedido pendente/cancelado excluído do "entregue", produto novo, produto que saiu
  do catálogo, ordenação por maior variação), todas passaram. Visual conferido via harness
  descartável (só os cards que não dependem de rede — o comparativo em si depende de dado real do
  Supabase, não testado com conta de verdade).
- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit: `ee2207d`
  (branch `feat/dashboard-comparativo-periodo-anterior`). Merge commit na `main`: `8340d4f`
  (`720d937..8340d4f`).

---

## Auditoria de responsividade (mobile/tablet/desktop) — implementado

**Pedido do Junior**: revisar responsividade em toda a página inicial e em todas as telas/abas do
sistema — sem elemento truncado, sobreposto ou escondido, fácil de usar em desktop, tablet e
principalmente smartphone. Explícito: não alterar o que já estava bom, e não mexer no tamanho das
fontes (estavam ótimas).

**Método**: componentes normalmente inacessíveis sem login real (Supabase não configurado neste
ambiente) foram temporariamente exportados e renderizados numa página `showcase.html` descartável
com dado fictício realista, capturados via Playwright em 3 larguras (390px mobile, 768px tablet,
1440px desktop) — 23 telas/modais do app, mais Home e Ajuda direto pelas rotas reais. No fim, os
`export` temporários e a página descartável foram revertidos; não sobrou código de teste no repo.

**Achado real**: na tela de Pedidos, no mobile, a linha de filtros (Todos/Pendentes/Entregues +
seletor de unidade + botão Imprimir) ultrapassava a largura da tela e cortava os últimos itens
(773px capturado contra 585px de viewport). Corrigido com `flex-wrap` na `App.jsx` — quebra pra
uma segunda linha só quando necessário, sem alterar tablet/desktop nem o resto do visual.

**Falso positivo descartado**: os botões flutuantes (Colar/+) e a barra fixa "Ver carrinho"
pareciam sobrepor cards nas capturas de página inteira — mas é artefato do método de screenshot
(`position: fixed` gravado uma vez na posição relativa ao viewport, não à rolagem real). Conferido
no CSS que o espaço já é reservado embaixo (`pb-36`/`pb-32` nos `<main>` correspondentes) — não é
bug, não foi alterado.

**Resto revisado, sem problema**: Entregas, Modo de Entrega, Produtos, Fechamento (Resumo +
Dashboard), os 4 modais de Pedidos (editar, colar do WhatsApp, detalhe, confirmar compra), os 5
tabs da aba Web, as 5 telas do catálogo público, as 3 telas da entrega por PIN, o cartão de link
de entrega do `UnidadesManager`, e Home/Ajuda — todos limpos nas 3 larguras.

- `npx vite build` validado sem erro.
- **Status no GitHub: mesclada na `main`.** Commit do fix: `674ab00`
  (branch `fix/responsividade-filtro-pedidos-mobile`). Merge (PR #2): `95b48b8`
  (`f42b2f9..95b48b8`). Deploy de produção no Vercel confirmado (`dpl_BtnaM1GTvonrVTmLRSB1bi7muVUY`,
  `READY`).

---

## Reenvio automático offline: checkout do catálogo e confirmação de entrega — implementado

**Contexto**: ao investigar o gap de offline-first (item pendente 6, ver abaixo), identificamos
que os dois momentos "de rua" do sistema — membro fechando pedido no catálogo público,
representante confirmando entrega na porta — dependiam de chamada direta ao Supabase/API em
tempo real, sem nenhuma persistência local. Se a conexão caísse no meio da ação, a pessoa via só
um erro genérico e precisava refazer tudo manualmente, sem garantia de lembrar de voltar depois.

**Decisão de escopo** (confirmada pelo Junior, depois de avaliar a proposta): não vale a pena um
offline-first completo agora (engenharia pesada pra um sistema ainda em validação) — mas os dois
pontos de maior atrito mereciam uma solução leve: guardar a última ação localmente e reenviar
sozinho quando a conexão voltar, sem virar uma fila genérica.

**O que foi construído**:
- `src/lib/offlinePendente.js` (novo): helper de leitura/escrita de **1 pendência por chave** no
  `localStorage` (não é fila com N itens) + gerador de UUID pra idempotência.
- `src/lib/store-web.js` (`criarPedidoCliente`): passa a distinguir falha de rede (`fetch` nem
  chegou a ter resposta — `semConexao: true`) de erro de validação/servidor (esse continua
  mostrando erro normal, nunca é reenviado às cegas).
- **Catálogo público** (`src/CatalogoApp.jsx`): pedido novo ganha `clientRequestId` (UUID) antes
  de enviar; se falhar por falta de rede, o pedido é salvo local e reenviado sozinho no evento
  `online` do navegador ou ao reabrir a página. Edição de pedido existente não precisa disso — já
  é idempotente por ter `id` real. Banner âmbar na tela de pagamento avisa "seu pedido foi
  guardado neste aparelho, pode fechar o app".
- **Entrega por PIN** (`src/EntregaApp.jsx`): mesmo padrão, mas mais simples — confirmar entrega é
  um `update` por `pedidoId`, já naturalmente idempotente por si (reenviar de novo não duplica
  nem corrompe nada), não precisou de id extra. Banner "1 confirmação aguardando envio" na lista
  de pedidos da unidade.
- **`api/pedido.js` + migration no Supabase** (`nbfvkmdcbfvgpqpvvspv`): `korin_pedidos` ganhou
  coluna `client_request_id` (índice único parcial, só quando não nulo). Pedido novo com esse id
  faz `upsert` por ele em vez de sempre inserir — se a 1ª tentativa já tinha chegado no servidor
  mas a resposta se perdeu por queda de conexão, o reenvio automático atualiza a MESMA linha em
  vez de criar pedido duplicado.
- **Fora do escopo, deliberado**: fila de múltiplas ações, Background Sync API (suporte
  inconsistente em iOS Safari), telas do Dedicante (produtos/embalagens) — risco bem menor ali,
  continuam exigindo conexão normalmente.
- `npx vite build` validado sem erro; lógica de `localStorage`/idempotência testada isolada em
  Node (round-trip do payload, unicidade do UUID, limpeza do slot); os dois banners novos
  conferidos visualmente em mobile via harness descartável (revertido, não sobrou no repo).
- **Limitação conhecida**: teste end-to-end com conexão real (simular modo avião no meio do
  checkout/confirmação e conferir reenvio sem duplicar) não foi possível neste ambiente — sem
  credenciais Supabase configuradas na sessão. Fica como próximo passo de teste real (ver
  Pendente).
- **Status no GitHub: mesclada na `main`.** Commit da feature: `7698201`
  (branch `feat/reenvio-offline-catalogo-e-entrega`). Merge (PR #3): `68432ae`
  (`1e294c8..68432ae`). Deploy de produção no Vercel confirmado
  (`dpl_EDmYVqrSBRz1mmaLE6c2M9LFiYGn`, `READY`).

---

## Estoque real (não-travante) + PDV ágil pra feira/culto — implementado

**Pedido do Junior**: 2 soluções interligadas. Desenhadas e alinhadas com ele nesta sessão,
depois implementadas e testadas via harness descartável (Junior confirmou que tudo que já
existia continuava funcionando antes de pedir pra seguir).

### 1. Estoque real, baseado no que foi comprado de verdade — sem travar nada

Hoje a sobra (`getSobraPeriodoAnterior`) é só um aviso estático mostrado no início do período
seguinte, na aba Embalagens — a coordenadora vê o número e decide manualmente quantas caixas abrir.
Não é um valor "vivo": não é consultado durante o mês, não é usado por mais nada.

**Desenho**: virar um número vivo, consultado o tempo todo (não só como aviso no início do mês):

```
estoque disponível (produto) =
    sobra real do período anterior (baseada em compra_confirmada_und, quando existe)
  + caixas abertas neste período × un. por caixa
  − tudo que já foi vendido neste período (pedido normal + PDV, os dois contam)
```

- **Sempre prioriza o dado real**: assim que `compra_confirmada_und` do período atual existir, vira o
  teto de referência no lugar da estimativa de caixas abertas — mesmo princípio que a sobra já usa
  hoje, só que passando a valer durante o mês inteiro, não só no início do seguinte.
- **Nunca bloqueia**: o número pode ficar negativo (vendeu além do que tinha) sem impedir a venda —
  só muda de cor (verde → âmbar → vermelho) como aviso visual. Quem decide se aquilo é problema é a
  coordenadora, o sistema só avisa.
- Onde aparece: aba Produtos/Embalagens (no lugar do aviso estático de hoje) e dentro do PDV
  (item 2), mostrando "restam N" em cada produto durante a venda.

### 2. PDV ágil pra feira e dia de culto

Cenário real: fila de gente, pouco tempo por pessoa, sinal de internet às vezes ruim (igreja/salão
comunitário), e quem opera pode ter pouca prática de tecnologia — tudo pensado com esses 3
condicionantes.

**Modo à parte, não uma aba a mais**: botão bem visível ("🎪 Iniciar venda no local") que abre uma
tela cheia, sem o menu de baixo do sistema, com "Sair" bem claro — mesmo padrão de tela-cheia que o
Modo Entrega já usa, pra ninguém se perder navegando no meio da venda.

**3 passos, dados do membro por último** (de propósito — não atrasar quem só quer "pegar e pagar"):
1. Grade de produtos (toca, soma no carrinho — reaproveita o visual do catálogo público que já
   existe), cada item mostrando "restam N" vindo do estoque real do item 1.
2. Busca ou cadastro rápido do membro (reaproveita o autocomplete que já existe em `clientes`;
   telefone opcional pra não travar venda rápida).
3. Forma de pagamento (botões grandes, reaproveita os do catálogo) + confirmar — grava o pedido
   já **entregue** na hora (não fica pendente esperando entrega depois — na feira a entrega É a
   venda) e desconta do estoque na hora. Depois de confirmar, cai direto em "Nova venda" sem passar
   por menu nenhum, pra atender rápido o próximo da fila.

Reaproveita bastante coisa que já existe: cadastro leve de clientes, botões de pagamento do
catálogo, e principalmente o **reenvio automático offline** (feature de hoje) — faz muito sentido
aqui, já que feira/culto é exatamente onde a internet costuma falhar.

### Restrição confirmada pelo Junior — resolvida

**O PDV precisa usar o estoque da unidade religiosa específica onde a feira/culto está
acontecendo — não o estoque somado da organização inteira.** Resolvida sem mexer no pool
orçamentário existente: nova tabela `unidade_estoque_pdv` (produto × unidade → `alocado_und`),
puramente aditiva. A Korin continua vendendo só pra organização inteira — não existe "segunda
compra" por unidade — `alocado_und` é só "quanto desse total a Dedicante decidiu levar pra essa
unidade vender no local", informativo, nunca trava a venda. Dentro do PDV, "restam N" por produto
é `alocado_und` menos o que já foi vendido ali via PDV (`getVendidoPdvPorProduto`, filtrado por
unidade). Sem alocação definida, o PDV funciona igual (mostra só o vendido, sem limite sugerido) —
zero configuração obrigatória antes de vender.

### Perguntas em aberto — respondidas na implementação

- Mais de um aparelho vendendo ao mesmo tempo na mesma unidade (duas pessoas ajudando na feira)?
  Ainda não tratado com trava otimista — "restam N" é calculado ao vivo em cima dos pedidos já
  carregados, então dois aparelhos podem, em teoria, vender o mesmo "último" item quase ao mesmo
  tempo sem se avisar um do outro. Como o desenho é **não-travante por princípio**, isso não
  impede a venda (só o aviso visual erra por um instante até recarregar) — mas fica registrado
  como limitação conhecida, não bug.
- Vale identificar a venda como vinda do PDV separado dos outros pedidos? **Sim** — todo pedido do
  PDV grava `origem: 'pdv'`, `status: 'entregue'` na hora (não fica pendente) e `entreguePor`
  preenchido. Aparece junto dos demais em todos os relatórios/Fechamento, mas é filtrável/
  identificável por essa origem quando precisar.

### Status no GitHub

Ambas mescladas na `main`, com `npx vite build` validado sem erro e revisão visual via harness
descartável (showcase.jsx + Playwright, screenshots das duas telas — Produtos/Embalagens com sobra
dobrada no número, e os 6 passos do fluxo do PDV) antes do merge.

- **Estoque real (item 1)**: commit `a10ffe7` na `main` (branch
  `feat/estoque-real-sobra-nao-travante`).
- **PDV ágil (item 2)**: commit `614c56e` na `main`, merge de `feat/pdv-venda-no-local`
  (commit da feature `2493f13`, migração `add_unidade_estoque_pdv` aplicada direto no Supabase de
  produção — `nbfvkmdcbfvgpqpvvspv`).
- Preview do Vercel gerado automaticamente pro branch do PDV foi usado pro Junior testar ao vivo
  antes de autorizar o merge ("PODE MERGER TUDO E PUSH").
- **Ainda não testado em produção de verdade** (venda real numa feira/culto) — ver item 12 em
  Pendente.
- **Gancho na página inicial**: nova seção "Feira, bazar ou dia de culto? Venda direto no celular,
  sem parar a fila" (com print real do PDV, gerado via harness descartável) e nova pergunta no FAQ
  rápido. Commit `3291d56` (branch `feat/home-gancho-pdv-estoque`), merge `f901dbc` na `main`.
  Build validado (`npx vite build`) e revisão visual desktop+mobile via Playwright antes do merge.

---

## Rebrand: "Clube de Compras Korin" → "Clube Unido" — implementado

**Pedido do Junior**: ele vai apresentar o sistema numa Live e cobrar por ele — nesse momento caiu
a ficha de que o app não é um produto oficial da Korin, então não pode usar o nome nem a logo dela
como se fosse. Pedido: criar uma marca própria.

**Nome e símbolo escolhidos**: apresentei 4 direções (nome + símbolo, cada uma com um conceito
diferente — círculo/comunidade, cesta/caixa fechada, colheita/orgânico, clube/continuidade) num
artefato visual; o Junior escolheu a opção 4, **"Clube Unido"**, com o símbolo de dois círculos
entrelaçados (ideia de "unir/juntar"), pensado especificamente pra continuar legível até em
favicon de 16px (por isso os dois círculos usam cores sólidas diferentes, tipo Mastercard — um
preenchimento translúcido/uniforme desaparecia virando uma mancha em tamanho pequeno).

**O que mudou**: nome e símbolo do sistema em si, em tudo que é identidade — título de cada
página, meta tags (og:title/description, apple-mobile-web-app-title), os 2 manifests do PWA
(nome/descrição — não o `id` interno, ver abaixo), favicon, ícones de instalação (192/512/apple-
touch), tela de login, headers do painel/catálogo/entrega/gestor, rodapés (inclusive impressão),
imagem de compartilhamento (`og-image.png`) e o nome do app instalado dinamicamente por org
(`AuthGate.jsx`). Logo antiga (`logo-korin.png`) removida do projeto.

**O que ficou igual, de propósito**: toda menção real à Korin como **fornecedora** — "tabela de
preços da Korin", "planilha oficial da Korin (.xlsx)", "O que comprar na Korin", "Catálogo Korin"
etc. Isso não é a marca do sistema, é a descrição factual de quem é o fornecedor real — continua
certo e não tem por que mudar. A distinção foi feita item por item, não com busca-e-troca cego.

**2 prints reais tinham a marca antiga cravada nos pixels** (`screenshot-embalagens.jpg`,
`screenshot-entrega.jpg`, usados na página inicial) — refeitos via harness descartável reproduzindo
o layout real (mesmas classes Tailwind do `App.jsx`/`EntregaApp.jsx`) com dado fictício parecido
com o original, harness revertido depois.

**Bug pego na validação, corrigido antes do Junior perceber em produção**: os 3 service workers
(`sw.js`, `sw-catalogo.js`, `sw-entrega.js`) ainda apontavam pro `/logo-korin.png` que acabou de
ser removido — pré-cache e ícone/badge de notificação push quebrados. Corrigido pra
`/logo-clube-unido.png` e subida a versão do cache (v2→v3 catálogo/entrega, v8→v9 admin), senão
quem já tem o PWA instalado ficaria preso no cache antigo.

**`id` dos manifests não foi mexido** (`korin-admin-v2`, `korin-catalogo`) — é só um identificador
interno do PWA, não aparece pro usuário, e mudar isso faria o sistema operacional tratar como um
app diferente pra quem já instalou (duplicaria ícone ou perderia a instalação existente).

- `npx vite build` validado sem erro (duas vezes — antes e depois do fix dos service workers);
  revisão visual completa via Playwright antes do merge (home, login, ajuda, seção do PDV,
  favicon em 16px e 32px upscalado pra conferir legibilidade).
- Preview do Vercel gerado automaticamente pro branch (`clubecompraskorin-git-rebran-c38452-…`)
  foi conferido pelo Junior antes de autorizar o merge ("tudo certinho, siga").
- **Status no GitHub: mesclada na `main`.** Commit `d00115a` (branch `rebrand/clube-unido`),
  merge `5cefec6`. Fix dos service workers: commit `cbb9729`, direto na `main` (correção do que
  tinha acabado de subir, sem precisar de branch/preview novo).
- Branch `rebrand/clube-unido` não foi possível apagar do GitHub (permissão negada, 403) — fica
  órfã lá, sem efeito prático, já mesclada.

---

## Página inicial e Ajuda reformuladas: objetivo do sistema, hooks de venda e prints reais — implementado

**Pedido do Junior**: a home já tinha visual bom e prints reais, mas faltava deixar claro *o que
o sistema resolve* logo de cara. Pediu pra citar o objetivo (facilitar a gestão de quem coordena
um Clube de Compras) e cobrir 6 pontos específicos — de que jeito o pedido chega, como funciona a
entrega, como o estoque atualiza sozinho, venda rápida (PDV), múltiplas unidades, e pedido
consolidado pro fornecedor — cada um mostrando a dor real que resolve, com print. Pediu também pra
deixar claro que dá pra começar com passos simples, e que a Ajuda mostrasse esses passos com
prints. Único requisito rígido: manter o depoimento existente sem alterar nada.

**O que mudou na Home**: novo headline com o objetivo em primeiro plano; parágrafo "Por que existe"
reescrito; 3 seções novas ("3 jeitos de receber pedido", "Estoque atualiza sozinho", "Pedido pro
fornecedor" consolidando por unidade); seção de entrega reescrita cobrindo tanto autoentrega quanto
delegação por link/PIN; faixa compacta sobre múltiplas unidades (decisão minha, confirmada com o
Junior: não virou seção pesada porque o cuidado por unidade já aparece implícito em pedido/entrega/
estoque/fornecedor — uma seção a mais ficaria repetitiva). Depoimento da Valéria mantido 100%
inalterado, como pedido.

**O que mudou na Ajuda**: os 7 passos do guia completo ganharam print de tela ao lado de cada
explicação, em layout alternado (imagem ora à esquerda, ora à direita).

**7 screenshots novos** (`screenshot-estoque.jpg`, `screenshot-export.jpg`, `screenshot-criar-
conta.jpg`, `screenshot-onboarding-unidades.jpg`, `screenshot-link-catalogo.jpg`, `screenshot-
pedidos-lista.jpg`, `screenshot-link-entrega-gerar.jpg`) — gerados via harness descartável
reproduzindo o markup/classNames reais de `App.jsx`/`WebScreen.jsx`/`Login.jsx`/
`UnidadesManager.jsx` com dado fictício, harness revertido depois, nenhum ficou no repo.

**Correção de uma rodada de revisão do Junior**, antes do merge:
- Linguagem de gênero: "a Dedicante", "você mesma", "sozinha" (formas femininas) removidas da Home
  e Ajuda — Dedicante pode ser homem ou mulher. Achado o mesmo padrão nas telas que o membro vê
  (`CatalogoApp.jsx`, `EntregaApp.jsx`) e corrigido junto.
- Passo "Catálogo" e o hook "Sem digitar nada" davam a entender que só dava pra tirar foto — agora
  deixam claro que a planilha oficial da Korin (a mesma que a Dedicante já usa pra comprar) é a via
  principal, com a foto como alternativa.
- Passo "Fechamento" dizia "sem sobra" — impreciso, já que caixa fechada não é garantia de venda
  total. Corrigido pra "controla a sobra", não "elimina a sobra".
- "Por que existe" dava a entender que o pedido só chega por WhatsApp — reescrito pra deixar claro
  que qualquer forma de chegada (WhatsApp, ligação, viva voz) é simples de incluir no sistema.

- `npx vite build` validado (antes e depois da rodada de correções). Revisão visual completa via
  Playwright, seção por seção, desktop e mobile, nas duas páginas, antes de cada push.
- Preview do Vercel (branch `feat/home-reformulada-hooks-e-ajuda-com-prints`) conferido pelo Junior,
  que pediu os ajustes de linguagem/precisão acima antes de aprovar o merge.
- **Status no GitHub: mesclada na `main`.** Commits `0ccab28` (conteúdo + prints) e `f34e07e`
  (correções pós-revisão), branch `feat/home-reformulada-hooks-e-ajuda-com-prints`, merge
  fast-forward direto na `main` (sem commit de merge separado).

---

## Catálogo do cliente parecia travar ao confirmar pedido — corrigido

**Relato do Junior**: testando o catálogo como cliente, escolhia produtos, tentava salvar e "não
saía da tela" — parecia que o app simplesmente não fazia nada.

**Investigação**: reproduzi o fluxo real com um harness Playwright descartável (mockando Supabase e
as duas Vercel Functions envolvidas, `/api/pedido` e `/api/meu-pedido`, sem tocar em dado real).
Achado: se o cliente esquece de tocar no local de retirada — ou a unidade salva no aparelho dele foi
renomeada/excluída desde a última compra —, `handleConfirmar` já bloqueava certo e mandava de volta
pra tela "Seus dados", mas o `erro` só era passado/renderizado na `TelaPagamento`. A `TelaDados`
nunca recebia esse prop, então o usuário via a mesma tela de novo, sem nenhuma mensagem — clicava
"Continuar" e "Confirmar" de novo, entrava num loop sem explicação nenhuma.

**Corrigido**: `TelaDados` agora recebe e mostra `erro`, igual já acontecia na `TelaPagamento`.
Aproveitei e endureci a validação: unidade que não existe mais na lista atual (renomeada/excluída)
agora é barrada com a mesma mensagem — antes passava batido e o pedido ia pro servidor com um local
de retirada inválido, sem avisar ninguém.

- `npx vite build` validado. Reproduzido e confirmado com o harness Playwright antes e depois da
  correção (cenário sem unidade selecionada e cenário de unidade obsoleta) — harness não ficou no
  repo.
- **Status no GitHub: commit `eaca247`, direto na `main`** (correção pontual, sem branch/preview).

---

## Aba "Web" renomeada pra "Config" e Pedidos consolidado numa aba só — implementado

**Análise pedida pelo Junior**: "Web" misturava configuração (Config, Embalagens, Unidades, Clientes,
Dados) com uma sub-aba "Pedidos" que só listava pedidos vindos do catálogo — mas a aba Pedidos
principal já mostra todos os pedidos, de qualquer origem (já tinha badge 🌐/📋 distinguindo e ação de
cancelar pro catálogo). Concordei que fazia sentido: 6 dos 7 itens de Web são mesmo config, um não
era — melhor não ter pedido em dois lugares diferentes do app.

**O que mudou**:
- Bottom nav: "🌐 Web" → "⚙️ Config".
- `WebScreen.jsx`: removida a sub-aba Pedidos (`TabPedidos`, `handleCancelar`, botão na lista de
  sub-abas). Embalagens/Resumo continuam usando os totais de pedidos do catálogo por baixo dos
  panos — só a listagem em si saiu, pra não ficar duplicada.
- Aba Pedidos principal: novo filtro "🌐 Só catálogo" ao lado dos filtros de status (Todos/
  Pendentes/Entregues) — substitui a visão que existia só dentro de Web.
- `Ajuda.jsx`: todas as referências a "Web → Config"/"aba Web" atualizadas pra "Config" (mesmo nome
  da aba agora, sem redundância).

- `npx vite build` validado.
- **Status no GitHub: commit `df7e3dd`, direto na `main`** (mudança mecânica e bem delimitada —
  build passou limpo, revisão de diff confirmou que nada mais referenciava o código removido).

---

## Config: "rotina do mês" separada de "configuração avulsa" + Embalagens mais legível — implementado

**Pedido do Junior**: análise da aba Config recém-renomeada — se a ordem das sub-abas fazia sentido
e se a informação estava disposta de forma didática. Concordei que a ordem das sub-abas (Config →
Embalagens → Resumo → Unidades/Clientes/Dados) já segue o ciclo real do mês, mas achei dois pontos
fracos de legibilidade e o Junior pediu pra implementar a correção.

**O que mudou**:
- `TabControles` (sub-aba Config): antes eram 4 cards soltos sem separação de propósito (status do
  período, importar, "Configurações" com um campo "Nome do período" só de leitura e redundante com
  o card de status, link + contador de instalação, notificações). Agora tem duas seções com título
  próprio — **🗓️ Rotina do mês** (status, importar, data limite — o que se mexe todo ciclo) e
  **⚙️ Configuração avulsa** (link pros membros, notificações — o que se configura uma vez). O campo
  "Nome do período" read-only saiu; a explicação dele virou legenda do botão de importar, que é onde
  a ação de fato acontece.
- `TabProdutos` (sub-aba Embalagens): a linha por produto era uma frase só concatenando 4 números —
  "Disponível: X un. (Y deste mês + Z de sobra) · Pedidos: N · Restante: R". Quebrada em linhas
  separadas, no mesmo formato que já funcionava bem no Resumo (uma informação por linha, cor só onde
  importa — vermelho quando vende além do estimado).

- `npx vite build` validado. Revisado visualmente via harness Playwright descartável reproduzindo os
  dois componentes com dado fictício (não ficou no repo) — comparação visual antes/depois confirmou
  a melhora de leitura.
- **Status no GitHub: commit `98dd91a`, direto na `main`.**

---

## Estoque unificado: confirmar compra vira o gatilho do estoque real — implementado

**Como chegamos aqui**: ao analisar a aba Config, o Junior estranhou a sub-aba "Resumo" (só via pedido
do catálogo — sem sentido, já que pedido também chega por WhatsApp/manual) e não achava onde subia a
planilha do que foi realmente comprado da Korin. Pedi pra ele descrever o fluxo completo do clube de
compras antes de mexer em qualquer coisa — resumo do que ele explicou: mês começa com a planilha de
preços da Korin → ela sobe e o sistema gera o catálogo → membros pedem de qualquer jeito (catálogo,
WhatsApp, manual, PDV) → numa data ela soma tudo e manda pra Korin (isso ainda não é fechamento) →
quando a compra chega, ela sobe de volta a MESMA planilha, agora com o que realmente comprou — é esse
upload que liga o controle de estoque de verdade. Fechamento efetivo só acontece quando sobe a
planilha do mês seguinte ou quando ela clica pra encerrar período/unidade. E um ponto que corrigiu uma
suposição minha: **estoque é controlado por Dedicante (organização), não por unidade** — quando ela
compra da Korin não necessariamente separa por unidade, então dividir estoque por unidade nunca fez
sentido; o controle de entrega por unidade (link, separação, relatórios) já dá conta disso sozinho.

**O que mudou**:
- `lib/helpers.js`: novo `calcEstoque(produto, totalPedido, sobra)` — fonte única do estoque real de
  um produto no período. Prioriza `compra_confirmada_und` (a planilha real) sobre a estimativa de
  caixas abertas; a partir do momento que a compra é confirmada, é esse número que manda. Usado tanto
  em Config → Estoque quanto no PDV, pro mesmo produto valer o mesmo saldo em qualquer canal.
- **Fechamento** ganhou o card "Confirmar o que foi realmente comprado" — mesmo fluxo de upload que
  existia (reimporta a planilha com "QTDE (CX)" preenchida), só que agora no lugar certo, logo depois
  dos botões de exportar pedido pra Korin. Tirada a etapa de escolher unidades atendidas (não existe
  mais compra por unidade).
- Config: sub-aba "Embalagens" renomeada pra **"Estoque"**, usando `calcEstoque()` — mostra "· compra
  confirmada" quando o número já é real, não mais estimativa. Sub-aba "Resumo" **removida** —
  redundante com Fechamento, que já soma pedido de qualquer origem.
- Totais de pedido em Config passaram a considerar qualquer origem (antes só contava catálogo) —
  mesmo problema que tinha em Resumo, só que ninguém tinha notado ainda em Estoque/Embalagens.
- **PDV**: removida a alocação de estoque por unidade (`ConfigEstoquePdv`, tabela
  `unidade_estoque_pdv`) — agora lê o mesmo estoque compartilhado da organização. Tabela do banco não
  foi apagada (só parou de ser lida/escrita) pra não arriscar uma migração de schema desnecessária.
- `Ajuda.jsx`: FAQ da sobra atualizada pra "Config → Estoque".

- `npx vite build` validado. Revisado visualmente via harness Playwright descartável (não ficou no
  repo) — Estoque com/sem compra confirmada, card novo do Fechamento, PDV sem o botão de configurar
  estoque, tela de escolher unidade do PDV com o texto atualizado.
- Preview do Vercel (branch `feat/estoque-unificado-e-confirmar-compra-no-fechamento`) conferido pelo
  Junior antes do merge.
- **Status no GitHub: mesclada na `main`, commit `aa17f4e`, merge fast-forward** (sem commit de merge
  separado).
- **Pendência anotada pelo Junior**: "não tá errado, só melhoria" — ele quer revisitar a questão do
  estoque com mais calma numa próxima sessão. Resolvida na sessão seguinte, ver próxima seção.

---

## Histórico de compras confirmadas: cada confirmação soma, não substitui — implementado

**O que motivou**: ao revisitar a questão do estoque (pendência da sessão anterior), o Junior levantou
um caso real — quem vende bastante no PDV pode ter que comprar da Korin mais de uma vez no mesmo
período (repor no meio do mês), mesmo o padrão do clube de compras sendo uma compra só por mês. No
modelo anterior (`compra_confirmada_und`, um campo único por produto/período), confirmar uma segunda
compra SOBRESCREVIA a primeira em vez de somar — e não existia lugar nenhum pra ver ou corrigir o que
compunha esse número.

**Modelo acordado com o Junior**: o total ("disponível") continua só informativo, nunca editável
direto — evita perder de onde o número veio. O que é editável são as ENTRADAS que compõem esse total:
cada confirmação (upload de planilha ou ajuste manual) vira uma linha no histórico, e o disponível é
sempre a soma de todas as linhas do produto naquele período.

**O que mudou**:
- Migração `compras_confirmadas_historico`: nova tabela `compras_confirmadas` (uma linha por
  confirmação, `origem` = 'planilha' ou 'manual', `observacao` livre), RLS no mesmo padrão de
  `periodo_produtos` (`is_org_member` + período aberto, via 2 helpers novos —
  `periodo_produto_org_id`/`periodo_produto_periodo_id`). Colunas antigas
  `periodo_produtos.compra_confirmada_und/unidades` removidas (sem nenhuma linha preenchida em
  produção ainda — conferido antes de migrar, seguro trocar sem migração de dados).
- `lib/periodos.js`: `registrarCompraConfirmada` agora INSERE (soma) em vez de UPDATE (substituía).
  Novo `registrarAjusteManualEstoque` (ajuste rápido sem planilha) e `excluirCompraConfirmada`.
  `getComprasConfirmadas` lista o histórico de um período. `getSobraPeriodoAnterior` passou a somar o
  histórico do período anterior.
- `lib/helpers.js`: `calcEstoque` recebe a soma confirmada como parâmetro (`compraConfirmada`) em vez
  de ler do produto — quem chama soma o histórico primeiro.
- Aba Estoque: novo link "📋 Histórico de compras (N)" por produto, abrindo modal com a lista de linhas
  (📊 planilha / ✍️ manual, com data e observação), total, botão de excluir cada uma, e formulário pra
  registrar compra extra ali mesmo — sem gerar planilha.
- PDV usa o mesmo histórico somado no cálculo de restante.
- Upload de planilha em Fechamento grava o nome do arquivo como observação de cada linha, pra
  rastreabilidade de onde cada pedaço do estoque veio.

- `npx vite build` validado. Revisado visualmente via harness Playwright descartável (não ficou no
  repo) — link com contador, modal com histórico misto planilha/manual, estado vazio.
- **Status no GitHub: mesclada na `main`, commit `ce956e8`, merge fast-forward.**

---

## Sessão de lançamento (28/08): estoque redesenhado, push pro membro, Relatórios, trial e nome/foto automática — implementado, testado pelo Junior

Sessão corrida, puxada pela live de lançamento do mesmo dia — 13 commits direto na `main` (sem
branch/PR, ritmo de ajuste rápido antes da live). **Junior testou tudo em 28/08 e confirmou que
está OK.**

**1. Estoque redesenhado** (`5540f87`, `a00d878`, `4569e2f`): modelo anterior tinha 5 termos
técnicos empilhados (caixas abertas/disponível/confirmado/restante/sobra), confuso pra quem usa.
Virou dois conceitos separados: **Alerta de caixa** (aviso pré-compra, só leitura, não trava nada)
e **Comprado/Entregue/Reservado → Sobra** (só existe após a 1ª compra confirmada do mês). Efeito
colateral consultado e confirmado com o Junior na hora: `caixasAbertas` deixou de travar pedido no
catálogo público (`getDisponivel` virou sempre `Infinity` — quem trava pedido agora é só
encerramento de período/unidade, já existente). Sobra do período anterior passou a contar como
estoque disponível mesmo antes de confirmar a 1ª compra do mês corrente. Badge "Restam N" também
apareceu na aba Produtos (cadastro), não só em Config → Estoque.

**2. Push pro membro (abertura/fechamento) + 2 fixes de infra Vercel Hobby** (`8d14738`, `fae483b`,
`b1194e0`): membro agora pode ativar aviso push quando o catálogo abre/fecha (antes só a Dedicante
recebia push de pedido novo); fechamento automático por data-limite vencida também avisa, via cron.
Dois problemas de deploy pegos e corrigidos no processo — plano Vercel Hobby limita cron a 1x/dia
(cron de 15/15min quebrava o build) e a 12 Serverless Functions por deployment (o projeto foi pra
13 e travou) — consolidados 3 endpoints (`inscrever-membro`, `notificar-membros`,
`verificar-prazos`) num único `api/membros.js` com dispatch por `acao`, voltando a 11 functions.

**3. Nova aba Config → Relatórios** (`38966d2`): centraliza 5 relatórios A4 pra imprimir/PDF
(Pedidos Pendentes, Entregues, Estoque, Fechamento-resumo, Planilha pra Korin em XLSX) — a planilha
pra Korin saiu de Fechamento e foi pra cá, pra não ficar duplicada.

**4. Lançamento comercial**: seção de Preço na Home (`9e83a50`) — setup R$150 único + mensalidade
R$49,90 (1ª unidade) + R$9,90/unidade adicional, com exemplos calculados. **Trava de trial real**
(`efff9a3`) até 08/09/2026 — bloqueia painel, catálogo público e a API de pedido (checado no
servidor, não só na UI) pra quem passar do trial sem pagar; `/gestor` ganhou botão manual "Marcar
pago" (integração de gateway/Stripe fica pra depois, é setado manualmente por enquanto).

**5. Produto: nome amigável + foto automática** (`809019d`, `16b2e75`, `0b148b5`): nome do produto
deixou de vir cru da planilha da Korin — gera sugestão limpa automaticamente ("COXA NGMO CONG PCT
CX C/17KG C/17 PCT" → "COXA NGMO 1KG") e **corrigiu bug real**: reimportar a planilha estava
apagando qualquer nome que a Dedicante tivesse ajustado manualmente no mês anterior. Foto de
produto automática (banco compartilhado entre organizações, casada pelo nome cru da Korin, nenhuma
organização faz upload) aparece em Pedidos/PDV/Catálogo — não em Entregas nem no link de PIN, por
decisão do Junior. Endpoint que popula o banco de fotos ajustado pra aceitar `GET` (as ferramentas
de fetch usadas pra popular só disparam GET simples).

- `npx vite build` validado a cada etapa; `node --check` nos endpoints novos/alterados. Sem
  revisão via harness/Playwright nesta rodada (ritmo de véspera de live) — validação real veio do
  teste do Junior em produção depois.
- **Status no GitHub: 13 commits direto na `main`** (sem branch/PR): `85d80b3`, `4569e2f`,
  `5540f87`, `8d14738`, `fae483b`, `b1194e0`, `38966d2`, `a00d878`, `9e83a50`, `efff9a3`, `809019d`,
  `16b2e75`, `0b148b5`.
- **Confirmado pelo Junior em teste real no dia 28/08: tudo OK.**

---

## Ideia registrada (não implementada): usar a planilha exata da Korin como molde no export de Fechamento

**Trazida pelo Junior**: em vez do export pra Korin (Config → Relatórios → "Planilha pra Korin") gerar um
`.xlsx` novo do zero (como faz hoje via `json_to_sheet`), usar o arquivo real que a Korin manda como
molde — só preencher a quantidade em caixa fechada nele — e abrir uma aba por unidade dentro desse
mesmo arquivo (mesmo padrão separado/consolidado que já existe hoje). A Dedicante só conferiria e
mandaria de volta pra Korin, sem estranhar o layout.

**As regras de cálculo continuam as mesmas** (arredondar pra caixa fechada, somar por produto,
separado vs. consolidado por unidade) — só mudaria o "papel" onde o resultado é escrito.

**Trade-off identificado, ainda sem decisão**: hoje o sistema só guarda os *dados* da planilha
importada, não o arquivo original — essa ideia exigiria passar a armazenar o `.xlsx` real da Korin e
escrever de volta em células específicas dele (parecido com o parser de importação, só que na
direção inversa). Funciona bem enquanto o layout da Korin não mudar, mas cria mais um ponto pra
manter sincronizado se ela alterar o modelo num mês futuro.

**Status: só ideia, aguardando o Junior decidir se quer seguir.** Nada implementado.

---

## Material comercial: apresentação em slides e cartões de estudo interativos — publicado

**Pedido do Junior**: material pra divulgar o Clube Unido num grupo de WhatsApp de interessados, e
conteúdo-base pra gerar material com o NotebookLM (áudio/vídeo overview, apresentação, cartões de
estudo) sem a IA "viajar" ou inventar informação.

**Trabalho conversacional, sem código**: ajudei a montar os prompts de personalização pro
NotebookLM pra cada uma dessas ferramentas (cada uma tem campos de customização diferentes —
Video Overview tem prompt livre; a tela de cartões de estudo não tem, só quantidade/dificuldade).
Isso não gera artefato de repositório — fica registrado só aqui como contexto, caso o Junior peça
de novo numa sessão nova.

**O que virou artefato de verdade** — a pedido dele, "sem mexer em nada que já existe":

1. **Apresentação em slides** (`/apresentacao.html`) — 10 slides navegáveis (clique na tela, setas
   na tela, teclado ← →), contando o fluxo real do sistema: o problema → a solução → a jornada do
   mês em 4 passos → estoque unificado → histórico de compras → PDV → fechamento → pra quem é.
   Identidade visual própria (verde-floresta/mostarda sobre papel, tipografia Fraunces + Public
   Sans + IBM Plex Mono) — página estática isolada, não usa nenhum componente do app.
2. **Cartões de estudo interativos** (`/cartoes.html`) — 30 cartões (pergunta na frente, resposta
   ao virar, toque ou clique), organizados em 7 seções na ordem real de uso do app: Primeiros
   passos (cadastro/criação do período) → Pedidos → Entregas → PDV → Fechamento → Config→Estoque →
   Config→outras configurações. Conteúdo conferido direto no código-fonte (nomes exatos de
   botão/aba/tela — ex.: "📥 Confirmar o que foi realmente comprado", "🎪 Iniciar venda no local"),
   não é texto genérico.

Ambos com tags Open Graph (`og:title`/`og:description`/`og:image`, reaproveitando o `/og-image.png`
que já existia no projeto) pra aparecer com preview — título, descrição comercial e a marca — ao
colar o link no WhatsApp; testados em viewport de celular (390px, sem estouro horizontal) e com
Playwright pra pegar bug de interação antes de publicar. Dois problemas reais encontrados e
corrigidos nesse teste: a animação de entrada dos slides travava invisível se a pessoa clicasse
rápido demais entre eles (removida — a troca de slide já tem transição própria, suficiente); e as
zonas de clique esquerda/direita da apresentação cobriam só 45%+45% da tela, deixando 10% sem
reação bem no centro (agora 50%/50%).

**Arquivos novos, nada existente tocado** — só `public/apresentacao.html` e `public/cartoes.html`
(confirmado via `git status`/`git diff` antes de cada commit; nenhuma rota, componente ou config do
app principal foi alterada).

- `npx vite build` validado a cada mudança.
- **Status no GitHub**: `b4b951a` (publicação inicial) e `b051578` (documento HTML completo —
  faltava DOCTYPE/head/body — + tags Open Graph, favicon e o fix da zona de clique), ambos direto
  na `main`.
- URLs em produção: `https://clubecompraskorin.vercel.app/apresentacao.html` e
  `https://clubecompraskorin.vercel.app/cartoes.html`.
- **Nota**: entre o commit anterior desta sessão (`a2aa42f`) e este trabalho, ~20 commits de uma
  sessão paralela chegaram na `main` (trava de trial, estoque redesenhado, aba Relatórios, etc. —
  ver "Sessão de lançamento (28/08)" acima). Rebaseei em cima sem conflito; nada dessa sessão foi
  alterado.
- **Ainda não testado pelo Junior**: preview real do link no WhatsApp (as tags foram validadas
  tecnicamente, mas não visualmente dentro do app do WhatsApp) e navegação num celular de verdade
  (só testado em viewport simulado).

---

## Guia interativo (avatar + tour) na Home — implementado

**Pedido do Junior**: um "chatbot/avatar" na página inicial mostrando o passo a passo com telas,
só na primeira página (antes do login). Decidido em conversa (trade-off registrado): scriptado
(sem IA de verdade respondendo perguntas livres) em vez de chat com IA real — evita custo de API,
latência e resposta fora do tom, e entrega a mesma sensação de "avatar te guiando".

- `src/lib/onboardingSteps.js` — os 7 passos (com screenshot real de cada tela) que antes estavam
  hardcoded só em `Ajuda.jsx`, extraídos pra um arquivo compartilhado.
- `src/GuiaTour.jsx` (novo) — modal com avatar "Guia do Clube Unido", balão de chat com efeito de
  digitação (respeita `prefers-reduced-motion`), mockup de navegador com o screenshot do passo ao
  lado, progresso por bolinhas clicáveis, Voltar/Próximo, fecha com X/clique fora/Esc; no último
  passo o botão vira "Criar minha conta →".
- `src/Home.jsx` — botão "Como funciona" do herói abre o modal em vez de navegar pra `/ajuda`
  (que continua existindo como página estática de apoio).
- **Bug de responsividade encontrado depois de mesclado, corrigido em seguida**: em telas
  pequenas o modal ficava mais alto que a viewport e o overlay usava `items-center` sem
  `overflow-y-auto` — não dava pra rolar, então o topo (avatar/fechar) e o rodapé
  (Voltar/Próximo) ficavam inacessíveis. Corrigido com overlay scrollável de verdade (`overflow-
  y-auto` + wrapper `min-h-full flex items-center` pra centralizar sem cortar) e mockup menor em
  telas estreitas. Testado com emulação de dispositivo real do Playwright (iPhone 13, Pixel 7,
  iPhone SE) — toque real, 7 passos completos, fecha certo, zero erro de JS.
- **Status no GitHub**: PR #5 mesclado (`ad8e25b`), fix de responsividade PR #6 mesclado
  (`570b32b`), ambos direto na `main`.
- URL em produção: `https://clubecompraskorin.vercel.app/` (botão "Como funciona" no herói).

---

## Limite de 12 Serverless Functions no Vercel Hobby — restrição operacional importante

**Descoberto ao implementar a integração com Asaas**: o deploy do PR falhou com
`exceeded_serverless_functions_per_deployment` — o plano Hobby do Vercel só libera **12
Serverless Functions por deploy**, e o projeto já estava exatamente nesse limite (12 arquivos em
`api/`) antes de qualquer arquivo novo. Os 2 arquivos novos do Asaas (`asaas-cobranca.js` +
`asaas-webhook.js`) empurraram de 12 pra 14.

**Solução aplicada** (sem quebrar nada que já chamava essas rotas): consolidar endpoints
relacionados num arquivo só, com dispatch por query param, e usar `vercel.json` (`rewrites`) pra
manter as URLs antigas funcionando exatamente como antes — o cliente e o webhook já configurado
no painel do Asaas não precisaram mudar nada.

- `api/manifest-catalogo.js` + `api/manifest-entrega.js` → `api/manifest.js`
  (`?tipo=catalogo|entrega`).
- `api/asaas-cobranca.js` + `api/asaas-webhook.js` → `api/asaas.js` (`?mode=cobranca|webhook`).
- Volta pra 12 arquivos em `api/` — exatamente no limite de novo.

**Regra pra qualquer sessão futura**: antes de criar um arquivo novo em `api/`, rodar
`ls api/ | wc -l`. Se já estiver em 12, **precisa consolidar algum par existente num rewrite
antes de adicionar** — senão o deploy falha (o build local/`npx vite build` passa normal, o erro
só aparece no deploy real do Vercel, então é fácil não perceber até já ter mesclado).

- **Status no GitHub**: commit `7ee5c4e` (na branch do PR #7, antes do merge).

---

## Integração com Asaas: Configuração Guiada, Mensalidade e cancelamento — implementado

**Contexto**: o Junior abriu conta no Asaas (gateway de pagamento) e pediu pra planejar e depois
implementar cobrança real pra dois produtos que hoje são manuais — a Configuração Guiada (R$150,
setup opcional) e a Mensalidade (hoje só controlada na mão com "Marcar pago" em `/gestor`) —
incluindo fluxo de cancelamento. Requisitos explícitos: não pode quebrar nada existente, o
`/gestor` precisa mostrar tudo (status de assinatura, cobranças, cancelamentos pendentes), e o
Dedicante precisa ter o cadastro completo (nome + CPF/CNPJ) antes de conseguir contratar
qualquer um dos dois — validado tanto na tela quanto no servidor.

**Banco (migração aditiva, aplicada via Supabase MCP)**:
- `organizacoes` ganhou `asaas_customer_id`, `asaas_subscription_id`, `assinatura_status`
  (`nunca_assinou`/`ativa`/`cancelada`, default `nunca_assinou`), `cancelamento_solicitado_em`.
- Tabela nova `cobrancas` (uma linha por cobrança do Asaas, avulsa ou de assinatura) — RLS:
  leitura por `is_org_member`/`is_platform_admin`, escrita só por `service_role` (nenhuma policy
  de INSERT/UPDATE pro cliente — só as serverless functions escrevem).
- RPCs novas: `solicitar_cancelamento_assinatura` (Dedicante só sinaliza, não cancela na hora),
  `platform_admin_processar_cancelamento` (gestor efetiva), `platform_admin_descartar_cancelamento`
  (gestor ignora o pedido, ex.: já resolveu por fora).
- Nada disso mudou a lógica de `trial_fim`/`pago_ate` que já estava em produção.

**`api/asaas.js`** (ver seção do limite de 12 functions acima pro motivo de estar num arquivo só):
- `?mode=cobranca` — cria/reaproveita o cliente no Asaas e gera cobrança avulsa (Configuração
  Guiada) ou assinatura (Mensalidade, `R$49,90 + R$9,90 × unidades extras`, mesmo cálculo já
  usado no preço público). Autenticado por `Authorization: Bearer` (access_token da sessão do
  Supabase) — busca a org do usuário, confere `ativo` e cadastro completo **no servidor**
  (defesa em profundidade, não confia só na UI), e responde com erro claro (sem derrubar o
  endpoint) se `ASAAS_API_KEY` ainda não estiver configurada — mesmo padrão já usado pro VAPID
  em `api/pedido.js`.
- `?mode=webhook` — recebe os eventos de pagamento do Asaas, valida o token
  (`ASAAS_WEBHOOK_TOKEN` contra o header `asaas-access-token`), é **idempotente por
  `asaas_charge_id`** (upsert — reprocessar o mesmo evento nunca duplica nem soma `pago_ate`
  duas vezes), e empurra `pago_ate` (a partir da maior data entre hoje e o `pago_ate` atual — quem
  paga em dia estende do vencimento anterior, quem paga atrasado estende de hoje) e
  `assinatura_status = 'ativa'` quando a mensalidade confirma. Responde 500 (não 200) em erro
  interno de propósito, pro Asaas reenviar o evento em vez de perdê-lo.

**`src/lib/asaas.js`** (client) — `criarCobranca(tipo)` chama o endpoint com o token da sessão;
`listarCobrancas(orgId)` lê direto via RLS (sem passar pelo endpoint, é só leitura).

**`WebScreen.jsx`** — nova aba "💳 Financeiro" ao lado de Config/Dados:
- Se o cadastro não estiver completo, bloqueia com atalho direto pra aba Dados (reaproveita o
  mecanismo `abrirEm`/`webAbrirEm` que já existia pro mesmo propósito).
- Card Configuração Guiada e card Mensalidade, cada um com status real (pendente/paga/ativa/
  cancelada) puxado de `cobrancas` + `assinatura_status`.
- "Quero cancelar minha assinatura" — confirma com `confirmar()` (dialog já existente), mostra
  até quando o acesso continua (`pago_ate`), e só sinaliza — quem efetiva é o gestor.

**`Gestor.jsx`** — badge de `assinatura_status`, resumo de cobranças por organização
(`CobrancasResumo`), e a fila de cancelamento pendente (`PedidoCancelamento`, botões
Efetivar/Ignorar).

**Configuração feita pelo Junior no Vercel/Asaas**: `ASAAS_API_KEY` (gerada no Asaas, colada nas
env vars do Vercel) e `ASAAS_WEBHOOK_TOKEN` (gerado nesta sessão, colado nas env vars do Vercel
**e** no campo de token do webhook no painel do Asaas); webhook do Asaas apontando pra
`https://clubecompraskorin.vercel.app/api/asaas-webhook` (funciona via o rewrite pro
`api/asaas.js` — não precisou mudar depois da consolidação de functions), reativado depois de
ter sido pausado automaticamente (tentativas de entrega anteriores à configuração falharam e o
Asaas pausa a fila sozinho depois de várias falhas).

**Teste real feito pelo Junior (sandbox)**: gerou uma cobrança de Configuração Guiada — criada
certa no banco (`cobrancas`, R$150, link `sandbox.asaas.com/i/...`), cliente criado com CPF
válido, `billingType: 'UNDEFINED'` (deveria liberar Pix/boleto/cartão) — **mas o Pix não
apareceu na tela de pagamento do Asaas**. Não é bug identificado do nosso lado (dado e request
conferidos). Hipóteses não confirmadas: geração assíncrona do QR Pix (pode aparecer só alguns
segundos depois, precisa recarregar a mesma URL) ou uma configuração de conta separada de só ter
uma chave Pix cadastrada ("Pix habilitado pra cobranças" em Configurações → Meios de
Recebimento). **Ainda não resolvido/confirmado** — ver Pendente.

- **Status no GitHub**: PR #7 mesclado (`3cd8477`), fix do limite de functions (`7ee5c4e`, já
  incluído no merge).

---

## Proposta comercial: Entrega em Domicílio — planejada e precificada, não implementada

**Origem**: um Dedicante sugeriu ao Junior algumas ideias; ele quis tratar como diferencial pago
específico, não recurso geral pra todos. Decisão de negócio fechada em conversa:

- **R$499, pagamento único**, cobrado só do primeiro Dedicante que contratar (financia o
  desenvolvimento).
- **R$9,90/unidade/mês, recorrente**, pros próximos Dedicantes que ativarem depois (a feature já
  vai estar pronta, então não cobra setup de novo) — reaproveita o mesmo valor já usado na
  mensalidade padrão por unidade extra, fácil de explicar.
- O Dedicante escolhe **quais unidades** têm entrega ativa (flag por unidade, não por
  organização inteira).

**Modelo técnico planejado (nada implementado ainda)**: Dedicante cadastra os bairros atendidos
por unidade e a taxa de cada um; ao digitar um bairro, o sistema calcula a distância a partir do
endereço da unidade e ordena a lista automaticamente (do mais perto pro mais longe) — decisão
consciente de **não** tentar "descobrir" todos os bairros de uma cidade por raio em km, porque a
base de dados geográfica necessária não é confiável pra cidades menores (público majoritário do
produto). Opção "receber em casa" no catálogo público, endereço e status no painel de pedidos,
taxa somada automaticamente no fechamento.

- Proposta publicada como artifact:
  `https://claude.ai/code/artifact/543ff7bd-b20e-4204-971d-7e9e3962a82c`.
- Publicada também como página real do produto, pra enviar por WhatsApp com logo e identidade do
  Clube Unido: `public/proposta_001.html` — commit `f70b189`, direto na `main` (adição pura,
  nada existente tocado).
- **Nada disso foi implementado em código** — nem a tabela de bairros/taxa, nem a opção no
  checkout, nem o ajuste do fechamento. É só a proposta comercial e o plano técnico registrados,
  aguardando decisão do Junior de seguir.

---

## Aproximação com a Korin Alimentos — apresentação publicada, portal ainda só planejado

**Contexto de negócio registrado**: em conversa, ficou claro que o sistema inteiro depende, de
forma indireta, da Korin — nome nas colunas do banco (`korin_pedidos`, `korin_data`), a
importação de catálogo lê especificamente a planilha oficial da Korin, o marketing na Home
menciona a Korin abertamente. Isso é risco (marca/dependência de um fornecedor sem relação
formal) e oportunidade (o sistema já funciona como uma espécie de CRM não-oficial da rede de
distribuidores deles) ao mesmo tempo.

**A pedido do Junior**, publicada uma apresentação em slides voltada especificamente pra Korin —
mesmo motor de `apresentacao.html` (clique lateral/teclado/swipe), conteúdo todo novo:

- `public/apresentacao-korin.html` — 12 slides: origem real do sistema (criado originalmente pra
  Valéria, coordenadora de um clube de compras da Korin, Lattuga Orgânicos, que passou mais de 4
  anos controlando tudo num caderno à mão — o mesmo depoimento dela que já existe na Home),
  validado na **Jornada Korin 2026** (evento oficial da Korin, onde o Junior conversou com
  dezenas de coordenadoras de várias regiões e confirmou que o padrão se repetia em escala), o
  que o sistema já faz hoje, benefícios pra Dedicante e pra membro, os 4 processos que hoje
  passam por e-mail entre Korin e Dedicante (planilha inicial, planilha final, rupturas,
  atualizações), um slide de gancho ("E se nada disso precisasse passar por e-mail?") antes das
  ideias de evolução de curto prazo, uma visão de mais longo prazo de integração com os sistemas
  internos da Korin (**sem citar o ERP — TOTVS Protheus — explicitamente no material**, por
  pedido direto do Junior), prova de tração real, e fecha com contato (WhatsApp, e-mail, site)
  como botões clicáveis. Menciona também a experiência mais ampla do Junior — consultoria
  J.Lopes Personal Support, outros sistemas já construídos (Celebrai, BarberOS) — não só esse
  projeto, a pedido dele ("minha experiência não é só o app").
- **Bug real de responsividade mobile encontrado e corrigido depois de publicado**: a "zona de
  clique" (invisível, cobre a tela inteira pra navegar entre slides no desktop) ficava por cima
  do slide no mobile e **bloqueava o toque de rolar** quando o conteúdo empilhado (1 coluna)
  ficava mais alto que a viewport; as setas fixas no rodapé também cobriam texto rolando por
  baixo. Corrigido com `pointer-events:none` na zona de clique no mobile (o swipe continua
  funcionando — é ouvido direto no `#deck`, não depende da zona de clique) e as setas movidas pro
  topo, ao lado da marca. **Testado com toque real via CDP** (`Input.dispatchTouchEvent`, não só
  `scrollTo()` programático) — `scrollTop` ficava travado em 0 antes da correção, mudou pra 182
  depois, confirmando que resolveu de verdade.
- **Status no GitHub**: publicação inicial `f972dba`, ajuste de responsivo/gancho/contatos
  `2529fb3`, correção de verdade da rolagem + nome certo do evento + bio `f03e250` — tudo direto
  na `main`.
- URL em produção: `https://clubecompraskorin.vercel.app/apresentacao-korin.html`.
- **Ainda não confirmado pelo Junior num celular real** depois do último fix (só testado com
  emulação/CDP nesta sessão).

**Ideia registrada em conversa, não implementada**: um "portal" pra Korin, em duas fases
possíveis.
- **Fase 1 (recomendada primeiro, mais simples)**: painel só-leitura mostrando o pedido
  consolidado de toda a rede de Dedicantes que usam o Clube Unido — resolve a dor da "planilha
  final por e-mail" sem depender de nada do lado da Korin (os dados já existem no sistema).
  Precisaria de um papel de acesso novo (nem `platform_admins`/gestor, nem `org_members`/
  Dedicante — um terceiro nível, só leitura, vendo a rede agregada).
- **Fase 2 (mais complexa, fica pra depois)**: catálogo oficial compartilhado que a Korin
  atualiza uma vez (reaproveitando o parser de planilha que já existe em
  `src/lib/importarPlanilha.js`), virando fonte de verdade que os Dedicantes puxam — resolveria
  as outras 3 dores (planilha inicial, ruptura, atualização), mas exige decidir como isso convive
  com cada Dedicante já podendo customizar nome/preço no catálogo próprio (não é substituição
  1:1 trivial).
- **Nada disso foi implementado** — fica registrado como direção de produto pra quando o Junior
  decidir seguir.

---

## Dedicante de unidade: login restrito por unidade — implementado, mesclado na `main`

**Pedido do Junior**: primeiro cliente fechado é uma representante que cuida de 14 unidades em 2
grupos (Campo Grande e Costa Verde) — ela não lança pedido, quem lança são os dedicantes de cada
unidade. Vendeu, à parte, a possibilidade de cada dedicante ter login próprio: só vê a(s)
unidade(s) dele, sem custo, sem editar produto/estoque, sem subir planilha (inicial ou confirmação
de compra), sem abrir/fechar/arquivar o mês.

**Desenho**: papel novo em `org_members` (`role='dedicante_unidade'`) — o restante do sistema já
tinha suporte a múltiplos membros por organização (`org_members` + RLS `is_org_member`), só nunca
tinha um segundo papel de verdade até agora. Feature isolada por organização: uma coluna
`organizacoes.permite_dedicante_unidade` que só o Junior liga manualmente no `/gestor` (mesmo
padrão do "Marcar pago") — desligada por padrão, então nada mudou pra quem já usa o sistema hoje.

Com a chave ligada, a própria representante cadastra o dedicante em **Config → Dedicantes**: nome,
e-mail, unidades (nova tabela `org_member_unidades`, um dedicante pode cobrir mais de uma). O
sistema gera a senha na hora (Admin API do Supabase, via `api/dedicante.js`, service_role — só
assim dá pra criar o login já com senha definida, sem confirmação por e-mail) e mostra uma vez pra
ela copiar e mandar por WhatsApp — não depende de o dedicante saber usar e-mail.

**O que reforça a restrição, e onde**:
- Pedidos/Entregas/PDV: RLS nova (`pode_ver_pedido_unidade`) casando `korin_pedidos.unidade` (é
  texto, não FK) pelo nome da unidade do dedicante — leitura e escrita, não só a tela.
- Produtos/Config somem do menu; catálogo/estoque/período (`periodo_produtos`, `periodos`,
  `compras_confirmadas`, `org_unidades`) ganharam checagem de `is_org_admin` nas políticas de
  escrita — inclusive nas funções `security definer` que faziam bypass de RLS
  (`arquivar_periodo`, `desarquivar_periodo`, `criar_periodo_com_copia`), que sem esse ajuste
  continuariam liberadas pra qualquer papel.
- **Custo**: `preco_custo` saiu de `periodo_produtos` (que é pública — o catálogo do cliente final
  precisa ler sem login) e virou uma tabela própria (`periodo_produtos_custo`) com RLS restrita a
  quem tem acesso total. Consequência boa: o card de custo/margem em Fechamento já não aparece
  pra ninguém sem acesso — não precisou esconder na tela, o dado simplesmente não chega no
  navegador do dedicante.

**Infra**: Vercel Hobby trava em 12 functions; já estava no limite (e uma sessão em paralelo
também mexeu nisso pra caber `api/asaas.js`). `manifest-catalogo.js` + `manifest-entrega.js`
viraram `api/manifest.js`, e no merge desta feature com a `main` (que trouxe Asaas) o total voltou
a estourar — `entrega-lista.js` + `entrega-confirmar.js` também viraram um arquivo só
(`api/entrega.js`, roteado por `acao` via `vercel.json`, mesma técnica). URLs antigas continuam
funcionando, nada mudou pra quem chama.

- `npx vite build` validado a cada etapa; `get_advisors` (security) do Supabase conferido antes e
  depois do merge — sem alerta novo além do padrão já existente no projeto (toda função seguranca
  definida já dispara o mesmo aviso genérico de linter, é assim desde antes).
- **Status no GitHub**: branch `feat/dedicante-unidade`, commit `86b5915`, mesclada na `main` via
  merge (não fast-forward — a `main` tinha avançado bastante em paralelo: Asaas, propostas
  publicadas, guia interativo) após resolver conflitos em `api/manifest.js`, `vercel.json`,
  `src/Gestor.jsx`, `src/lib/auth.js`, `src/lib/platform.js` — todos por sobreposição de área
  (os dois lados mexendo no mesmo trecho pra coisas diferentes), sem perda de nada dos dois lados.
- **Testado ponta a ponta pelo Junior em produção (org "parati", cliente real)** — 3 bugs reais
  encontrados e corrigidos no processo, todos em `api/dedicante.js` e na tela de cadastro:
  1. `7133ccd`: o client de service_role tentava persistir sessão via `localStorage`
     (não existe em function serverless) ao validar o token de quem chama — sempre falhava,
     mesmo com sessão real. E, na tela: com só 1 unidade cadastrada, ela não vinha pré-marcada.
  2. `6a0f744`: trocar pra um client separado com a chave anon pra validar o token ainda dava
     `"Auth session missing!"` mesmo com token de 936 caracteres, não-vazio, e env vars presentes
     (confirmado com diagnóstico temporário em produção — commit `c285927`, já removido depois).
  3. `eca815b`: causa real era o próprio `supabase-js`/`.auth.getUser(jwt)` — troquei por uma
     chamada direta (`fetch`) em `/auth/v1/user` da API REST do GoTrue, sem o SDK no meio. Isso
     resolveu a validação do token.
  4. `d7dc0ef`: com o login funcionando, apareceu um bug separado — o `<input type="checkbox">`
     nativo das unidades era **literalmente invisível** neste projeto (conflito com o reset de
     CSS global), embora o estado por trás estivesse sempre certo. Reproduzido isolado com um
     harness descartável (Playwright, fora do Supabase) antes de corrigir — confirmado visualmente
     com 1 e com 2 unidades. Trocado por checkbox custom (input real `sr-only`, `<span>` estilado
     mostra o estado) que não depende de aparência nativa de navegador nenhuma.
  - **Confirmado funcionando pelo Junior depois do fix 4.** Fluxo completo (criar dedicante, gerar
    senha, logar como ele, restrições) validado em produção com cliente real.

---

## Dedicante de unidade: planilha pra Korin + links de catálogo/entrega — implementado, mesclado na `main`

**Contexto trazido pelo Junior**: a gestão do que pedir da Korin não fica só com a coordenadora —
é responsabilidade maior do próprio dedicante de unidade, porque é ele quem baixa a planilha e
decide incluir/excluir produto por causa da restrição de caixa fechada da Korin (sem integração
direta, cada dedicante escolhe o que comprar por fora). Decisão confirmada: manter a forma atual
de baixar a planilha (não criar edição de quantidade nova), só que pro dedicante o custo já sai
zerado — controle de compra fica todo na mão dele. Agregador de pedidos entre unidades fica pra
depois, registrado como ideia.

Separado disso, ficou pendente desde o lançamento do papel (pendência #21 antiga): o dedicante não
tinha como pegar o link do catálogo público (pra repassar aos membros da própria unidade) nem o
link de entrega por PIN (pra separar/confirmar entrega ou repassar a quem ajuda nisso) — os dois
ficavam só em Config → Unidades, aba que esse papel não vê.

**O que foi construído**:
- **`src/PlanilhaKorinCard.jsx`** (novo): extraído do bloco que já existia em `TabRelatorios`
  (Config → Relatórios) — export "soma as unidades marcadas" (consolidado) e "separado por
  unidade" (uma aba cada), mesma lib `xlsx` de sempre. Virou componente compartilhado.
- **Tela Fechamento** (`FechamentoScreen`, `App.jsx`): pro `dedicante_unidade`, o texto "a
  exportação fica em Config → Relatórios" (inacessível pra ele) foi trocado pelo card de verdade,
  renderizado ali mesmo. **Nenhuma trava nova precisou ser escrita**: `precoCusto` já chega `null`
  pra esse papel (RLS de `periodo_produtos_custo`, feature anterior) e `pedidos`/`unidades` já vêm
  filtrados só da própria unidade (RLS `pode_ver_pedido_unidade` + `unidadesVisiveis` já usado nessa
  tela) — a planilha que ele gera já sai sem custo e só com o que é dele, de graça.
- **`src/MeusLinksCard.jsx`** (novo) + **`getMinhasUnidadesComPin()`** (`lib/auth.js`): card
  "🔗 Meus links" no topo da aba Pedidos, só pro `dedicante_unidade` — link do catálogo (fixo, da
  organização inteira) e, por unidade dele, o link de entrega + PIN já gerado pela coordenadora
  (ou aviso pra pedir a ela, se ainda não existe). A consulta nova reaproveita o mesmo padrão
  escopado de `getMinhasUnidades()` (via `org_member_unidades`, já comprovado em produção só
  trazendo as unidades do próprio usuário), só acrescentando a coluna `pin_entrega`. Ele **não**
  gera/troca PIN por ali — isso continua exclusivo da coordenadora em Config → Unidades.
- `npx vite build` validado sem erro nas duas rodadas.
- **Status no GitHub: mesclada na `main`.** Commits: `a205fa8` (planilha) e `3156f2f` (links),
  branch `claude/catalogo-pin-planilhas-1bw2ek`, fast-forward direto na `main`.
- **Ainda não testado por ninguém em uso real** — sem credenciais Supabase neste ambiente pra
  logar como o dedicante da org "parati" e conferir visualmente. Testar: os dois exports geram
  planilha certa e sem custo; os dois links copiam certo; PIN aparece só da(s) unidade(s) dele;
  aviso de "ainda não gerado" quando a coordenadora não configurou o PIN daquela unidade.

---

## Asaas em produção (01/10/2026) — validado ponta a ponta

**Decisões de negócio (Junior)**
- **Formas de pagamento**: Pix e boleto, **sem débito automático** e sem cartão dentro da tela
  (cartão continua possível pelo link da página do Asaas, que fica sempre visível).
- **"Fatura"** = a cobrança do próprio sistema (card "Faturas" na aba Financeiro). **Sem nota
  fiscal** por enquanto.
- **Regra de acesso (vale pra todas as organizações)**: o acesso vai **até o fim do dia de
  `pago_ate`**; a tela de bloqueio só aparece no dia seguinte. Data sempre no **horário de
  Brasília** (antes era UTC e o bloqueio começava às 21h do último dia).
- **Clientes novos**: **7 dias de teste a partir da criação** (`trial_fim`), depois pagamento
  mensal com vencimento = dia em que o acesso termina. Migração
  `trial_fim_7_dias_apos_criacao`: o padrão da coluna era uma **data fixa (2026-09-08)**, então
  toda organização criada depois dela nascia bloqueada ("Trial Atingido"); agora é
  `hoje (Brasília) + 7`. Organizações existentes **não foram alteradas**.
- **Desconto mensal por organização** (coluna `organizacoes.desconto_mensal`, padrão 0, migração
  `organizacoes_desconto_mensal`): abatido da fórmula R$ 49,90 + R$ 9,90 por unidade extra, usado
  na cobrança (`api/asaas.js`), na tela de bloqueio e na aba Financeiro. Motivo: a Camile tem **2
  grupos** (Campo Grande, 8 unidades; Costa Verde, 7) e o combinado foi cobrar como **um cliente
  só** (uma base de R$ 49,90): Campo Grande R$ 119,20 + Costa Verde R$ 109,30 − R$ 40,00 =
  **R$ 69,30** → **R$ 188,50/mês no total**, sem prazo. Só o servidor/gestor escreve (clientes
  não têm UPDATE em `organizacoes`). Mudar o desconto: `update organizacoes set desconto_mensal =
  X where slug = '...'` (vale nas próximas cobranças; assinatura já criada no Asaas mantém o
  valor antigo até ser atualizada lá). Valor final abaixo de R$ 5 é recusado (mínimo do Asaas).
- Token do webhook: Junior optou por **não trocar** o token. Ele apareceu inteiro numa conversa
  (URL `?token=`); o risco é baixo porque o servidor confirma cada pagamento direto no Asaas
  (evento forjado não libera nada), mas fica registrado.

**O que foi construído / corrigido (PRs #9 a #18, todos mesclados na `main`)**
- **#11** webhook só estende `pago_ate` na 1ª vez que a cobrança vira paga (reenvio de evento ou
  `CONFIRMED`+`RECEIVED` somavam um mês a cada passagem); cobrança paga não volta a pendente por
  evento atrasado; cliente do Asaas criado com o e-mail do login.
- **#12** `TelaBloqueio` com botão **Pagar mensalidade** (antes "Trial Atingido" sem saída),
  libera sozinha ao confirmar o pagamento; bloqueio em data de Brasília (`hojeBR`) em `auth.js`,
  `api/pedido.js`, `api/asaas.js`, `Gestor` e aba Financeiro; mensalidade em aberto reaproveita o
  mesmo link (clique duplo não cria 2ª assinatura); vencimento da cobrança = `pago_ate`
  (ou hoje se já venceu); `Gestor` mostrava datas `AAAA-MM-DD` com um dia a menos (fuso).
- **#13/#14/#15/#16/#17** webhook: o **Asaas desta conta NÃO envia o cabeçalho
  `asaas-access-token`** (confirmado nos logs: `header_ausente`, 39 cabeçalhos de rede e nenhum de
  autenticação, mesmo com webhook recriado). Solução: o segredo vai **na URL do webhook**
  (`/api/asaas-webhook?token=<ASAAS_WEBHOOK_TOKEN>`) ou no cabeçalho; o servidor **consulta a
  cobrança no Asaas** (`GET /payments/{id}`) e usa essa resposta (status, valor, vencimento) em
  vez do corpo do evento; corpo lido como objeto/texto/Buffer; saídas "ignorado" registram o
  motivo; erro de banco vira 500 (Asaas reenvia). Bônus: o corpo do webhook manda datas em
  `DD/MM/AAAA`, que iam direto pra coluna `date` — a consulta à API devolve `AAAA-MM-DD`.
- **#18** **Pix (QR + copia e cola) e boleto (linha digitável + PDF) dentro da tela**
  (`src/PagamentoInline.jsx`, modo `?mode=pagamento` em `api/asaas.js` — sem arquivo novo, o
  limite de 12 functions está cheio), na tela de bloqueio e na aba Financeiro; confere a cada 5s
  se foi pago; card **Faturas** (Paga / Em aberto / Vencida / Cancelada, botão Pagar/Ver).

**Configuração em produção**: `ASAAS_API_KEY` (produção), `ASAAS_BASE_URL=https://api.asaas.com/v3`,
`ASAAS_WEBHOOK_TOKEN`; webhook de cobranças no Asaas apontando pra
`https://clubecompraskorin.vercel.app/api/asaas-webhook?token=...`, versão v2, eventos
`PAYMENT_CREATED/UPDATED/CONFIRMED/RECEIVED/OVERDUE/DELETED/REFUNDED`. Quem entra no painel com
conta de **administrador da plataforma** enxerga todas as organizações (a tela pega uma
qualquer) — pra testar o cliente, logar com a conta da organização.

**Testes reais feitos (organização `testejunior`, conta `personalpg51@gmail.com`)**
- Mensalidade R$ 49,90 por Pix: cobrança criada, paga, webhook registrou em ~1s, `assinatura_status`
  virou `ativa`, `pago_ate` avançou **um** mês, tela de bloqueio liberou **sozinha**.
- Estornos geraram `PAYMENT_REFUNDED` e as cobranças viraram "cancelada". Reenvios de eventos
  antigos não somaram mês. Cobrança avulsa (R$ 5) grava como "Configuração Guiada" sem estender
  o acesso.
- Estorno **não** reduz `pago_ate` (comportamento atual): se um cliente estornar a mensalidade,
  o acesso continua até a data — acerto manual no banco/`/gestor`.

**Incidente 11/10 e aviso automático**: o Asaas **pausou a fila do webhook** (aviso "1 fila pausada e
2 configurações penalizadas", pausa automática após **15 tentativas** com erro) e o pagamento da
Camile não liberou o acesso. Causa provável: eventos de cobranças apagadas (assinaturas de teste
canceladas) davam 404 na consulta ao Asaas e o servidor respondia 500 (PR #21: 404 agora vira
200). Reativação: Integrações → Webhooks → Editar → ligar "Fila de sincronização ativada" → Salvar.
Depois disso o Asaas entregou o backlog e nada foi duplicado (as cobranças da Camile já tinham
sido acertadas à mão: pagas, `ativa`, `pago_ate` 11/11). **Rede de segurança**: cron diário
(`/api/asaas?mode=conferencia`, 08:00 de Brasília, protegido por `CRON_SECRET`) confere cada
cobrança em aberto no Asaas, aplica o que o webhook perdeu (mesmo caminho do webhook, `registrarCobranca`,
acesso só é estendido uma vez) e abre um **alerta** na tabela `alertas_sistema` (migração
`alertas_sistema`) quando recupera pagamento/cancelamento ou quando a fila do Asaas está pausada
(`GET /webhooks`, se a conta permitir). Os alertas aparecem num banner no topo do `/gestor`, com
"Marcar como resolvido". Limites: Vercel Hobby só permite cron 1x/dia; o aviso é só dentro do
`/gestor` (não há e-mail/push) — o Asaas também manda e-mail de falha de sincronia pro endereço
do webhook; o endpoint `GET /webhooks` do Asaas não foi validado contra a conta real.

**Formas de pagamento por grupo (11/10)**: a Camile pediu pra **não aceitar crédito e débito**
(só Pix e dinheiro) nos dois grupos, **por enquanto** (ela vai aceitar depois). Coluna
`organizacoes.formas_pagamento` (padrão: as 4 formas), RPC `platform_admin_set_formas_pagamento` e
view `organizacoes_publicas` expondo a lista (migração `organizacoes_formas_pagamento`). Campo
Grande e Costa Verde = `{PIX, Dinheiro}`. Vale em: **catálogo dos membros** (filtra as opções e limpa
escolha antiga salva no aparelho), `api/pedido.js` e `api/entrega.js` (recusam forma não aceita, mas
deixam editar/entregar pedido que já tinha outra forma), **entrega pelo link/PIN**, **PDV**, pedido
manual e colar pedido. Pedidos antigos com crédito/débito continuam como estão, **mas na entrega
(painel e link com PIN) a forma antiga não vem marcada e some das opções**: avisa "foi feito como
Crédito, que o grupo não aceita mais" e só deixa avançar depois de escolher uma forma aceita (11/10:
2 pedidos assim no Campo Grande). Na edição do pedido (painel) a Dedicante também pode trocar, e o
membro pode trocar pelo catálogo enquanto o pedido não for entregue. **Pra voltar a
aceitar**: no `/gestor`, em cada grupo, os chips "pagamentos: Pix / Dinheiro / Crédito / Débito"
(clicar liga/desliga; sempre sobra ao menos uma) — sem mexer em código. Cuidado: NÃO incluir
`bloqueado` da view na leitura pública do catálogo (usa data UTC e ativaria uma tela de bloqueio que
hoje não roda ali).

**Push (notificações) estava desativado (11/10)**: log de produção `VAPID setup falhou — push
desativado: Vapid public key must be a URL safe Base 64 (without "=")` — a `VAPID_PUBLIC_KEY` do
servidor no Vercel estava velha/inválida (as outras duas, `VAPID_PRIVATE_KEY` e
`VITE_VAPID_PUBLIC_KEY`, foram trocadas depois; a do servidor não). Correção em código, sem trocar
chaves: `lib-server/vapid.js` (fora de `api/`, não conta como function) **deriva a chave pública da
privada**, normaliza formato (espaço, `+/`, `=`) e só registra alerta no log se a
`VITE_VAPID_PUBLIC_KEY` do app não for a par da privada (nunca o valor). Usado por `api/pedido.js`
(aviso à Dedicante quando chega pedido) e `api/membros.js` (aviso de catálogo aberto/fechado).
**Validado em produção (11/10)**: depois do deploy, sem mensagem de VAPID no log; Junior ativou as
notificações no celular (organização de teste) e fez pedidos no catálogo — **o aviso "🛒 Novo pedido
no catálogo" chegou no celular**. Atenção: as inscrições dos grupos da Camile são de **setembro**
(Campo Grande 1, Costa Verde 2); se elas foram feitas com chaves de antes da troca de 31/08 podem não
receber — pedir pra desativar e ativar de novo em Config. O envio (`notificarPedido` em
`api/pedido.js`) engole erros que não sejam 404/410, então falha de entrega não aparece no log.
**Se o log disser que a `VITE_VAPID_PUBLIC_KEY` não é a
par da privada**, aí sim é preciso gerar um par novo e atualizar as 3 variáveis (quem já ativou o
aviso precisa ativar de novo).

**Pendências**
- **Camile / Grupo Campo Grande e Costa Verde**: `pago_ate` = **10/10/2026**, `assinatura_status`
  `nunca_assinou`. Usam até 10/10; a partir de 11/10 caem na tela de bloqueio já com o Pix. Valores: Campo Grande R$ 119,20 e Costa Verde R$ 69,30 (com o desconto acima). Se
  pagarem antes, a cobrança vence em 10/10 e o acesso soma um mês a partir dessa data. **Avisar
  a Camile.**
- **Boleto dentro da tela não foi testado com o Asaas real** (nem se `pixQrCode` /
  `identificationField` respondem pra cobrança de forma `UNDEFINED`; o código fixa a forma na
  cobrança e tenta de novo, e o link do Asaas sempre fica como saída).
- **Clube de Compras Natural** (`clubedecomprasnatural@gmail.com`): bloqueada, sem cadastro
  completo e sem pagamento — decisão do Junior pendente.
- Organização `testejunior`: Junior não usa mais (cobranças de teste ficam no banco, sem efeito).
- Não feito: nota fiscal, débito automático, estorno reduzindo `pago_ate` automaticamente.

**Voltar pedido entregue para "pendente" (15/10/2026)**
- Pedido marcado como entregue por engano (ex.: dedicante finalizou sem querer) volta para
  "pendente" pelo botão **↩️ Voltar para entrega** no Detalhe do pedido (abas Pedidos e Entregas).
  Vale para qualquer origem (catálogo ou manual).
- **Só o login de acesso total** da organização (ex.: a Camile). Dedicante de unidade não vê o botão
  e o servidor recusa (403); o link por PIN só confirma entrega, nunca reabre.
- Implementado em `POST /api/entrega?acao=reabrir` (service_role + Bearer do usuário; dentro do
  `api/entrega.js` por causa do limite de 12 functions). Confere: sessão, ser membro da organização
  do pedido, papel ≠ `dedicante_unidade`, status `entregue` e período `aberto` (arquivado = só leitura, mesma regra `periodo_editavel` do banco).
  Zera `data_entrega`, `entregue_por` e `troco`; mantém itens e forma de pagamento.
- **Impacto conferido (15/10/2026):** nada é gravado em outro lugar ao entregar — Entregues/Pendentes,
  valores do Fechamento/Resumo, relatórios, comparativo, "Entregue × Reservado" do estoque e o
  ticket médio são calculados na hora a partir do `status`, então acompanham sozinhos. Não há
  trigger, view, função ou tabela no banco que dependa do status do pedido. Efeitos visíveis: o
  pedido volta à lista de pendentes (painel e link por PIN) e, se for de catálogo, o cliente volta a
  poder editá-lo pelo catálogo (o bloqueio "já entregue" cai). Estoque total não muda (só passa de
  "Entregue" para "Reservado").

**Botão "✓ Entregar" também nos pedidos de catálogo (15/10/2026)**
- Na aba Pedidos, o card do pedido de catálogo pendente agora tem 👁️ Detalhe · ✓ Entregar · ↩️ Cancelar
  (antes só Detalhe e Cancelar; a entrega ficava só na aba Entregas / link por PIN). Abre a mesma tela
  de entrega (`ModoEntrega`) já usada pelos pedidos manuais — inclusive a escolha obrigatória de forma
  de pagamento quando o grupo não aceita mais a forma antiga. Pedido já entregue mostra "✅ Entregue".
  Pedido manual não mudou. Também ganhou um espaço de rolagem no fim da lista de Pedidos para os botões
  flutuantes ＋ e Colar não cobrirem o selo de status do último pedido (só visual).

---

## Mês anterior não arquivado continua editável (04/12/2026) — implementado, em produção

Pedido da Camile (Campo Grande / Costa Verde): abriu dezembro antes de terminar as entregas de
novembro, e os Dedicantes não conseguiam mais entregar/receber pagamento dos pedidos de novembro.
Melhoria global (todos os clientes):

- **Painel (Pedidos / Entregas):** mês anterior com `status = 'aberto'` (não arquivado) agora
  permite entregar + registrar pagamento, editar itens, cancelar e (acesso total) voltar pra
  entrega. Mês **arquivado** continua só leitura. Pedido **novo**, PDV e "Colar do WhatsApp"
  continuam só no mês corrente. Banner explica em qual mês a pessoa está.
- **Pedido nunca muda de mês:** `store.toDb` usa o `periodo_id` do próprio pedido quando ele já
  existe (antes `finalizarEntrega`/`savePedidoForm` gravavam sempre no corrente — isso moveria
  pedido de novembro pra dezembro). Modais (editar, detalhe, modo entrega) usam a tabela de
  produtos/preços congelada do mês do pedido.
- **Link de entrega por PIN (`api/entrega.js` + `EntregaApp`):** lista também os pedidos
  **pendentes da unidade** de meses não arquivados, numa seção "Ainda pendentes de <MÊS>" com os
  preços daquele mês. `confirmar` aceita pedido de mês não arquivado (checa org + unidade +
  `periodos.status = 'aberto'`); mês arquivado devolve 403.
- **Sem mudança de banco:** RLS já permitia (`periodo_editavel` = status aberto).
- Relatórios/Resumo/Planilha pra Korin do mês anterior se ajustam sozinhos (calculados dos
  pedidos). Sobra só passa pro mês seguinte quando o mês é arquivado (regra que já existia).
- Validação: harness com banco simulado pra `api/entrega.js` (15 cenários: mês atual intacto,
  arquivado bloqueado, outra unidade/org/PIN bloqueados, preço do mês do pedido, pedido continua no
  mês) + teste do `salvarPedido` (pedido existente nunca troca de período) + `vite build`.
  **Sem teste manual na tela** — a Camile vai usar direto (combinado com o Junior).
- Observação: os grupos da Camile têm pendentes antigos em setembro/outubro não arquivados — eles
  também aparecem no link de entrega até ela dar baixa ou arquivar esses meses.

---

## Webhook Asaas penalizado / fila pausando (04/12/2026) — causa encontrada, corrigido no código

- **Causa (doc oficial Asaas, "Penalização de filas"):** webhook com **versão da API anterior à 3**
  só conta a entrega como sucesso se, além do HTTP 200, **o corpo da resposta contiver `SUCCESS`**.
  O servidor respondia `{ ok: true }` — o Asaas tratava cada aviso como falha, reenviava (por isso
  os pagamentos chegavam mesmo assim, o handler é idempotente) e, após 15 falhas seguidas,
  **pausava a fila**. Enquanto pausada, eventos não chegam e a conferência diária recupera
  (alertas de 10/11 e 02/12).
- **Correção:** toda resposta 200 do webhook agora leva `status: 'SUCCESS'` (vale em v2 e v3).
  Token: aceita se o cabeçalho `asaas-access-token` **ou** o `?token=` da URL bater (na v3 o Asaas
  manda o cabeçalho com o token do painel; antes o cabeçalho tinha prioridade e um valor diferente
  derrubaria a URL correta com 401).
- **Falso alerta no /gestor:** a mesma conta Asaas tem o webhook `bancapro-saas` (outro projeto,
  desativado). A conferência diária olhava todos os webhooks da conta; agora só os que apontam pra
  `asaas-webhook`.
- **Ação no painel do Asaas (Junior):** trocar Versão da API para **v3**, manter **Sequencial**,
  religar "Fila de sincronização ativada", Salvar e "Remover penalização"; marcar os 2 alertas
  antigos do /gestor como resolvidos. Validação: harness com mocks (8 cenários) + `node --check`.

---

## Pendente / próximos passos

1. ✅ **Comparativo do Dashboard — confirmado pelo Junior em teste real, tudo certo.**
2. **Link de entrega por PIN — parcialmente testado.** Junior confirmou funcionando; falta
   testar **PIN errado** e **instalar como PWA a partir do link**.
3. **Upload de planilha real — confirmado OK pelo Junior.** Ainda falta testar: bloqueio de
   remoção de produto com pedido vinculado, aviso de código reaproveitado, e o selo "fora da
   tabela" em Produtos/Embalagens.
4. ✅ **Catálogo público esconde produto "fora da tabela" — decisão do Junior, implementada.**
   Commit `40e4124` na `main`: mesmo padrão já usado pro produto esgotado (só some se o
   carrinho do cliente não tiver nada dele, pra nunca sumir algo que ele já estava editando).
5. ✅ **Artefato publicado atualizado** com importação por planilha (implementada), gap de
   integridade produto↔pedido, link de entrega por PIN e sobra/compra confirmada.
   `https://claude.ai/code/artifact/3cae4755-c3cf-4998-8c37-5e4fb05f2325`
6. **Gap de offline-first do Sistema 2 — ainda não testado.** Simular modo avião no meio do
   checkout do catálogo e da confirmação de entrega, confirmar que o banner aparece, desativar
   modo avião e conferir que a ação chega sozinha sem duplicar — não foi possível testar isso
   neste ambiente (sem credenciais Supabase).
7. ~~Próximas partes do fluxo de campo~~ — **item confuso, substituído**: isso só estava
   perguntando "como os outros coordenadores fecham e enviam o consolidado pra Korin", e essa
   pergunta já está respondida pelo que já existe — encerramento por unidade + export
   consolidado (itens 9 e 10). Não é uma pendência de verdade, só ficou uma nota solta do
   levantamento de campo original. Removido da lista.
8. ✅ **Tela de gestão de clientes — implementada e mesclada na `main`** (ver seção dedicada
   acima). Escopo confirmado pelo Junior: editar, cadastrar/excluir manualmente, exportar
   planilha. **Ainda não testada por ele** — testar buscar, editar um cadastro existente,
   cadastrar manualmente, excluir (confirmar que não afeta pedido já feito) e exportar.
9. **Encerramento por unidade — ainda não testado.** Fechar uma unidade e confirmar que bloqueia
   pedido novo nos 3 caminhos (catálogo, manual, colado) sem travar pedido/entrega já existente;
   testar reabrir.
10. **Export consolidado — testado só no desktop, OK.** Falta testar no mobile.
11. **Renomear/excluir unidade — ainda não testado.**
12. **Estoque real + PDV numa feira/culto real — PDV parece OK pro Junior, estoque real ainda não
   testado.** Falta especificamente: conferir que "restam N" desconta certo no PDV (isso o
   Junior já validou), e testar a sobra "dobrada" na aba Produtos/Embalagens com um período que
   já tenha compra confirmada do mês anterior (isso ainda não).
13. ~~Logo nova em produção~~ — **obsoleto, confirmado pelo Junior.** Falava da logo oficial da
   Korin, substituída pelo rebrand (ver item 15). Removido da lista.
14. ✅ **Página inicial em produção — confirmado pelo Junior, tudo certo.**
15. **Rebrand "Clube Unido" — testado em desktop, OK pro Junior.** Falta testar em dispositivo
   real: ícone atualizando sozinho pra quem já tem o PWA instalado (versão do cache subiu de
   propósito pra isso), instalar do zero num Android e num iPhone, preview de compartilhamento
   no WhatsApp, e uma notificação push de verdade.
16. ✅ **Asaas — Pix e ciclo completo validados em produção (01/10/2026).** Ver seção "Asaas em
   produção (01/10/2026)". (Substitui os itens 16 e 17 antigos, que eram do sandbox.)
17. **Asaas — boleto dentro da tela ainda sem teste real** e aviso à Camile antes de 10/10 (ver
   pendências na seção acima).
18. **Apresentação pra Korin (`/apresentacao-korin.html`) — corrigida e testada com toque real
   via CDP nesta sessão, mas ainda não confirmada pelo Junior num celular de verdade** depois do
   último fix de rolagem mobile.
19. **Entrega em Domicílio — só proposta comercial e plano técnico, nada implementado.** Decisão
   de seguir ou não é do Junior; ver seção dedicada acima pro escopo já fechado (preço, regra de
   bairro/distância, o que entra no R$499).
20. **Portal pra Korin — só ideia registrada, nada implementado.** Se o Junior quiser seguir, a
   Fase 1 (painel de leitura com pedido consolidado da rede) é o ponto de partida recomendado —
   ver seção dedicada acima.
21. ✅ **Dedicante de unidade — links de catálogo e entrega por PIN — implementado, mesclado na
   `main`.** Ver seção dedicada abaixo ("Dedicante de unidade: planilha pra Korin + links de
   catálogo/entrega"). **Ainda não testado por ninguém em uso real.**
22. ✅ **Endereço das 15 unidades do Grupo Campo Grande/Costa Verde — completo.** Junior mandou os
   links/endereços que a busca não tinha achado, incluindo JC Frade por último. Todas as 15
   unidades têm nome + endereço cadastrados agora.
23. ✅ **Importação de planilha própria + custo em cascata — testada em produção pelo Junior, 2
   bugs reais encontrados e corrigidos.** (1) Modal ilegível em desktop (só tinha estilo mobile) —
   corrigido, mesmo padrão de modal centralizado com largura limitada já usado no de senha do
   dedicante, fontes e campo de custo maiores. (2) "Erro de conflict" ao salvar — a planilha real
   tem 2 produtos diferentes com o mesmo código por engano de quem montou (confirmado: código
   41042 duplicado no arquivo real) — batia direto no upsert em lote do Supabase ("ON CONFLICT ...
   cannot affect row a second time"), erro de banco cru sem contexto nenhum pra quem usa. Agora
   detecta duplicidade antes de salvar, destaca em vermelho e trava o Salvar com mensagem clara.
   Commit `165726e` (branch `fix/import-planilha-ux-conflito`), mesclado na `main`. **Ainda não
   confirmado pelo Junior se os 2 fixes resolveram de vez** — precisa testar de novo com a mesma
   planilha (apagando um dos 2 produtos duplicados primeiro, já que o sistema não decide sozinho
   qual dos dois está certo).
24. **Gerar senha nova pro dedicante (botão "🔑 Nova senha") — mesclado, sem teste real ainda.**
   Validado só com `npx vite build` + harness Playwright descartável (visual). Falta clicar de
   verdade num dos 13 acessos reais, confirmar que a senha antiga para de funcionar e a nova
   funciona.
25. **"Trocar minha senha" self-service — mesclado, sem teste real ainda.** Mesma validação que o
   item 24 (só build + visual). Falta testar de verdade: senha atual errada bloqueia corretamente,
   senha nova funciona pra logar de novo, e confirmar que isso não desloga a pessoa sem querer
   (o `signInWithPassword` de confirmação reautentica o mesmo usuário — não devia remontar o app,
   já que `AuthGate` ignora evento de auth do mesmo usuário, mas vale confirmar ao vivo).
26. ✅ **Tela de cadastro de foto em `/gestor` (aba "📷 Fotos") — testada em produção pelo Junior,
   funcionando.** Achou 1 bug real (índice parcial quebrava o `ON CONFLICT` por código),
   corrigido na hora — depois confirmou tudo certo ponta a ponta (login, upload, casamento por
   código).

---

## Nota operacional sobre sessões múltiplas

O acesso de escrita ao GitHub do Sistema 1 e do Sistema 2 fica em sessões Claude Code separadas
(cada uma criada com um repositório diferente como fonte). Usar duas sessões ao mesmo tempo pra
coordenar merges de produção (relay de patch entre sessões, confirmações duplicadas) se mostrou
improdutivo. Recomendação: trabalhar cada sistema direto na sessão que já tem acesso de escrita
ao repo correspondente, trazendo este arquivo como contexto inicial quando for preciso retomar em
outra sessão.
