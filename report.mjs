const svg = '<svg aria-hidden="true" class="lucide lucide-thumbs-up" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88" /> <path d="M7 10v12" /> </svg>';

export const grades = {
  'Genial': ['!!', '#13ac84', 'Genial'],
  'Grande lance': ['!', '#388cea', 'Grande lance'],
  'Melhor lance': ['★', '#7eb34b', 'Melhor lance'],
  'Excelente': [svg, '#49a468', 'Ótimo'],
  'Bom': ['✓', '#629e90', 'Bom'],
  'Lance de livro': ['<svg aria-hidden="true" class="lucide lucide-book-open" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M12 5v16" /> <path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z" /> </svg>', '#907860', 'Teoria'],
  'Imprecisão': ['!?', '#d6a326', 'Imprecisão'],
  'Erro': ['?', '#eb802e', 'Erro'],
  'Chance perdida': ['×', '#c75856', 'Chance perdida'],
  'Erro grave': ['??', '#e6474c', 'Capivarada']
};

export function icon(label) {
  const [symbol, color] = grades[label] || ['', ''];
  return `<i class="gem" style="background-color: ${color}">${symbol}</i>`;
}

export function compare(a, b) {
  return Object.keys(grades).map(key => {
    const [symbol, color, title] = grades[key];
    const countA = a.counts[key] || 0;
    const countB = b.counts[key] || 0;
    const disabled = countA === 0 && countB === 0;
    return `<button class="category" data-label="${key}" ${disabled ? 'disabled' : ''}>
      <b>${countA}</b><span>${icon(key)} ${title}</span><b>${countB}</b>
    </button>`;
  }).join('');
}
