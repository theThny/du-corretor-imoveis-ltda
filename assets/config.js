/* Configuração do Supabase — Du Corretor Imóveis Ltda
   ----------------------------------------------------
   Preencha os dois valores abaixo depois de criar o projeto gratuito
   no Supabase (passo a passo no README.md):

   1. SUPABASE_URL: no painel do Supabase, em Settings → API,
      copie a "Project URL" (ex.: https://abcdefgh.supabase.co).
   2. SUPABASE_ANON_KEY: na mesma tela, copie a chave "anon public".

   A chave anon é pública por natureza: ela só permite o que as regras
   de segurança (RLS) liberarem — leitura dos imóveis publicados e,
   para quem estiver logado como administrador, edição do catálogo.

   NUNCA cole aqui a chave "service_role": ela ignora toda a segurança
   e não pode ir para o site de jeito nenhum.

   Enquanto os valores estiverem vazios, o site usa o catálogo de
   reserva (assets/imoveis.json) e o painel mostra que falta configurar. */
window.DU_CONFIG = {
  SUPABASE_URL: "https://otlkgsgvnhqhwjjkzpsr.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_c7q23Y3gJKyolFN0X_aJnQ_T3MzRXVW"
};
