/**
 * LATINA — Acervo Cultural
 * Configurações compartilhadas da API Fake (JSON Server) e do Cloudinary.
 */

(function (global) {
  'use strict';

  const API_BASE_URL = 'http://localhost:3001';
  const GUTENDEX_API_URL = 'https://gutendex.com/books/';
  const OPEN_LIBRARY_API_URL = 'https://openlibrary.org/search.json';

  const CLOUDINARY = {
    CLOUD_NAME: 'mlofl8qo',
    UPLOAD_PRESET: 'vinicius',
    UPLOAD_URL: 'https://api.cloudinary.com/v1_1/mlofl8qo/image/upload'
  };

  const CATEGORY_LABELS = {
    livro: 'LITERATURA',
    filme: 'FILME / CINEMA',
    musica: 'MÚSICA / PAISAGEM SONORA',
    lugar: 'LUGAR / ARQUITETURA',
    'artes-visuais': 'ARTES VISUAIS & FOTOGRAFIA',
    poema: 'POESIA & ENSAIO',
    outro: 'FORMATO CULTURAL'
  };

  function isCloudinaryUrl(url) {
    return typeof url === 'string' && url.includes('res.cloudinary.com') && url.includes('/upload/');
  }

  /**
   * Injeta transformações de otimização/recorte na URL de entrega do Cloudinary.
   */
  function buildCloudinaryUrl(url, transformations) {
    if (!isCloudinaryUrl(url) || !transformations) return url;
    return url.replace('/upload/', `/upload/${transformations}/`);
  }

  /**
   * Gera atributo srcset responsivo (ID 10) usando transformações adaptativas do Cloudinary.
   */
  function buildCloudinarySrcSet(url, widths = [400, 800, 1200]) {
    if (!isCloudinaryUrl(url)) return '';
    return widths
      .map((width) => {
        const transformed = buildCloudinaryUrl(
          url,
          `f_auto,q_auto,c_fill,ar_16:9,w_${width}`
        );
        return `${transformed} ${width}w`;
      })
      .join(', ');
  }

  /**
   * Gera URL de download direto via flag fl_attachment do Cloudinary.
   */
  function buildCloudinaryDownloadUrl(url, title) {
    if (!isCloudinaryUrl(url)) return url;
    const sanitized = (title || 'obra_latina')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);

    const attachmentFlag = sanitized ? `fl_attachment:${sanitized}` : 'fl_attachment';
    return buildCloudinaryUrl(url, attachmentFlag);
  }

  /**
   * Envia uma imagem diretamente do navegador para o Cloudinary usando Unsigned Upload Preset.
   */
  async function uploadImageToCloudinary(file) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY.UPLOAD_PRESET);

    let response;
    try {
      response = await fetch(CLOUDINARY.UPLOAD_URL, {
        method: 'POST',
        body: formData
      });
    } catch (networkErr) {
      throw new Error(
        'Não foi possível conectar ao Cloudinary. Verifique sua conexão com a internet.'
      );
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.secure_url) {
      const details = data && data.error && data.error.message ? ` (${data.error.message})` : '';
      throw new Error(
        `Falha ao enviar a imagem para o Cloudinary${details}. Verifique se o preset "${CLOUDINARY.UPLOAD_PRESET}" está configurado como Unsigned.`
      );
    }

    return {
      url: data.secure_url,
      publicId: data.public_id || null
    };
  }

  function isLocalEnvironment() {
    const hostname = global.location && global.location.hostname ? global.location.hostname : '';
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '';
  }

  global.LATINA_CONFIG = {
    API_BASE_URL,
    GUTENDEX_API_URL,
    OPEN_LIBRARY_API_URL,
    CLOUDINARY,
    CATEGORY_LABELS,
    isLocalEnvironment,
    isCloudinaryUrl,
    buildCloudinaryUrl,
    buildCloudinarySrcSet,
    buildCloudinaryDownloadUrl,
    uploadImageToCloudinary
  };
})(window);
