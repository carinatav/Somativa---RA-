// Cenário desta versão. Cada passo aponta para uma peça (nó do .glb).
export const THEMES = {
  servicos: {
    area: 'Serviços',
    titulo: 'Instalação de Ar-Condicionado Split',
    subtitulo: 'Guia de campo para técnicos instaladores',
    modelo: 'models/servicos.glb',
    cor: '#0ea5e9',
    contexto: 'Técnicos de climatização seguem a instalação na parede do cliente com setas e alertas sobrepostos, o que padroniza o serviço.',
    passos: [
      { titulo: 'Segurança antes de começar', texto: 'Desligue o disjuntor do circuito e use cinto e óculos de proteção.', alerta: { nivel: 'perigo', texto: 'Trabalho acima de 2 m exige EPI contra queda (NR-35).' } },
      { peca: 'suporte', rotulo: 'Suporte da evaporadora', titulo: 'Fixe o suporte na parede', texto: 'Marque o nível, fure e fixe o suporte com buchas e parafusos.', de: [0, 0, 0.15], alerta: { nivel: 'atencao', texto: 'Use detector de fiação antes de furar a parede.' } },
      { peca: 'evaporadora', rotulo: 'Unidade evaporadora', titulo: 'Encaixe a evaporadora', texto: 'Pendure a unidade interna no suporte e trave a parte inferior.', de: [0, 0.05, 0.18] },
      { peca: 'tubulacao', rotulo: 'Tubulação de cobre', titulo: 'Conecte a tubulação de cobre', texto: 'Faça os flanges e conecte as linhas de sucção e de líquido com torquímetro.', de: [0.15, 0, 0.1], alerta: { nivel: 'atencao', texto: 'Não dobre o cobre com as mãos: use o curvador de tubos.' } },
      { peca: 'dreno', rotulo: 'Mangueira de dreno', titulo: 'Instale o dreno', texto: 'Passe a mangueira de dreno com caimento contínuo para fora.', de: [-0.12, 0, 0.1], alerta: { nivel: 'info', texto: 'Inclinação mínima de 2% evita gotejamento dentro do ambiente.' } },
      { peca: 'condensadora', rotulo: 'Unidade condensadora', titulo: 'Posicione a condensadora', texto: 'Instale a unidade externa sobre a base, com 30 cm livres atrás.', de: [0.15, 0.12, 0.1] },
      { titulo: 'Vácuo e teste', texto: 'Faça vácuo até 500 mícrons, abra as válvulas e meça a temperatura de saída do ar.', alerta: { nivel: 'perigo', texto: 'O gás refrigerante só pode ser manuseado por profissional habilitado.' } }
    ]
  }
};
