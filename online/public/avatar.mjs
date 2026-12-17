const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_FILE_BYTES = 8 * 1024 * 1024; // 8 MB antes da compressão
const MAX_OUTPUT_BYTES = 110 * 1024; // margem abaixo do limite de 120 KB do servidor
const TARGET_SIZE = 160;

function estimateDataUrlBytes(dataUrl) {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return dataUrl.length;
  const b64 = dataUrl.slice(comma + 1);
  return Math.floor((b64.length * 3) / 4);
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:')) {
        reject(new Error('Não foi possível ler esta imagem. Use JPG, PNG ou WebP.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        resolve(img);
      };
      img.onerror = () => {
        reject(new Error('Não foi possível ler esta imagem. Use JPG, PNG ou WebP.'));
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      reject(new Error('Não foi possível ler o arquivo da imagem. Tente novamente.'));
    };
    reader.onabort = () => {
      reject(new Error('Leitura da imagem cancelada. Tente novamente.'));
    };
    reader.readAsDataURL(file);
  });
}

export async function compressAvatarFile(file) {
  if (!file) return null;

  const lowerName = String(file.name || '').toLowerCase();
  if (file.type === 'image/svg+xml' || lowerName.endsWith('.svg')) {
    throw new Error('Arquivos SVG não são permitidos. Escolha uma foto JPG, PNG ou WebP.');
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Formato não suportado. Escolha uma foto JPG, PNG ou WebP.');
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('Imagem muito grande (máximo 8 MB antes de comprimir).');
  }

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('Dimensões da imagem inválidas.');
  }

  // Recorte quadrado centralizado
  const side = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#202428';
  ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

  // Tenta WebP primeiro, depois JPEG como fallback universal (ex.: Safari antigos)
  const candidates = ['image/webp', 'image/jpeg'];
  const qualities = [0.84, 0.72, 0.6, 0.45];

  for (const mime of candidates) {
    const probe = canvas.toDataURL(mime, 0.84);
    if (!probe.startsWith(`data:${mime};base64,`)) continue;
    for (const q of qualities) {
      const out = canvas.toDataURL(mime, q);
      if (estimateDataUrlBytes(out) <= MAX_OUTPUT_BYTES) {
        return out;
      }
    }
  }

  throw new Error('Não foi possível comprimir a imagem abaixo de 120 KB. Tente outra foto.');
}

export function renderAvatarInto(containerEl, user) {
  containerEl.innerHTML = '';
  if (user && user.avatarData) {
    const img = document.createElement('img');
    img.src = user.avatarData;
    img.alt = user.displayName ? `Foto de ${user.displayName}` : 'Foto de perfil';
    containerEl.appendChild(img);
    return;
  }
  const initials = String(user?.displayName || 'R')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();
  const span = document.createElement('span');
  span.className = 'avatar-initials';
  span.textContent = initials || 'R';
  containerEl.appendChild(span);
}
