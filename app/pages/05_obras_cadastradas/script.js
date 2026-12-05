/**
 * LATINA — Acervo Cultural
 * Script da Página 05: Área de Membros (Obras Cadastradas)
 *
 * Contempla:
 * - ID 10: Otimização de imagens com parâmetros adaptativos do Cloudinary (f_auto, q_auto, srcset).
 * - ID 14: Leitura de sessão do membro no Web Storage (sessionStorage e localStorage).
 * - ID 23: Requisição assíncrona (GET) para a API fake (JSON Server -> app/db.json) para renderizar os cards dinamicamente.
 */

(function () {
  'use strict';

  const config = window.LATINA_CONFIG || {};
  const API_BASE_URL = config.API_BASE_URL || 'http://localhost:3001';
  const CATEGORY_LABELS = config.CATEGORY_LABELS || {};

  const STORAGE_KEYS = {
    CURRENT_USER: 'latina_usuario_atual'
  };

  const welcomeHeading = document.getElementById('welcome-heading');
  const obrasCount = document.getElementById('obras-count');
  const obrasGrid = document.getElementById('obras-grid');

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text || '';
    return div.innerHTML;
  }

  function loadCurrentUser() {
    try {
      const rawUser =
        sessionStorage.getItem(STORAGE_KEYS.CURRENT_USER) ||
        localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (rawUser && welcomeHeading) {
        const user = JSON.parse(rawUser);
        if (user && user.nome) {
          const firstName = user.nome.split(' ')[0];
          welcomeHeading.textContent = `Bem-vinda(o) ao Arquivo, ${firstName}.`;
        }
      }
    } catch (err) {
      console.error('Erro ao ler usuário do Web Storage:', err);
    }
  }

  function renderLoadingState() {
    if (obrasCount) {
      obrasCount.textContent = 'CARREGANDO REGISTROS...';
    }
    if (!obrasGrid) return;
    obrasGrid.innerHTML = `
      <div class="col-12">
        <div class="obras-state-box text-center">
          <p class="mb-0 text-secondary">Buscando obras cadastradas no acervo...</p>
        </div>
      </div>
    `;
  }

  function renderEmptyState() {
    if (obrasCount) {
      obrasCount.textContent = '0 REGISTROS SELECIONADOS';
    }
    if (!obrasGrid) return;
    obrasGrid.innerHTML = `
      <div class="col-12">
        <div class="obras-state-box text-center">
          <span class="material-symbols-outlined fs-1 text-secondary mb-2">photo_library</span>
          <h3 class="font-headline fw-semibold fs-4 text-dark mb-2">Nenhuma obra cadastrada ainda</h3>
          <p class="text-secondary mb-3">
            Clique em <strong>Publicar Nova Obra</strong> acima para enviar a primeira criação ao acervo.
          </p>
          <a href="../04_cadastro_obra/index.html" class="btn-publicar text-uppercase">
            PUBLICAR PRIMEIRA OBRA
          </a>
        </div>
      </div>
    `;
  }

  function renderErrorState(message) {
    if (obrasCount) {
      obrasCount.textContent = 'SERVIDOR INDISPONÍVEL';
    }
    if (!obrasGrid) return;
    obrasGrid.innerHTML = `
      <div class="col-12">
        <div class="obras-state-box is-error text-center">
          <p class="fw-semibold mb-2">Não foi possível carregar as obras do JSON Server.</p>
          <p class="mb-3" style="font-size: 0.875rem;">${escapeHtml(message)}</p>
          <button type="button" id="btn-retry-obras" class="btn-publicar text-uppercase">
            TENTAR NOVAMENTE
          </button>
        </div>
      </div>
    `;

    const retryBtn = document.getElementById('btn-retry-obras');
    if (retryBtn) {
      retryBtn.addEventListener('click', carregarObras);
    }
  }

  function buildCoverMarkup(obra) {
    if (!obra.imagem_capa) {
      return '<span>SEM CAPA</span>';
    }

    const rawUrl = obra.imagem_capa;
    const isCloudinary =
      typeof config.isCloudinaryUrl === 'function' && config.isCloudinaryUrl(rawUrl);

    const src = isCloudinary
      ? config.buildCloudinaryUrl(rawUrl, 'f_auto,q_auto,c_fill,ar_16:9,w_800')
      : rawUrl;
    const srcSet = isCloudinary ? config.buildCloudinarySrcSet(rawUrl, [400, 800, 1200]) : '';
    const srcSetAttr = srcSet
      ? ` srcset="${escapeHtml(srcSet)}" sizes="(max-width: 767px) 100vw, 33vw"`
      : '';

    return `<img src="${escapeHtml(src)}"${srcSetAttr} alt="${escapeHtml(obra.titulo)}" loading="lazy" decoding="async">`;
  }

  function buildDownloadMarkup(obra) {
    if (!obra.imagem_capa) return '';

    const isCloudinary =
      typeof config.isCloudinaryUrl === 'function' && config.isCloudinaryUrl(obra.imagem_capa);
    const downloadUrl = isCloudinary
      ? config.buildCloudinaryDownloadUrl(obra.imagem_capa, obra.titulo)
      : obra.imagem_capa;

    return `
      <a href="${escapeHtml(downloadUrl)}" class="btn-download-cover" target="_blank" rel="noopener noreferrer" download>
        <span class="material-symbols-outlined" style="font-size: 1rem;">download</span>
        <span>Baixar capa</span>
      </a>
    `;
  }

  function attachImageFallbacks() {
    if (!obrasGrid) return;
    const images = obrasGrid.querySelectorAll('.obra-placeholder img');
    images.forEach((img) => {
      img.addEventListener('error', () => {
        const placeholder = img.parentElement;
        if (placeholder) {
          placeholder.innerHTML = '<span>CAPA INDISPONÍVEL</span>';
        }
      });
    });
  }

  function renderObras(obras) {
    if (!obrasGrid) return;

    if (!Array.isArray(obras) || obras.length === 0) {
      renderEmptyState();
      return;
    }

    // Exibe as obras mais recentes primeiro
    const ordenadas = [...obras].sort((a, b) => {
      const dateA = a.criadoEm ? new Date(a.criadoEm).getTime() : 0;
      const dateB = b.criadoEm ? new Date(b.criadoEm).getTime() : 0;
      return dateB - dateA;
    });

    if (obrasCount) {
      const label = ordenadas.length === 1 ? 'REGISTRO SELECIONADO' : 'REGISTROS SELECIONADOS';
      obrasCount.textContent = `${ordenadas.length} ${label}`;
    }

    obrasGrid.innerHTML = ordenadas
      .map((obra) => {
        const categoryKey = (obra.categoria || 'outro').replace(/[^a-z0-9-]/gi, '');
        const categoryLabel =
          obra.categoriaLabel || CATEGORY_LABELS[obra.categoria] || 'ACERVO CULTURAL';
        const authorLabel = obra.autor ? `Por ${obra.autor}` : 'Acervo LATINA';
        const downloadMarkup = buildDownloadMarkup(obra);

        return `
        <div class="col">
          <article class="card h-100 obra-card shadow-none">
            <div class="obra-placeholder">
              ${buildCoverMarkup(obra)}
            </div>
            <div class="card-body p-4 d-flex flex-column justify-content-between">
              <div>
                <span class="tag-category tag-${escapeHtml(categoryKey)}">${escapeHtml(categoryLabel)}</span>
                <h3 class="card-title-custom">${escapeHtml(obra.titulo)}</h3>
                <p class="card-text-custom">
                  ${escapeHtml(obra.descricao)}
                </p>
              </div>
              <div class="card-meta-footer d-flex justify-content-between align-items-center gap-2 flex-wrap">
                <span>${escapeHtml(authorLabel)}</span>
                <div class="d-flex align-items-center gap-3">
                  ${downloadMarkup}
                  <button type="button" class="btn-excluir-obra" data-delete-id="${escapeHtml(obra.id)}" data-delete-title="${escapeHtml(obra.titulo)}" aria-label="Excluir obra ${escapeHtml(obra.titulo)}">
                    <span class="material-symbols-outlined" style="font-size: 1rem;">delete</span>
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>`;
      })
      .join('');

    attachImageFallbacks();
  }

  function lerObrasFallbackLocal() {
    try {
      const raw = localStorage.getItem('latina_obras_fallback');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function lerObrasExcluidasLocal() {
    try {
      const raw = localStorage.getItem('latina_obras_excluidas');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch (err) {
      return [];
    }
  }

  function excluirObraFallbackLocal(obraId) {
    const idStr = String(obraId);
    const obrasLocais = lerObrasFallbackLocal().filter((obra) => String(obra.id) !== idStr);
    localStorage.setItem('latina_obras_fallback', JSON.stringify(obrasLocais));

    const excluidas = lerObrasExcluidasLocal();
    if (!excluidas.includes(idStr)) {
      excluidas.push(idStr);
      localStorage.setItem('latina_obras_excluidas', JSON.stringify(excluidas));
    }
  }

  async function excluirObra(obraId, titulo, buttonEl) {
    if (!obraId) return;

    const confirmado = window.confirm(`Deseja realmente excluir a obra "${titulo || 'selecionada'}"?`);
    if (!confirmado) return;

    const isLocal =
      typeof config.isLocalEnvironment === 'function' ? config.isLocalEnvironment() : true;

    if (buttonEl) {
      buttonEl.disabled = true;
    }

    try {
      if (!isLocal) {
        excluirObraFallbackLocal(obraId);
        await carregarObras();
        return;
      }

      const response = await fetch(`${API_BASE_URL}/obras/${encodeURIComponent(obraId)}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        throw new Error(`Servidor respondeu com status HTTP ${response.status}.`);
      }

      await carregarObras();
    } catch (err) {
      console.error('Erro ao excluir obra:', err);
      window.alert(
        isLocal
          ? `Não foi possível excluir a obra. Verifique se o JSON Server está ativo com "npm run api" (${API_BASE_URL}/obras).`
          : 'Não foi possível excluir a obra neste momento. Tente novamente.'
      );
      if (buttonEl) {
        buttonEl.disabled = false;
      }
    }
  }

  async function carregarObrasEstaticas() {
    const response = await fetch('../../db.json');
    if (!response.ok) {
      throw new Error(`Não foi possível carregar o arquivo db.json (HTTP ${response.status}).`);
    }
    const db = await response.json();
    const obrasDb = Array.isArray(db && db.obras) ? db.obras : [];
    const obrasLocais = lerObrasFallbackLocal();
    const excluidas = new Set(lerObrasExcluidasLocal());
    const mapa = new Map();
    [...obrasLocais, ...obrasDb].forEach((obra) => {
      if (obra && obra.id && !excluidas.has(String(obra.id)) && !mapa.has(obra.id)) {
        mapa.set(obra.id, obra);
      }
    });
    return Array.from(mapa.values());
  }

  async function carregarObras() {
    renderLoadingState();

    const isLocal =
      typeof config.isLocalEnvironment === 'function' ? config.isLocalEnvironment() : true;

    try {
      if (!isLocal) {
        const obras = await carregarObrasEstaticas();
        renderObras(obras);
        return;
      }

      const response = await fetch(`${API_BASE_URL}/obras`);
      if (!response.ok) {
        throw new Error(`Servidor respondeu com status HTTP ${response.status}.`);
      }

      const obras = await response.json();
      renderObras(obras);
    } catch (err) {
      console.error('Erro ao buscar obras:', err);
      renderErrorState(
        isLocal
          ? `Verifique se o servidor fake está ativo com "npm run api" (${API_BASE_URL}/obras).`
          : 'Não foi possível carregar o arquivo db.json publicado no GitHub Pages.'
      );
    }
  }

  if (obrasGrid) {
    obrasGrid.addEventListener('click', (event) => {
      const deleteBtn = event.target.closest('button[data-delete-id]');
      if (!deleteBtn) return;
      const obraId = deleteBtn.getAttribute('data-delete-id');
      const titulo = deleteBtn.getAttribute('data-delete-title') || '';
      excluirObra(obraId, titulo, deleteBtn);
    });
  }

  loadCurrentUser();
  carregarObras();
})();
