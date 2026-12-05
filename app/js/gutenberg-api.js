/**
 * LATINA — Acervo Cultural
 * Serviço de integração com a API pública gratuita Gutendex (Project Gutenberg),
 * com fallback automático e transparente para a Open Library API caso a Gutendex
 * esteja temporariamente fora do ar ou com lentidão.
 *
 * Contempla:
 * - ID 24: Requisições assíncronas para API pública real, exibição dos dados e tratamento de erros.
 * - US02 / US06 / US07: Catálogo deslogado, busca parcial por título/autor e filtragem por idioma.
 */

(function (global) {
  'use strict';

  const config = global.LATINA_CONFIG || {};
  const GUTENDEX_BASE_URL = config.GUTENDEX_API_URL || 'https://gutendex.com/books/';
  const OPEN_LIBRARY_BASE_URL = config.OPEN_LIBRARY_API_URL || 'https://openlibrary.org/search.json';

  const CACHE_PREFIX = 'latina_acervo_api_v2_';
  const GUTENDEX_DOWN_KEY = 'latina_gutendex_down_until';
  const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
  const GUTENDEX_DOWN_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutos
  const GUTENDEX_TIMEOUT_MS = 4500; // 4.5s para failover rápido
  const FALLBACK_TIMEOUT_MS = 10000; // 10s para Open Library
  const OPEN_LIBRARY_PAGE_SIZE = 18;

  const LANGUAGE_LABELS = {
    pt: 'Português',
    por: 'Português',
    es: 'Espanhol',
    spa: 'Espanhol',
    en: 'Inglês',
    eng: 'Inglês',
    fr: 'Francês',
    fre: 'Francês',
    it: 'Italiano',
    ita: 'Italiano',
    de: 'Alemão',
    ger: 'Alemão',
    la: 'Latim',
    lat: 'Latim'
  };

  let activeController = null;

  function formatNumber(num) {
    try {
      return new Intl.NumberFormat('pt-BR').format(num || 0);
    } catch (err) {
      return String(num || 0);
    }
  }

  function formatAuthorName(rawName) {
    if (!rawName || typeof rawName !== 'string') return 'Autor desconhecido';
    const parts = rawName.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length === 2) {
      return `${parts[1]} ${parts[0]}`;
    }
    return rawName.trim();
  }

  function formatAuthorsList(authors) {
    if (!Array.isArray(authors) || authors.length === 0) {
      return 'Autor desconhecido';
    }
    return authors
      .slice(0, 2)
      .map((author) => formatAuthorName(typeof author === 'string' ? author : author.name))
      .join(' & ');
  }

  function formatAuthorLifeSpan(authors) {
    if (!Array.isArray(authors) || authors.length === 0) return '';
    const first = authors[0];
    if (!first || typeof first !== 'object') return '';
    if (first.birth_year && first.death_year) {
      return `${first.birth_year}–${first.death_year}`;
    }
    if (first.birth_year) {
      return `n. ${first.birth_year}`;
    }
    return '';
  }

  function pickReadLink(formats, bookId) {
    if (formats && typeof formats === 'object') {
      const preferredKeys = [
        'text/html; charset=utf-8',
        'text/html',
        'text/plain; charset=utf-8',
        'text/plain',
        'application/epub+zip'
      ];
      for (const key of preferredKeys) {
        if (formats[key]) return formats[key];
      }
      const htmlEntry = Object.entries(formats).find(([mime]) => mime.startsWith('text/html'));
      if (htmlEntry) return htmlEntry[1];
    }
    return `https://www.gutenberg.org/ebooks/${bookId}`;
  }

  function normalizeGutendexBook(book) {
    const formats = book.formats || {};
    const languages = Array.isArray(book.languages) ? book.languages : [];
    const subjects = Array.isArray(book.subjects)
      ? book.subjects.map((s) => s.replace(/\s*--\s*/g, ' · ')).slice(0, 6)
      : [];
    const summaries = Array.isArray(book.summaries) ? book.summaries : [];
    const downloads = typeof book.download_count === 'number' ? book.download_count : 0;

    return {
      id: String(book.id),
      fonte: 'gutendex',
      fonteLabel: 'Project Gutenberg (Gutendex)',
      titulo: book.title || 'Obra sem título',
      autor: formatAuthorsList(book.authors),
      periodoAutor: formatAuthorLifeSpan(book.authors),
      anoPublicacao: null,
      idiomasCodigos: languages,
      idiomasLabels: languages.map((code) => LANGUAGE_LABELS[code] || code.toUpperCase()),
      assuntos: subjects,
      estantes: Array.isArray(book.bookshelves) ? book.bookshelves.slice(0, 4) : [],
      resumo: summaries[0] || '',
      capa: formats['image/jpeg'] || null,
      linkLeitura: pickReadLink(formats, book.id),
      linkEpub: formats['application/epub+zip'] || null,
      downloads,
      metricaTexto: `${formatNumber(downloads)} leituras`,
      metricaDetalheLabel: 'Downloads no Project Gutenberg',
      metricaDetalheValor: formatNumber(downloads)
    };
  }

  function normalizeOpenLibraryBook(doc) {
    const rawKey = doc.key || '';
    const cleanId = rawKey.replace('/works/', '') || String(Math.random()).slice(2);
    const languages = Array.isArray(doc.language) ? doc.language : [];

    // Prioriza idiomas relevantes (pt/es) no rótulo para evitar listas enormes de traduções
    const preferredLangs = languages.filter((code) => code === 'por' || code === 'spa');
    const displayLangs = (preferredLangs.length > 0 ? preferredLangs : languages.slice(0, 2)).map(
      (code) => LANGUAGE_LABELS[code] || code.toUpperCase()
    );
    const uniqueDisplayLangs = [...new Set(displayLangs)];

    const gutenbergIds = Array.isArray(doc.id_project_gutenberg) ? doc.id_project_gutenberg : [];
    const iaIds = Array.isArray(doc.ia) ? doc.ia : [];
    const linkLeitura =
      gutenbergIds.length > 0
        ? `https://www.gutenberg.org/ebooks/${gutenbergIds[0]}`
        : iaIds.length > 0
          ? `https://archive.org/details/${iaIds[0]}`
          : `https://openlibrary.org${rawKey}`;

    const editionCount = typeof doc.edition_count === 'number' ? doc.edition_count : 1;
    const subjects = Array.isArray(doc.subject) ? doc.subject.slice(0, 6) : [];
    const coverUrl = doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : null;

    return {
      id: cleanId,
      fonte: 'openlibrary',
      fonteLabel: gutenbergIds.length > 0 ? 'Project Gutenberg via Open Library' : 'Open Library',
      titulo: doc.title || 'Obra sem título',
      autor: formatAuthorsList(doc.author_name),
      periodoAutor: doc.first_publish_year ? `1ª ed. ${doc.first_publish_year}` : '',
      anoPublicacao: doc.first_publish_year || null,
      idiomasCodigos: languages,
      idiomasLabels: uniqueDisplayLangs,
      assuntos: subjects,
      estantes: [],
      resumo: doc.first_publish_year
        ? `Obra catalogada no acervo aberto Open Library, com primeira publicação registrada em ${doc.first_publish_year} e ${formatNumber(editionCount)} edição(ões).`
        : '',
      capa: coverUrl,
      linkLeitura,
      linkEpub: null,
      downloads: editionCount,
      metricaTexto: `${formatNumber(editionCount)} ${editionCount === 1 ? 'edição' : 'edições'}`,
      metricaDetalheLabel: 'Edições catalogadas na Open Library',
      metricaDetalheValor: formatNumber(editionCount)
    };
  }

  function readCache(cacheKey) {
    try {
      const raw = sessionStorage.getItem(CACHE_PREFIX + cacheKey);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry || !entry.timestamp || Date.now() - entry.timestamp > CACHE_TTL_MS) {
        sessionStorage.removeItem(CACHE_PREFIX + cacheKey);
        return null;
      }
      return entry.payload;
    } catch (err) {
      return null;
    }
  }

  function writeCache(cacheKey, payload) {
    try {
      sessionStorage.setItem(
        CACHE_PREFIX + cacheKey,
        JSON.stringify({ timestamp: Date.now(), payload })
      );
    } catch (err) {
      // ignora caso sessionStorage esteja cheio
    }
  }

  function isGutendexInCooldown() {
    try {
      const until = Number(sessionStorage.getItem(GUTENDEX_DOWN_KEY) || 0);
      return until > Date.now();
    } catch (err) {
      return false;
    }
  }

  function markGutendexDown() {
    try {
      sessionStorage.setItem(GUTENDEX_DOWN_KEY, String(Date.now() + GUTENDEX_DOWN_COOLDOWN_MS));
    } catch (err) {
      // ignora
    }
  }

  function clearGutendexCooldown() {
    try {
      sessionStorage.removeItem(GUTENDEX_DOWN_KEY);
    } catch (err) {
      // ignora
    }
  }

  async function fetchJsonWithTimeout(url, timeoutMs, parentSignal) {
    const localController = new AbortController();
    let timedOut = false;

    const onParentAbort = () => localController.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        localController.abort();
      } else {
        parentSignal.addEventListener('abort', onParentAbort, { once: true });
      }
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      localController.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: localController.signal
      });

      if (!response.ok) {
        throw new Error(`Erro HTTP ${response.status} ao consultar ${url}`);
      }

      return await response.json();
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (timedOut && (!parentSignal || !parentSignal.aborted)) {
          const timeoutError = new Error('Tempo limite excedido ao consultar a API.');
          timeoutError.isTimeout = true;
          throw timeoutError;
        }
        throw err;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    }
  }

  async function consultarGutendex({ query, languages, page, signal }) {
    const params = new URLSearchParams();
    if (languages && languages !== 'all') {
      params.set('languages', languages);
    }
    if (query) {
      params.set('search', query);
    }
    if (page > 1) {
      params.set('page', String(page));
    }

    const qs = params.toString();
    const requestUrl = qs ? `${GUTENDEX_BASE_URL}?${qs}` : GUTENDEX_BASE_URL;
    const data = await fetchJsonWithTimeout(requestUrl, GUTENDEX_TIMEOUT_MS, signal);
    const results = Array.isArray(data.results) ? data.results.map(normalizeGutendexBook) : [];

    clearGutendexCooldown();
    return {
      source: 'gutendex',
      fallbackUsed: false,
      count: typeof data.count === 'number' ? data.count : results.length,
      page,
      hasNext: Boolean(data.next),
      hasPrevious: Boolean(data.previous),
      books: results
    };
  }

  function buildOpenLibraryQuery(query, languages) {
    const clauses = [];

    if (query) {
      clauses.push(query);
    } else {
      clauses.push('subject:"Latin American literature"');
    }

    if (languages === 'pt') {
      clauses.push('language:por');
    } else if (languages === 'es') {
      clauses.push('language:spa');
    } else if (languages === 'pt,es') {
      clauses.push('language:(por OR spa)');
    }

    return clauses.join(' ');
  }

  async function consultarOpenLibrary({ query, languages, page, signal }) {
    const params = new URLSearchParams();
    params.set('q', buildOpenLibraryQuery(query, languages));
    params.set(
      'fields',
      'key,title,author_name,first_publish_year,language,cover_i,edition_count,subject,ia,id_project_gutenberg'
    );
    params.set('page', String(page));
    params.set('limit', String(OPEN_LIBRARY_PAGE_SIZE));

    const requestUrl = `${OPEN_LIBRARY_BASE_URL}?${params.toString()}`;
    const data = await fetchJsonWithTimeout(requestUrl, FALLBACK_TIMEOUT_MS, signal);
    const docs = Array.isArray(data.docs) ? data.docs.map(normalizeOpenLibraryBook) : [];
    const totalCount = typeof data.numFound === 'number' ? data.numFound : docs.length;

    return {
      source: 'openlibrary',
      fallbackUsed: true,
      count: totalCount,
      page,
      hasNext: page * OPEN_LIBRARY_PAGE_SIZE < totalCount,
      hasPrevious: page > 1,
      books: docs
    };
  }

  /**
   * Consulta prioritariamente a API Gutendex; caso esteja indisponível ou demore além do limite,
   * realiza fallback automático para a Open Library API mantendo o catálogo funcional.
   */
  async function buscarLivrosAcervo({ query = '', languages = 'pt,es', page = 1 } = {}) {
    const cleanQuery = typeof query === 'string' ? query.trim() : '';
    const cleanLanguages = typeof languages === 'string' ? languages.trim() : '';
    const safePage = Number.isInteger(page) && page > 0 ? page : 1;

    const cacheKey = `${cleanLanguages || 'all'}__${cleanQuery.toLowerCase()}__p${safePage}`;
    const cached = readCache(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true };
    }

    if (activeController) {
      activeController.abort();
    }

    const controller = new AbortController();
    activeController = controller;

    try {
      let payload;

      if (!isGutendexInCooldown()) {
        try {
          payload = await consultarGutendex({
            query: cleanQuery,
            languages: cleanLanguages,
            page: safePage,
            signal: controller.signal
          });
        } catch (gutendexErr) {
          if (gutendexErr && gutendexErr.name === 'AbortError' && controller.signal.aborted) {
            throw gutendexErr;
          }
          console.warn('Gutendex indisponível no momento; acionando fallback Open Library:', gutendexErr);
          markGutendexDown();
          payload = await consultarOpenLibrary({
            query: cleanQuery,
            languages: cleanLanguages,
            page: safePage,
            signal: controller.signal
          });
        }
      } else {
        payload = await consultarOpenLibrary({
          query: cleanQuery,
          languages: cleanLanguages,
          page: safePage,
          signal: controller.signal
        });
      }

      writeCache(cacheKey, payload);
      return { ...payload, fromCache: false };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw err;
      }

      if (err && err.isTimeout) {
        throw new Error(
          'As APIs públicas do acervo demoraram para responder. Verifique sua conexão e tente novamente.'
        );
      }

      if (err instanceof TypeError) {
        throw new Error(
          'Não foi possível conectar às APIs públicas (Gutendex / Open Library). Verifique sua conexão com a internet.'
        );
      }

      throw err;
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
    }
  }

  global.LATINA_GUTENBERG_API = {
    buscarLivrosAcervo,
    formatAuthorName,
    normalizeBook: normalizeGutendexBook,
    normalizeOpenLibraryBook
  };
})(window);
