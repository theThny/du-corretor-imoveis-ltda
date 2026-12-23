# Du Corretor Imóveis — Entrega V2

A V2 está na branch local v2/portal-imobiliario. A [demonstração do portal](http://127.0.0.1:4173/) e o [painel de demonstração](http://127.0.0.1:4173/admin/?demo=1) usam dados sintéticos isolados. Consulte o [README](README.md) para iniciar a aplicação, configurar staging e preparar o lançamento.

## O que mudou

| Área | Entrega | Arquivos principais |
| --- | --- | --- |
| Identidade e home | Marca e retrato institucional preservados. Busca na primeira dobra, destaques, links por categoria, cidade e bairro, serviços para compradores e proprietários. Atalhos de contato sem barra fixa. | [Home](index.html), [estilos públicos](assets/site.css), [Sobre e avaliação](sobre.html), [Contato](contato.html) |
| Catálogo | Busca sem acentos, filtros combinados, ordenação, filtros ativos, contagem, carregamento progressivo e restauração pela URL. Vazio, erro e retry separados. Cards compartilhados e estados de mídia identificados. | [Catálogo](imoveis.html), [modelo](assets/catalog.js), [interações](assets/main.js), [componentes](assets/property-view.js), [estilos compartilhados](assets/property.css) |
| Anúncio | Galeria com navegação por teclado e toque, ampliação, ficha, mapa aproximado quando autorizado, compartilhamento, semelhantes e mensagens distintas para visita e informações. CTA de visita disponível apenas para imóvel publicado. | [Página de imóvel](imovel.html), [componentes](assets/property-view.js), [interações](assets/main.js) |
| Administração | Indicadores derivados, editor seccionado, campos tipados, fotos múltiplas com progresso, capa, reordenação por arraste e botões, prévia compartilhada, rascunho, publicação, arquivamento, recuperação e histórico. Bloqueio de saída acidental e de gravação sobre versão conflitante. | [Painel](admin/index.html), [lógica do painel](assets/admin.js), [estilos administrativos](assets/admin.css) |
| Supabase | Remoção do fallback público e do seed antigo do setup ativo, SQL aditivo, grants explícitos, papel administrativo, histórico alimentado pelo banco e bucket privado para novas fotos. Sessão isolada por aba com renovação coordenada. | [Cliente](assets/supabase-client.js), [esquema legado](supabase-setup.sql), [migração V2](migrations/001_portal_v2.sql), [exemplo de ambiente](.env.example) |
| SEO e performance | HTML inicial indexável, URLs por imóvel, canonical e OG por anúncio, sitemap, robots, breadcrumbs, dados da imobiliária, 301 legados, 404 para anúncios privados ou inexistentes, WebP institucional e controle de cache. | [Servidor](server.cjs), [robots estático](robots.txt), [imagem Open Graph](assets/compartilhar.jpg) |
| Validação | Verificação de sintaxe, testes de modelo, matriz SQL com papéis e testes de navegação. Capturas e medições ficam em artifacts/v2. | [Verificação](scripts/check.cjs), [modelo](tests/catalog.test.cjs), [políticas](tests/security.test.cjs), [navegador](tests/browser.cjs) |

## Resultados

- Verificação de sintaxe em 12 arquivos e 5 testes automatizados aprovados. A suíte SQL executou o esquema e a migração em Postgres embarcado, confirmando leitura e escrita de acordo com os papéis anônimo, não administrador e administrador, além do acesso ao histórico e ao bucket privado.
- Playwright verificou quatro grupos de fluxos, incluindo busca, filtros, retorno ao catálogo, galeria, links antigos, 404, catálogo vazio, retry, edição no painel, autenticação simulada, upload privado e saída. O upload foi interceptado e nenhum dado foi enviado ao Supabase real.
- Matriz de 42 capturas em 320, 375, 390, 768, 1024, 1366 e 1920 px. A inspeção geométrica não encontrou largura excedente nas telas exercitadas. O axe não apontou violações nos seis estados capturados em 390 px. Isso cobre a verificação automatizada daqueles estados.
- [Home anterior em 1366 px](../Du%20Corretor%20-%20Evidencias%20Fase%200/home-1366.jpg) e [home V2 em 1366 px](artifacts/v2/home-1366.jpg). A busca aparece no topo, os cards têm mídia com proporção uniforme e a grade de cidades fica contida na página.
- [Catálogo anterior em 390 px](../Du%20Corretor%20-%20Evidencias%20Fase%200/catalogo-390.jpg) e [catálogo V2 em 390 px](artifacts/v2/catalogo-390.jpg). A V2 reúne filtros e contagem e libera o espaço anteriormente ocupado pela barra flutuante.

### Lighthouse local

| Tela | Desempenho | Acessibilidade | Boas práticas | SEO | LCP | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Home mobile](artifacts/v2/lighthouse-home-mobile.json) | 100 | 100 | 100 | 69 | 1,2 s | 0 |
| [Anúncio desktop](artifacts/v2/lighthouse-anuncio-desktop.json) | 100 | 100 | 100 | 69 | 0,2 s | 0 |

A pontuação de SEO foi afetada pelo bloqueio intencional de indexação da demonstração. Os números vêm de uma medição de laboratório por tela com dados sintéticos e rede local. Medições de campo dependem do domínio público, dos dados reais e do ambiente de hospedagem.

## Pendências antes de publicar

- Conferir esquema, funções, grants, políticas adicionais e configuração de Auth no Supabase efetivo. Aplicar e validar a migração em staging autorizado, incluindo login, recuperação, upload e restauração de backup no provedor.
- Inventariar as URLs e os anúncios reais e confirmar os valores e fotos com a imobiliária. O retrato da home já fazia parte do site. As fotos reais dos imóveis dependem de confirmação e fornecimento pelo responsável.
- Avaliar o bucket público antigo por referência. Novas fotos V2 e rascunhos usam armazenamento privado quando configurado. Fotos legadas já públicas exigem uma transição por arquivo. Uploads privados abandonados precisam de inventário e retenção antes de limpeza.
- Definir hospedagem e domínio, configurar canonical e URLs de recuperação, testar aparelhos reais e revalidar sitemap, métricas, redirecionamentos e rollback no preview de produção.

O trabalho desta entrega foi local. Não houve push, deploy, migração em produção, alteração de DNS ou contratação de serviço.
