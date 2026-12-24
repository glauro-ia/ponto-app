// Ilustrações do app, em SVG. As cores vêm do estilo.css, nos modos claro e escuro.
const angulos = h => { const [a, b] = h.split(':').map(Number); return [(a % 12) * 30 + b / 2, b * 6]; };

// Casa com um relógio na fachada, marcando a hora recebida. De noite, lua e janela acesa.
export function casa(hora) {
  const [h, m] = angulos(hora), noite = +hora.slice(0, 2) >= 18 || +hora.slice(0, 2) < 5;
  return `<svg class="casa ${noite ? 'noite' : ''}" viewBox="0 0 200 150" aria-hidden="true">
    ${noite ? '<path class="astro" d="M34 14a17 17 0 1 0 17 25A15 15 0 0 1 34 14z"/>' : '<circle class="astro" cx="33" cy="31" r="16"/>'}
    <path class="chao" d="M0 134Q50 116 104 126T200 122V150H0z"/>
    <path class="tronco" d="M27 108h7v24h-7z"/><circle class="copa" cx="30" cy="93" r="21"/><circle class="copa2" cx="24" cy="87" r="11"/>
    <path class="chamine" d="M151 34h15v32h-15z"/><path class="parede" d="M66 68h106v66H66z"/><path class="sombra" d="M66 68h106v8H66z"/>
    <path class="telhado" d="M54 72 119 14l65 58q2 6-5 6H59q-7 0-5-6z"/>
    <path class="porta" d="M78 134v-31a11 11 0 0 1 22 0v31z"/><circle class="macaneta" cx="95" cy="119" r="2"/>
    <rect class="janela" x="138" y="98" width="24" height="22" rx="3"/><path class="grade" d="M150 98v22M138 109h24"/>
    <circle class="aro" cx="119" cy="60" r="25"/><circle class="mostrador" cx="119" cy="60" r="20"/>
    <path class="marcas" d="M119 43v3M119 74v3M102 60h3M133 60h3"/>
    <path class="ponteiro" id="ph" d="M119 60V50" transform="rotate(${h} 119 60)"/><path class="ponteiro fino" id="pm" d="M119 60V45" transform="rotate(${m} 119 60)"/><circle class="eixo" cx="119" cy="60" r="2.4"/>
  </svg>`;
}
export function moverPonteiros(hora) {
  angulos(hora).forEach((a, i) => document.getElementById(['ph', 'pm'][i])?.setAttribute('transform', `rotate(${a} 119 60)`));
}

const traco = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
// Um ícone por batida: entrar pela porta, talheres, voltar e sair pela porta.
export const ICONES = [
  traco('M13 4h6v16h-6M4 12h10M10 8l4 4-4 4'),
  traco('M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-3 0-3-11 0-11z'),
  traco('M9 8 4 12l5 4M4 12h10a5 5 0 0 0 5-5V5'),
  traco('M11 4H5v16h6M10 12h10M16 8l4 4-4 4'),
];
export const FEITO = traco('M5 12.5 10 17 19 7');
export const TOQUE = traco('M12 7v5l3 2M12 3a9 9 0 1 0 9 9M16 5.5l1.8 1.8L21.5 3.5');
