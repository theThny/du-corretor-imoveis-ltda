# Du Corretor Imóveis Ltda — V2

Portal imobiliário regional para Malacacheta, Água Boa e cidades vizinhas. A V2 preserva a identidade, o Supabase e o fluxo de trabalho do corretor. A [auditoria de referência](AUDIT.md) descreve o estado anterior às mudanças.

## Rodar localmente

Requer Node.js 22 ou superior. O frontend público usa HTML, CSS e JavaScript. O servidor HTTP Node usa módulos nativos e não possui dependências de produção.

    npm ci
    npm run demo

Abra [a demonstração local](http://127.0.0.1:4173/) e [o painel de demonstração](http://127.0.0.1:4173/admin/?demo=1). O modo demo só escuta no loopback e usa registros sintéticos de teste. Cadastros, fotos e alterações do painel ficam em memória até recarregar. Qualquer foto exibida nessa demonstração é identificada como ilustrativa ou indisponível.

Para um preview real, configure as variáveis de [.env.example](.env.example) em um Supabase isolado. Com um arquivo local ignorado pelo Git:

    node --env-file=.env server.cjs

Configure um runtime Node no host comercial, HTTPS no proxy, PUBLIC_ORIGIN com o domínio canônico e APP_HOST conforme o ambiente. O frontend estático continua abrindo as URLs HTML antigas e pode ler o Supabase diretamente. Para HTML por imóvel, URLs limpas, sitemap, cabeçalhos e mídia privada da V2, use o servidor Node.

## Arquitetura e dados

- O Supabase é a fonte única do catálogo. Zero anúncios exibe estado vazio. Erro ou timeout exibe nova tentativa. Os dados do catálogo antigo continuam no histórico do Git.
- O módulo [de catálogo](assets/catalog.js) compartilha filtros, status, ordenação e leitura de campos entre o navegador e o servidor. O módulo [de apresentação](assets/property-view.js) serve cards, detalhes renderizados em HTML e prévia do painel.
- Preço, área, finalidade e cômodos têm campos próprios na migração. O texto original permanece. A leitura de registros antigos só interpreta preços, áreas e contagens com formato inequívoco. Os filtros não fabricam valores para registros incompletos.
- A home usa o retrato institucional que já existia na imobiliária, com versões WebP responsivas. Fotos de estoque conhecidas são sinalizadas. A identificação de foto real depende de confirmação no painel. As imagens de anúncios são carregadas de forma progressiva, com espaço reservado e estado de indisponibilidade.
- IDs antigos seguem válidos. O servidor redireciona imovel.html?id=… para /imoveis/[id] e mantém as consultas do catálogo. Imóveis vendidos, locados e reservados ficam fora da busca de disponíveis. Rascunhos e arquivados retornam 404 no detalhe público.
- Os dados em HTML, canonical, Open Graph, breadcrumb estruturado e sitemap são gerados com base nos anúncios publicados. A raiz contém dados estruturados da imobiliária. A demonstração e o painel têm orientação de não indexação.
- O servidor entrega somente rotas e assets permitidos, sem servir arquivos de configuração local, migrations ou dados de teste. Os assets estáticos têm cache HTTP. Anúncios e fotos privadas são conferidos na origem a cada consulta. Uma migração para Next.js não é exigida para essas funcionalidades. A decisão privilegia a base instalada e mantém um caminho de evolução se a operação exigir mais recursos.

## Supabase e publicação

1. Revise o esquema, grants e políticas efetivos do Supabase. Exporte e teste a restauração de registros e arquivos em staging. O [setup histórico](supabase-setup.sql) serve como referência do esquema legado. A versão histórica que contém o seed de oito imóveis está preservada no Git.
2. Aplique [001_portal_v2.sql](migrations/001_portal_v2.sql) em staging. Ela preserva dados, permite novos status e campos opcionais, registra histórico e remove a exclusão definitiva do fluxo administrativo. Valide com papéis anônimo, autenticado sem vínculo e administrador. Compare contagens e URLs legadas antes de usar a migração em produção.
3. No servidor de staging, habilite DU_V2_SCHEMA=1 e configure a chave de API pública. Para uploads V2, configure SUPABASE_SERVICE_ROLE_KEY apenas no servidor. O navegador usa a sessão do administrador para enviar novas imagens ao bucket privado fotos-imoveis-v2. O servidor só devolve imagens referenciadas por anúncios em status público. Revise a configuração de URLs de recuperação do Auth para o domínio de staging.
4. Identifique fotos de estoque e confirme as autorizadas. O bucket público legado permanece para preservar links existentes. Fotos legadas já tornadas públicas não ganham privacidade ao arquivar um anúncio. Antes da produção, inventarie as referências e mova mídia que precise de privacidade para o bucket V2 com validação individual. Não altere a visibilidade do bucket legado de uma vez.
5. Faça a verificação de staging e aprove a publicação, incluindo domínio, redirects, canonical, sitemap, autorização, métricas e SEO. As fotos privadas ficam sem cache público. Para usar imagens externas autorizadas, mantenha HTTPS e revise os domínios permitidos pelo host.
6. Para rollback do frontend, restaure a versão anterior do servidor ou desabilite as funções V2 na configuração, mantendo o esquema aditivo. Quando existirem fotos V2, preserve o proxy de mídia e a leitura dos novos status ou valide um rollback compatível no staging. Evite uma versão que reintroduza o catálogo de reserva. Para rollback de dados, use a cópia testada e reconcilie as alterações posteriores à cópia.

O cliente Auth existente foi mantido para preservar recuperação e convites. A sessão agora fica por aba, com renovação coordenada dentro da aba. Ao implantar a V2, administradores com sessões antigas devem fazer login novamente. Nenhum segredo deve entrar em assets/config.js. A demonstração não altera o Supabase. Uploads parciais que ficaram sem vínculo exigem inventário e limpeza controlada após confirmar referências e retenção. A interface não faz deleção automática.

## Validação

    npm run check
    npm test
    npm run test:browser

O teste SQL usa Postgres embarcado, com papéis e tabelas de Auth e Storage isolados. O teste no navegador usa Chrome instalado ou Playwright Chromium e simula as respostas do Supabase para login e upload. Configure CHROME_PATH ou instale o binário com npx playwright install chromium caso necessário. As capturas e resultados locais ficam em artifacts/v2. A confirmação do provedor real depende do staging autorizado.

Para repetir o Lighthouse com a demonstração rodando:

    npx lighthouse http://127.0.0.1:4173/ --chrome-flags="--headless=new" --output=json --output-path=artifacts/v2/lighthouse-home-mobile.json

Roteiro e resultados da entrega em [ENTREGA-V2.md](ENTREGA-V2.md).
