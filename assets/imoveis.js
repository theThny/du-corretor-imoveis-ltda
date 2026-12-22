/* ============================================================
   CATÁLOGO DE IMÓVEIS — Du Corretor Imóveis Ltda
   Edite esta lista para adicionar, remover ou alterar imóveis.
   - id: nome curto sem espaços (usado no link imovel.html?id=...)
   - categoria: "casas" | "lotes" | "chacaras" | "comercial"
   - preco: texto livre, ex. "R$ 850.000" ou "Consulte"
   - fotos: links das fotos. TROCAR pelas fotos reais dos imóveis
     (as atuais são fotos de estoque, só como exemplo).
   ============================================================ */
const IMOVEIS = [
  {
    id: "predio-progresso",
    titulo: "Prédio residencial",
    categoria: "casas",
    bairro: "Bairro Progresso",
    cidade: "Malacacheta/MG",
    preco: "R$ 850.000",
    resumo: "Dois apartamentos e terraço preparado para ampliar, no coração do Bairro Progresso.",
    descricao: "Prédio residencial composto por dois apartamentos, térreo e sobrado, cada um com 3 dormitórios sendo uma suíte, sala, cozinha, banheiro social, área de serviço e 2 vagas de garagem. O terraço está preparado para uma nova construção. Localização privilegiada no Bairro Progresso, em Malacacheta/MG. Analisa proposta.",
    specs: { "Dormitórios": "3 por apartamento", "Suíte": "Sim", "Vagas": "2 (carro e moto)", "Terraço": "Preparado p/ ampliar" },
    fotos: [
      "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: true
  },
  {
    id: "casa-tancredo-neves",
    titulo: "Casa de morada",
    categoria: "casas",
    bairro: "Bairro Tancredo Neves",
    cidade: "Malacacheta/MG",
    preco: "Consulte",
    resumo: "Casa para morar ou investir no Bairro Tancredo Neves.",
    descricao: "Casa de morada no Bairro Tancredo Neves, em Malacacheta/MG, ideal para quem quer morar bem ou investir com segurança. Entre em contato para conhecer os detalhes, condições e agendar uma visita.",
    specs: { "Dormitórios": "3", "Sala": "Sim", "Cozinha": "Sim", "Área externa": "Sim" },
    fotos: [
      "https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: true
  },
  {
    id: "chacaras-1700",
    titulo: "Chácaras 1.700 m²",
    categoria: "chacaras",
    bairro: "Zona rural",
    cidade: "Malacacheta/MG",
    preco: "R$ 120.000",
    resumo: "Duas chácaras de 1.700 m² cada, para morar, investir e descansar.",
    descricao: "Excelente oportunidade para quem é exigente e visionário: chácaras de 1.700 metros quadrados cada, em Malacacheta/MG, com acesso fácil e vista para a serra. Perfeitas para construir sua casa de campo ou investir.",
    specs: { "Área": "1.700 m² cada", "Quantidade": "2 chácaras", "Acesso": "Fácil", "Vista": "Para a serra" },
    fotos: [
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: true
  },
  {
    id: "casa-centro",
    titulo: "Casa no Centro",
    categoria: "casas",
    bairro: "Centro",
    cidade: "Malacacheta/MG",
    preco: "Consulte",
    resumo: "Para morar ou investir no centro de Malacacheta.",
    descricao: "Casa de morada no centro de Malacacheta/MG, perto de comércio, escola e serviços. Boa opção para moradia ou investimento. Fale conosco para mais informações e visita.",
    specs: { "Dormitórios": "2", "Sala": "Sim", "Cozinha": "Sim", "Banheiro": "Sim" },
    fotos: [
      "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: false
  },
  {
    id: "lote-santa-clara",
    titulo: "Lote no Residencial Santa Clara",
    categoria: "lotes",
    bairro: "Residencial Santa Clara",
    cidade: "Água Boa/MG",
    preco: "Consulte",
    resumo: "Loteamento totalmente regularizado, com excelente localização e infraestrutura.",
    descricao: "Lote no Residencial Santa Clara, em Água Boa/MG. Loteamento totalmente regularizado, com excelente localização e infraestrutura, escolha certa para quem busca segurança e tranquilidade para construir o futuro da família.",
    specs: { "Tipo": "Lote urbano", "Regularização": "Totalmente regularizado", "Infraestrutura": "Completa", "Cidade": "Água Boa/MG" },
    fotos: [
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: false
  },
  {
    id: "casa-progresso",
    titulo: "Casa ampla no Progresso",
    categoria: "casas",
    bairro: "Bairro Progresso",
    cidade: "Malacacheta/MG",
    preco: "Consulte",
    resumo: "Casa espaçosa para família grande, em bairro tranquilo.",
    descricao: "Casa de morada ampla no Bairro Progresso, com ambientes bem distribuídos e área externa para o dia a dia da família. Agende uma visita e conheça de perto.",
    specs: { "Dormitórios": "4", "Sala": "Sim", "Cozinha": "Sim", "Área externa": "Sim" },
    fotos: [
      "https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1600210491892-03d54c0aaf87?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: false
  },
  {
    id: "sitio-regiao",
    titulo: "Sítio na região",
    categoria: "chacaras",
    bairro: "Zona rural",
    cidade: "Malacacheta/MG",
    preco: "Consulte",
    resumo: "Área rural ampla, absorve várias atividades do campo.",
    descricao: "Área rural de aproximadamente três alqueires e meio na região de Malacacheta/MG, que absorve várias atividades como bovinocultura e agricultura. Oportunidade para quem quer produzir e investir na terra.",
    specs: { "Área": "± 3,5 alqueires", "Uso": "Pecuária e agricultura", "Cidade": "Malacacheta/MG", "Visita": "Agendada" },
    fotos: [
      "https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: false
  },
  {
    id: "ponto-comercial-centro",
    titulo: "Ponto comercial",
    categoria: "comercial",
    bairro: "Centro",
    cidade: "Malacacheta/MG",
    preco: "Consulte",
    resumo: "Imóvel residencial e comercial para morar e empreender no mesmo lugar.",
    descricao: "Imóvel residencial e comercial em Malacacheta/MG, com apartamentos e ponto comercial. Seja qual for o seu propósito no segmento imobiliário, aqui tem solução: morar, investir ou abrir seu negócio.",
    specs: { "Tipo": "Residencial/comercial", "Apartamentos": "2", "Ponto comercial": "1", "Cidade": "Malacacheta/MG" },
    fotos: [
      "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1448630360428-65456885c650?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80"
    ],
    destaque: false
  }
];
