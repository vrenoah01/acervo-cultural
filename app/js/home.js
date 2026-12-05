/**
 * LATINA — Acervo Cultural
 * Script da Página Inicial (app/index.html)
 *
 * Contempla:
 * - ID 24: Consumo assíncrono da API pública Gutendex (Project Gutenberg) com tratamento de estados e erros.
 * - US02 / US06 / US07: Catálogo literário deslogado, busca parcial com debounce, filtros de idioma e modal Bootstrap.
 */

(function () {
  'use strict';

  const api = window.LATINA_GUTENBERG_API;
  if (!api || typeof api.buscarLivrosAcervo !== 'function') return;

  const gridEl = document.getElementById('gutenberg-grid');
  const countEl = document.getElementById('gutenberg-count');
  const searchForm = document.getElementById('gutenberg-search-form');
  const searchInput = document.getElementById('gutenberg-search-input');
  const clearBtn = document.getElementById('gutenberg-clear-btn');
  const navbarSearchBtn = document.getElementById('btn-navbar-search');
  const librarySection = document.getElementById('biblioteca-publica');

  const paginationEl = document.getElementById('gutenberg-pagination');
  const prevBtn = document.getElementById('gutenberg-prev-btn');
  const nextBtn = document.getElementById('gutenberg-next-btn');
  const pageInfoEl = document.getElementById('gutenberg-page-info');
  const showMoreBtn = document.getElementById('gutenberg-show-more-btn');

  const filterChips = document.querySelectorAll('.filter-chip[data-lang]');
  const suggestionChips = document.querySelectorAll('.suggestion-chip[data-query]');

  const modalEl = document.getElementById('book-detail-modal');
  const modalTitleEl = document.getElementById('book-modal-title');
  const modalBodyEl = document.getElementById('book-modal-body');
  const modalFooterEl = document.getElementById('book-modal-footer');

  if (!gridEl) return;

  const INITIAL_VISIBLE_COUNT = 9;
  const VISIBLE_STEP = 9;
  const DEBOUNCE_MS = 400;

  const state = {
    query: '',
    languages: 'pt,es',
    page: 1,
    totalCount: 0,
    hasNext: false,
    hasPrevious: false,
    books: [],
    visibleCount: INITIAL_VISIBLE_COUNT
  };

  let debounceTimer = null;
  let bookModalInstance = null;

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function formatNumber(num) {
    try {
      return new Intl.NumberFormat('pt-BR').format(num || 0);
    } catch (err) {
      return String(num || 0);
    }
  }

  function updateClearButton() {
    if (!clearBtn || !searchInput) return;
    if (searchInput.value.trim().length > 0) {
      clearBtn.classList.remove('d-none');
    } else {
      clearBtn.classList.add('d-none');
    }
  }

  function renderLoadingSkeletons() {
    if (countEl) {
      countEl.textContent = 'CONSULTANDO ACERVO...';
    }
    if (paginationEl) {
      paginationEl.classList.add('d-none');
      paginationEl.classList.remove('d-flex');
    }

    const skeletons = Array.from({ length: 6 }, () => `
      <div class="col">
        <div class="library-skeleton-card">
          <div class="skeleton-block skeleton-cover"></div>
          <div class="p-4">
            <div class="skeleton-block skeleton-line" style="width: 38%;"></div>
            <div class="skeleton-block skeleton-line" style="width: 85%; height: 1.15rem;"></div>
            <div class="skeleton-block skeleton-line" style="width: 60%;"></div>
          </div>
        </div>
      </div>
    `).join('');

    gridEl.innerHTML = skeletons;
  }

  function renderEmptyState() {
    if (countEl) {
      countEl.textContent = '0 OBRAS ENCONTRADAS';
    }
    if (paginationEl) {
      paginationEl.classList.add('d-none');
      paginationEl.classList.remove('d-flex');
    }

    const queryNote = state.query
      ? ` para <strong>"${escapeHtml(state.query)}"</strong>`
      : '';

    gridEl.innerHTML = `
      <div class="col-12">
        <div class="library-state-box text-center">
          <span class="material-symbols-outlined fs-1 text-secondary mb-2">menu_book</span>
          <h3 class="font-headline fw-semibold fs-4 text-dark mb-2">Nenhuma obra encontrada</h3>
          <p class="text-secondary mb-3">
            Não localizamos livros em domínio público${queryNote} com o filtro de idioma selecionado.
          </p>
          <button type="button" id="gutenberg-reset-filters" class="btn btn-primary-custom text-uppercase">
            Limpar busca e filtros
          </button>
        </div>
      </div>
    `;

    const resetBtn = document.getElementById('gutenberg-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.query = '';
        state.languages = 'pt,es';
        state.page = 1;
        if (searchInput) searchInput.value = '';
        updateClearButton();
        syncActiveLanguageChip();
        carregarCatalogo();
      });
    }
  }

  function renderErrorState(message) {
    if (countEl) {
      countEl.textContent = 'FALHA NA CONSULTA';
    }
    if (paginationEl) {
      paginationEl.classList.add('d-none');
      paginationEl.classList.remove('d-flex');
    }

    gridEl.innerHTML = `
      <div class="col-12">
        <div class="library-state-box is-error text-center">
          <span class="material-symbols-outlined fs-1 mb-2">cloud_off</span>
          <p class="fw-semibold mb-2">Não foi possível carregar os livros da API Gutendex.</p>
          <p class="mb-3" style="font-size: 0.875rem;">${escapeHtml(message)}</p>
          <button type="button" id="gutenberg-retry-btn" class="btn btn-primary-custom text-uppercase">
            Tentar novamente
          </button>
        </div>
      </div>
    `;

    const retryBtn = document.getElementById('gutenberg-retry-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', carregarCatalogo);
    }
  }

  function buildCoverHtml(book) {
    if (!book.capa) {
      return `
        <div class="book-cover-fallback">
          <span class="material-symbols-outlined fs-2">auto_stories</span>
          <span class="book-cover-fallback-title">${escapeHtml(book.titulo)}</span>
        </div>
      `;
    }
    return `<img src="${escapeHtml(book.capa)}" alt="Capa de ${escapeHtml(book.titulo)}" loading="lazy" decoding="async" data-fallback-title="${escapeHtml(book.titulo)}">`;
  }

  function attachCoverFallbacks() {
    const imgs = gridEl.querySelectorAll('.book-cover-box img');
    imgs.forEach((img) => {
      img.addEventListener('error', () => {
        const container = img.parentElement;
        const title = img.getAttribute('data-fallback-title') || 'Obra literária';
        if (container) {
          container.innerHTML = `
            <div class="book-cover-fallback">
              <span class="material-symbols-outlined fs-2">auto_stories</span>
              <span class="book-cover-fallback-title">${escapeHtml(title)}</span>
            </div>
          `;
        }
      });
    });
  }

  function openBookModal(book) {
    if (!modalEl || !modalTitleEl || !modalBodyEl || !modalFooterEl) return;

    modalTitleEl.textContent = book.titulo;

    const idiomasText =
      book.idiomasLabels.length > 0 ? book.idiomasLabels.join(', ') : 'Não informado';
    const autorCompleto = book.periodoAutor
      ? `${book.autor} (${book.periodoAutor})`
      : book.autor;

    const coverBlock = book.capa
      ? `<img src="${escapeHtml(book.capa)}" alt="Capa de ${escapeHtml(book.titulo)}" class="modal-cover-img">`
      : `<div class="modal-cover-img d-flex flex-column align-items-center justify-content-center p-3 text-center text-secondary">
           <span class="material-symbols-outlined fs-1 mb-2">auto_stories</span>
           <small>Sem capa ilustrada</small>
         </div>`;

    const resumoBlock = book.resumo
      ? `<div class="mt-3">
           <h4 class="font-headline fs-6 fw-bold text-dark mb-1">Resumo editorial</h4>
           <p class="text-secondary mb-0" style="font-size: 0.9rem; line-height: 1.6;">${escapeHtml(book.resumo)}</p>
         </div>`
      : '';

    const assuntosBlock =
      book.assuntos.length > 0
        ? `<div class="mt-3">
             <h4 class="font-headline fs-6 fw-bold text-dark mb-2">Assuntos e temas</h4>
             <div class="d-flex flex-wrap gap-2">
               ${book.assuntos.map((subj) => `<span class="subject-pill">${escapeHtml(subj)}</span>`).join('')}
             </div>
           </div>`
        : '';

    const metricaLabel = book.metricaDetalheLabel || 'Downloads no Project Gutenberg';
    const metricaValor = book.metricaDetalheValor || formatNumber(book.downloads);
    const fonteLabel = book.fonteLabel || 'Project Gutenberg';

    modalBodyEl.innerHTML = `
      <div class="row g-4 align-items-start">
        <div class="col-12 col-sm-4 d-flex justify-content-center justify-content-sm-start">
          ${coverBlock}
        </div>
        <div class="col-12 col-sm-8">
          <p class="mb-2"><strong>Autoria:</strong> ${escapeHtml(autorCompleto)}</p>
          <p class="mb-2"><strong>Idioma(s):</strong> ${escapeHtml(idiomasText)}</p>
          <p class="mb-2"><strong>${escapeHtml(metricaLabel)}:</strong> ${escapeHtml(metricaValor)}</p>
          <p class="mb-0 text-secondary" style="font-size: 0.8125rem;">Fonte: ${escapeHtml(fonteLabel)} · ID #${escapeHtml(book.id)}</p>
          ${resumoBlock}
          ${assuntosBlock}
        </div>
      </div>
    `;

    const epubBtn = book.linkEpub
      ? `<a href="${escapeHtml(book.linkEpub)}" class="btn btn-outline-custom text-uppercase" target="_blank" rel="noopener noreferrer">Baixar EPUB</a>`
      : '';

    modalFooterEl.innerHTML = `
      <button type="button" class="btn btn-outline-custom text-uppercase" data-bs-dismiss="modal">Fechar</button>
      <div class="d-flex flex-wrap gap-2">
        ${epubBtn}
        <a href="${escapeHtml(book.linkLeitura)}" class="btn btn-primary-custom text-uppercase" target="_blank" rel="noopener noreferrer">
          Ler obra gratuitamente
        </a>
      </div>
    `;

    if (window.bootstrap && window.bootstrap.Modal) {
      if (!bookModalInstance) {
        bookModalInstance = new window.bootstrap.Modal(modalEl);
      }
      bookModalInstance.show();
    }
  }

  function updatePaginationControls() {
    if (!paginationEl) return;

    if (state.books.length === 0) {
      paginationEl.classList.add('d-none');
      paginationEl.classList.remove('d-flex');
      return;
    }

    paginationEl.classList.remove('d-none');
    paginationEl.classList.add('d-flex');

    if (prevBtn) prevBtn.disabled = !state.hasPrevious;
    if (nextBtn) nextBtn.disabled = !state.hasNext;
    if (pageInfoEl) pageInfoEl.textContent = `Página ${state.page}`;

    if (showMoreBtn) {
      const remaining = state.books.length - state.visibleCount;
      if (remaining > 0) {
        showMoreBtn.classList.remove('d-none');
        showMoreBtn.textContent = `Mostrar mais desta página (+${Math.min(VISIBLE_STEP, remaining)})`;
      } else {
        showMoreBtn.classList.add('d-none');
      }
    }
  }

  function renderBooksGrid() {
    if (!state.books || state.books.length === 0) {
      renderEmptyState();
      return;
    }

    if (countEl) {
      const label = state.totalCount === 1 ? 'OBRA DISPONÍVEL' : 'OBRAS DISPONÍVEIS';
      const sourceNote = state.fallbackUsed ? ' · VIA OPEN LIBRARY (FALLBACK)' : '';
      countEl.textContent = `${formatNumber(state.totalCount)} ${label}${sourceNote}`;
    }

    const slice = state.books.slice(0, state.visibleCount);

    const cardsHtml = slice
      .map((book) => {
        const langBadge =
          book.idiomasLabels.length > 0 ? book.idiomasLabels.join(' · ') : 'Domínio público';
        const metricaTexto = book.metricaTexto || `${formatNumber(book.downloads)} leituras`;

        return `
        <div class="col">
          <article class="book-card">
            <div class="book-cover-box">
              ${buildCoverHtml(book)}
            </div>
            <div class="p-4 d-flex flex-column flex-grow-1">
              <span class="book-tag">Literatura · ${escapeHtml(langBadge)}</span>
              <h3 class="book-title" title="${escapeHtml(book.titulo)}">${escapeHtml(book.titulo)}</h3>
              <p class="book-author">${escapeHtml(book.autor)}</p>
              <div class="book-meta d-flex justify-content-between align-items-center gap-2">
                <span>${escapeHtml(metricaTexto)}</span>
                <div class="d-flex align-items-center gap-3">
                  <button type="button" class="book-action-link" data-book-id="${escapeHtml(book.id)}">Detalhes</button>
                  <a href="${escapeHtml(book.linkLeitura)}" class="book-action-link" target="_blank" rel="noopener noreferrer">Ler</a>
                </div>
              </div>
            </div>
          </article>
        </div>`;
      })
      .join('');

    if (window.jQuery) {
      window.jQuery(gridEl).stop(true, true).hide().html(cardsHtml).fadeIn(220);
    } else {
      gridEl.innerHTML = cardsHtml;
    }

    attachCoverFallbacks();
    updatePaginationControls();
  }

  function syncActiveLanguageChip() {
    filterChips.forEach((chip) => {
      const isMatch = chip.getAttribute('data-lang') === state.languages;
      chip.classList.toggle('active', isMatch);
      chip.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  async function carregarCatalogo() {
    renderLoadingSkeletons();

    try {
      const result = await api.buscarLivrosAcervo({
        query: state.query,
        languages: state.languages,
        page: state.page
      });

      state.totalCount = result.count;
      state.hasNext = result.hasNext;
      state.hasPrevious = result.hasPrevious;
      state.books = result.books;
      state.fallbackUsed = Boolean(result.fallbackUsed);
      state.visibleCount = INITIAL_VISIBLE_COUNT;

      renderBooksGrid();
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return; // requisição substituída por outra mais recente
      }
      console.error('Erro ao consultar acervo público:', err);
      renderErrorState(
        err && err.message
          ? err.message
          : 'Erro inesperado ao consultar o acervo público.'
      );
    }
  }

  // Delegação de clique para abrir modal de detalhes
  gridEl.addEventListener('click', (event) => {
    const detailBtn = event.target.closest('button[data-book-id]');
    if (!detailBtn) return;
    const bookId = String(detailBtn.getAttribute('data-book-id'));
    const book = state.books.find((item) => String(item.id) === bookId);
    if (book) {
      openBookModal(book);
    }
  });

  // Botão de lupa na navbar: rola suavemente com jQuery até a biblioteca e foca o input de pesquisa
  if (navbarSearchBtn && librarySection && searchInput) {
    navbarSearchBtn.addEventListener('click', () => {
      if (window.jQuery) {
        const $ = window.jQuery;
        const targetTop = Math.max(0, $(librarySection).offset().top - 72);
        $('html, body').stop(true).animate({ scrollTop: targetTop }, 350, () => {
          $(searchInput).trigger('focus');
        });
      } else {
        librarySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => {
          searchInput.focus();
        }, 350);
      }
    });
  }

  // Busca por formulário (Enter ou clique no botão Buscar)
  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      clearTimeout(debounceTimer);
      state.query = searchInput.value.trim();
      state.page = 1;
      updateClearButton();
      carregarCatalogo();
    });

    // Busca incremental com debounce (400ms)
    searchInput.addEventListener('input', () => {
      updateClearButton();
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const nextQuery = searchInput.value.trim();
        if (nextQuery !== state.query) {
          state.query = nextQuery;
          state.page = 1;
          carregarCatalogo();
        }
      }, DEBOUNCE_MS);
    });
  }

  // Botão limpar busca
  if (clearBtn && searchInput) {
    clearBtn.addEventListener('click', () => {
      clearTimeout(debounceTimer);
      searchInput.value = '';
      state.query = '';
      state.page = 1;
      updateClearButton();
      searchInput.focus();
      carregarCatalogo();
    });
  }

  // Filtros de idioma
  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const lang = chip.getAttribute('data-lang') || 'pt,es';
      if (lang === state.languages) return;
      state.languages = lang;
      state.page = 1;
      syncActiveLanguageChip();
      carregarCatalogo();
    });
  });

  // Sugestões rápidas de autores
  suggestionChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const suggestedQuery = chip.getAttribute('data-query') || '';
      clearTimeout(debounceTimer);
      state.query = suggestedQuery;
      state.page = 1;
      if (searchInput) searchInput.value = suggestedQuery;
      updateClearButton();
      carregarCatalogo();
    });
  });

  // Paginação e "Mostrar mais desta página"
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (!state.hasPrevious || state.page <= 1) return;
      state.page -= 1;
      carregarCatalogo();
      if (librarySection) {
        librarySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (!state.hasNext) return;
      state.page += 1;
      carregarCatalogo();
      if (librarySection) {
        librarySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (showMoreBtn) {
    showMoreBtn.addEventListener('click', () => {
      state.visibleCount += VISIBLE_STEP;
      renderBooksGrid();
    });
  }

  syncActiveLanguageChip();
  updateClearButton();
  carregarCatalogo();
})();
