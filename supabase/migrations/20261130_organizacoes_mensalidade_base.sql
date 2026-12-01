-- Mensalidade base (1ª unidade) por organização. Unidade extra continua R$ 9,90.
-- Organizações que já existiam em 30/11/2026 ficam com R$ 49,90 (preço antigo);
-- toda organização nova nasce com R$ 69,90 (default).
-- Só o servidor/gestor escreve (não há política de UPDATE pra clientes).
-- (Já aplicada em produção via Supabase MCP em 30/11/2026 — migração `organizacoes_mensalidade_base`.)
alter table public.organizacoes
  add column if not exists mensalidade_base numeric(10,2) not null default 49.90
  check (mensalidade_base >= 0);
alter table public.organizacoes alter column mensalidade_base set default 69.90;
