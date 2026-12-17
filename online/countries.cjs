'use strict';

// Lista abrangente de países/nacionalidades em pt-BR com bandeiras (ISO 3166-1 alpha-2)
const COUNTRIES = [
  { code: 'BR', name: 'Brasil', flag: '🇧🇷' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹' },
  { code: 'AO', name: 'Angola', flag: '🇦🇴' },
  { code: 'MZ', name: 'Moçambique', flag: '🇲🇿' },
  { code: 'CV', name: 'Cabo Verde', flag: '🇨🇻' },
  { code: 'GW', name: 'Guiné-Bissau', flag: '🇬🇼' },
  { code: 'ST', name: 'São Tomé e Príncipe', flag: '🇸🇹' },
  { code: 'TL', name: 'Timor-Leste', flag: '🇹🇱' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷' },
  { code: 'UY', name: 'Uruguai', flag: '🇺🇾' },
  { code: 'PY', name: 'Paraguai', flag: '🇵🇾' },
  { code: 'CL', name: 'Chile', flag: '🇨🇱' },
  { code: 'CO', name: 'Colômbia', flag: '🇨🇴' },
  { code: 'PE', name: 'Peru', flag: '🇵🇪' },
  { code: 'BO', name: 'Bolívia', flag: '🇧🇴' },
  { code: 'EC', name: 'Equador', flag: '🇪🇨' },
  { code: 'VE', name: 'Venezuela', flag: '🇻🇪' },
  { code: 'MX', name: 'México', flag: '🇲🇽' },
  { code: 'CR', name: 'Costa Rica', flag: '🇨🇷' },
  { code: 'PA', name: 'Panamá', flag: '🇵🇦' },
  { code: 'CU', name: 'Cuba', flag: '🇨🇺' },
  { code: 'DO', name: 'República Dominicana', flag: '🇩🇴' },
  { code: 'GT', name: 'Guatemala', flag: '🇬🇹' },
  { code: 'HN', name: 'Honduras', flag: '🇭🇳' },
  { code: 'NI', name: 'Nicarágua', flag: '🇳🇮' },
  { code: 'SV', name: 'El Salvador', flag: '🇸🇻' },
  { code: 'US', name: 'Estados Unidos', flag: '🇺🇸' },
  { code: 'CA', name: 'Canadá', flag: '🇨🇦' },
  { code: 'GB', name: 'Reino Unido', flag: '🇬🇧' },
  { code: 'IE', name: 'Irlanda', flag: '🇮🇪' },
  { code: 'ES', name: 'Espanha', flag: '🇪🇸' },
  { code: 'FR', name: 'França', flag: '🇫🇷' },
  { code: 'DE', name: 'Alemanha', flag: '🇩🇪' },
  { code: 'IT', name: 'Itália', flag: '🇮🇹' },
  { code: 'NL', name: 'Países Baixos', flag: '🇳🇱' },
  { code: 'BE', name: 'Bélgica', flag: '🇧🇪' },
  { code: 'CH', name: 'Suíça', flag: '🇨🇭' },
  { code: 'AT', name: 'Áustria', flag: '🇦🇹' },
  { code: 'SE', name: 'Suécia', flag: '🇸🇪' },
  { code: 'NO', name: 'Noruega', flag: '🇳🇴' },
  { code: 'DK', name: 'Dinamarca', flag: '🇩🇰' },
  { code: 'FI', name: 'Finlândia', flag: '🇫🇮' },
  { code: 'IS', name: 'Islândia', flag: '🇮🇸' },
  { code: 'PL', name: 'Polônia', flag: '🇵🇱' },
  { code: 'CZ', name: 'Tchéquia', flag: '🇨🇿' },
  { code: 'SK', name: 'Eslováquia', flag: '🇸🇰' },
  { code: 'HU', name: 'Hungria', flag: '🇭🇺' },
  { code: 'RO', name: 'Romênia', flag: '🇷🇴' },
  { code: 'BG', name: 'Bulgária', flag: '🇧🇬' },
  { code: 'GR', name: 'Grécia', flag: '🇬🇷' },
  { code: 'HR', name: 'Croácia', flag: '🇭🇷' },
  { code: 'RS', name: 'Sérvia', flag: '🇷🇸' },
  { code: 'SI', name: 'Eslovênia', flag: '🇸🇮' },
  { code: 'UA', name: 'Ucrânia', flag: '🇺🇦' },
  { code: 'RU', name: 'Rússia', flag: '🇷🇺' },
  { code: 'TR', name: 'Turquia', flag: '🇹🇷' },
  { code: 'AM', name: 'Armênia', flag: '🇦🇲' },
  { code: 'AZ', name: 'Azerbaijão', flag: '🇦🇿' },
  { code: 'GE', name: 'Geórgia', flag: '🇬🇪' },
  { code: 'KZ', name: 'Cazaquistão', flag: '🇰🇿' },
  { code: 'UZ', name: 'Uzbequistão', flag: '🇺🇿' },
  { code: 'IL', name: 'Israel', flag: '🇮🇱' },
  { code: 'AE', name: 'Emirados Árabes Unidos', flag: '🇦🇪' },
  { code: 'SA', name: 'Arábia Saudita', flag: '🇸🇦' },
  { code: 'EG', name: 'Egito', flag: '🇪🇬' },
  { code: 'MA', name: 'Marrocos', flag: '🇲🇦' },
  { code: 'NG', name: 'Nigéria', flag: '🇳🇬' },
  { code: 'ZA', name: 'África do Sul', flag: '🇿🇦' },
  { code: 'KE', name: 'Quênia', flag: '🇰🇪' },
  { code: 'IN', name: 'Índia', flag: '🇮🇳' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'JP', name: 'Japão', flag: '🇯🇵' },
  { code: 'KR', name: 'Coreia do Sul', flag: '🇰🇷' },
  { code: 'VN', name: 'Vietnã', flag: '🇻🇳' },
  { code: 'PH', name: 'Filipinas', flag: '🇵🇭' },
  { code: 'ID', name: 'Indonésia', flag: '🇮🇩' },
  { code: 'TH', name: 'Tailândia', flag: '🇹🇭' },
  { code: 'MY', name: 'Malásia', flag: '🇲🇾' },
  { code: 'SG', name: 'Singapura', flag: '🇸🇬' },
  { code: 'AU', name: 'Austrália', flag: '🇦🇺' },
  { code: 'NZ', name: 'Nova Zelândia', flag: '🇳🇿' },
];

const COUNTRY_MAP = new Map(COUNTRIES.map((c) => [c.code, c]));

function normalizeCountryCode(code) {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

function isValidCountryCode(code) {
  return COUNTRY_MAP.has(normalizeCountryCode(code));
}

function getCountry(code) {
  return COUNTRY_MAP.get(normalizeCountryCode(code)) || null;
}

module.exports = {
  COUNTRIES,
  normalizeCountryCode,
  isValidCountryCode,
  getCountry,
};
