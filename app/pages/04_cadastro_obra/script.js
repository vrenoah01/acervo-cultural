/**
 * LATINA — Acervo Cultural
 * Script da Página 04: Cadastro de Obras
 *
 * Contempla:
 * - ID 11: Validação HTML5 nativa (Constraint Validation API, required, minlength, maxlength, accept, mensagens de erro/sucesso).
 * - ID 12: Expressões Regulares (REGEX) para validação customizada de título editorial, extensão de arquivo (.jpg, .jpeg, .png) e tipo MIME.
 * - ID 13: Coleta do elemento de seleção <select id="obra-category">.
 * - ID 14: Leitura e escrita no Web Storage (sessionStorage para rascunho automático do formulário e leitura do usuário ativo).
 * - ID 22: Requisição assíncrona (POST) para a API fake (JSON Server -> app/db.json) + upload de capa no Cloudinary.
 */

(function () {
  'use strict';

  const config = window.LATINA_CONFIG || {};
  const API_BASE_URL = config.API_BASE_URL || 'http://localhost:3001';
  const CATEGORY_LABELS = config.CATEGORY_LABELS || {
    livro: 'LITERATURA',
    filme: 'FILME / CINEMA',
    musica: 'MÚSICA / PAISAGEM SONORA',
    lugar: 'LUGAR / ARQUITETURA',
    'artes-visuais': 'ARTES VISUAIS & FOTOGRAFIA',
    poema: 'POESIA & ENSAIO',
    outro: 'FORMATO CULTURAL'
  };

  const STORAGE_KEYS = {
    CURRENT_USER: 'latina_usuario_atual',
    DRAFT_OBRA: 'latina_rascunho_obra'
  };

  // ID 12: Expressões Regulares (REGEX) para validação customizada
  const REGEX_OBRA = {
    title: /^[A-Za-zÀ-ÖØ-öø-ÿ0-9\s.,;:!?"'()\-–—&]{3,120}$/,
    fileExtension: /\.(jpe?g|png)$/i,
    fileMime: /^image\/(jpeg|png)$/i
  };

  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

  const form = document.getElementById('form-cadastro-obra');
  if (!form) return;

  const titleInput = document.getElementById('obra-title');
  const categorySelect = document.getElementById('obra-category');
  const descriptionInput = document.getElementById('obra-description');
  const fileInput = document.getElementById('obra-file');
  const uploadZone = document.getElementById('upload-zone');
  const uploadPreview = document.getElementById('upload-preview');
  const uploadIcon = document.getElementById('upload-icon');
  const uploadMainText = document.getElementById('upload-main-text');
  const descCounter = document.getElementById('desc-counter');
  const submitButton = document.getElementById('btn-submit-obra') || form.querySelector('button[type="submit"]');

  const titleError = document.getElementById('title-error');
  const categoryError = document.getElementById('category-error');
  const descriptionError = document.getElementById('description-error');
  const fileError = document.getElementById('file-error');
  const fileSuccess = document.getElementById('file-success');
  const feedbackBox = document.getElementById('obra-form-feedback');

  const DEFAULT_UPLOAD_TEXT = 'Clique ou arraste para enviar a imagem de capa';
  const DEFAULT_SUBMIT_TEXT = submitButton ? submitButton.textContent.trim() : 'Publicar Obra no Acervo';

  let selectedFile = null;
  let previewObjectUrl = null;

  function saveDraft() {
    const draft = {
      title: titleInput.value,
      category: categorySelect.value,
      description: descriptionInput.value
    };
    sessionStorage.setItem(STORAGE_KEYS.DRAFT_OBRA, JSON.stringify(draft));
  }

  function restoreDraft() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS.DRAFT_OBRA);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft.title) titleInput.value = draft.title;
      if (draft.category) categorySelect.value = draft.category;
      if (draft.description) {
        descriptionInput.value = draft.description;
        updateDescriptionCounter();
      }
    } catch (err) {
      console.error('Erro ao restaurar rascunho da obra:', err);
    }
  }

  function updateDescriptionCounter() {
    if (!descCounter || !descriptionInput) return;
    const len = descriptionInput.value.length;
    descCounter.textContent = `${len} / 1000 caracteres (mín. 20)`;
  }

  function showFormFeedback(message, type) {
    if (!feedbackBox) return;
    if (window.jQuery) {
      window.jQuery(feedbackBox)
        .stop(true, true)
        .hide()
        .text(message)
        .removeClass('d-none feedback-error feedback-success')
        .addClass(type === 'success' ? 'feedback-success' : 'feedback-error')
        .fadeIn(200);
      return;
    }
    feedbackBox.textContent = message;
    feedbackBox.classList.remove('d-none', 'feedback-error', 'feedback-success');
    feedbackBox.classList.add(type === 'success' ? 'feedback-success' : 'feedback-error');
  }

  function setSubmittingState(isSubmitting, label) {
    if (!submitButton) return;
    submitButton.disabled = isSubmitting;
    submitButton.textContent = isSubmitting ? label : DEFAULT_SUBMIT_TEXT;
  }

  function clearPreview() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    if (uploadPreview) {
      uploadPreview.src = '';
      uploadPreview.classList.add('d-none');
    }
    if (uploadIcon) {
      uploadIcon.classList.remove('d-none');
    }
    if (uploadMainText) {
      uploadMainText.textContent = DEFAULT_UPLOAD_TEXT;
    }
  }

  function showPreview(file) {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    previewObjectUrl = URL.createObjectURL(file);
    if (uploadPreview) {
      if (window.jQuery) {
        window.jQuery(uploadPreview)
          .stop(true, true)
          .hide()
          .attr('src', previewObjectUrl)
          .removeClass('d-none')
          .fadeIn(220);
      } else {
        uploadPreview.src = previewObjectUrl;
        uploadPreview.classList.remove('d-none');
      }
    }
    if (uploadIcon) {
      uploadIcon.classList.add('d-none');
    }
    if (uploadMainText) {
      uploadMainText.textContent = file.name;
    }
  }

  function validateTitle() {
    const value = titleInput.value.trim();
    titleInput.setCustomValidity('');
    let error = '';

    if (titleInput.validity.valueMissing || value === '') {
      error = 'O título da obra é obrigatório.';
    } else if (titleInput.validity.tooShort || value.length < 3) {
      error = `O título deve ter pelo menos 3 caracteres (atual: ${value.length}).`;
    } else if (titleInput.validity.tooLong || value.length > 120) {
      error = 'O título não pode ultrapassar 120 caracteres.';
    } else if (!REGEX_OBRA.title.test(value)) {
      error = 'O título contém caracteres inválidos.';
    }

    if (error) {
      titleInput.setCustomValidity(error);
      if (titleError) titleError.textContent = error;
      titleInput.classList.add('is-invalid');
      titleInput.classList.remove('is-valid');
      return false;
    }

    titleInput.classList.remove('is-invalid');
    titleInput.classList.add('is-valid');
    return true;
  }

  function validateCategory() {
    categorySelect.setCustomValidity('');
    if (categorySelect.validity.valueMissing || !categorySelect.value) {
      const error = 'Selecione uma categoria cultural para a obra.';
      categorySelect.setCustomValidity(error);
      if (categoryError) categoryError.textContent = error;
      categorySelect.classList.add('is-invalid');
      categorySelect.classList.remove('is-valid');
      return false;
    }

    categorySelect.classList.remove('is-invalid');
    categorySelect.classList.add('is-valid');
    return true;
  }

  function validateDescription() {
    const value = descriptionInput.value.trim();
    descriptionInput.setCustomValidity('');
    let error = '';

    if (descriptionInput.validity.valueMissing || value === '') {
      error = 'A descrição da obra é obrigatória.';
    } else if (descriptionInput.validity.tooShort || value.length < 20) {
      error = `A descrição deve ter no mínimo 20 caracteres (atual: ${value.length}).`;
    } else if (descriptionInput.validity.tooLong || value.length > 1000) {
      error = 'A descrição não pode exceder 1000 caracteres.';
    }

    if (error) {
      descriptionInput.setCustomValidity(error);
      if (descriptionError) descriptionError.textContent = error;
      descriptionInput.classList.add('is-invalid');
      descriptionInput.classList.remove('is-valid');
      return false;
    }

    descriptionInput.classList.remove('is-invalid');
    descriptionInput.classList.add('is-valid');
    return true;
  }

  function validateFile(droppedFile) {
    const file = droppedFile || (fileInput && fileInput.files && fileInput.files[0]) || selectedFile;

    if (!file) {
      fileInput.setCustomValidity('');
      if (uploadZone) uploadZone.classList.remove('is-invalid', 'is-valid');
      if (fileError) fileError.classList.add('d-none');
      if (fileSuccess) fileSuccess.classList.add('d-none');
      selectedFile = null;
      clearPreview();
      return true;
    }

    let error = '';

    if (!REGEX_OBRA.fileExtension.test(file.name) || !REGEX_OBRA.fileMime.test(file.type)) {
      error = 'Formato de imagem inválido. Utilize apenas arquivos .PNG, .JPG ou .JPEG.';
    } else if (file.size > MAX_FILE_SIZE_BYTES) {
      error = 'O arquivo selecionado excede o limite máximo de 5MB.';
    }

    if (error) {
      fileInput.setCustomValidity(error);
      if (fileError) {
        fileError.textContent = error;
        fileError.classList.remove('d-none');
      }
      if (fileSuccess) fileSuccess.classList.add('d-none');
      if (uploadZone) {
        uploadZone.classList.add('is-invalid');
        uploadZone.classList.remove('is-valid');
      }
      selectedFile = null;
      clearPreview();
      return false;
    }

    selectedFile = file;
    fileInput.setCustomValidity('');
    if (fileError) fileError.classList.add('d-none');
    if (fileSuccess) {
      fileSuccess.textContent = `Imagem pronta para envio ao Cloudinary: ${file.name}`;
      fileSuccess.classList.remove('d-none');
    }
    if (uploadZone) {
      uploadZone.classList.remove('is-invalid');
      uploadZone.classList.add('is-valid');
    }
    showPreview(file);

    return true;
  }

  function getCurrentUserInfo() {
    let autorNome = 'Membro da Comunidade';
    let artistaId = null;

    try {
      const rawUser =
        sessionStorage.getItem(STORAGE_KEYS.CURRENT_USER) ||
        localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (rawUser) {
        const user = JSON.parse(rawUser);
        if (user && user.nome) autorNome = user.nome;
        if (user && user.id) artistaId = user.id;
      }
    } catch (err) {
      // ignora erro de parse
    }

    return { autorNome, artistaId };
  }

  function salvarObraFallbackLocal(novaObra) {
    try {
      const raw = localStorage.getItem('latina_obras_fallback');
      const lista = raw ? JSON.parse(raw) : [];
      const atualizada = Array.isArray(lista) ? lista : [];
      atualizada.unshift(novaObra);
      localStorage.setItem('latina_obras_fallback', JSON.stringify(atualizada));
    } catch (err) {
      console.error('Erro ao salvar obra no armazenamento local de fallback:', err);
    }
    return novaObra;
  }

  async function salvarObraApi(novaObra) {
    const isLocal =
      typeof config.isLocalEnvironment === 'function' ? config.isLocalEnvironment() : true;

    if (!isLocal) {
      return salvarObraFallbackLocal(novaObra);
    }

    let response;
    try {
      response = await fetch(`${API_BASE_URL}/obras`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(novaObra)
      });
    } catch (networkErr) {
      throw new Error(
        `Não foi possível conectar ao JSON Server em ${API_BASE_URL}. Execute "npm run api" no terminal e tente novamente.`
      );
    }

    if (!response.ok) {
      throw new Error(`Erro ao salvar obra no servidor fake (HTTP ${response.status}).`);
    }

    return response.json();
  }

  titleInput.addEventListener('input', () => {
    if (titleInput.classList.contains('is-invalid') || titleInput.classList.contains('is-valid')) {
      validateTitle();
    }
    saveDraft();
  });
  titleInput.addEventListener('blur', validateTitle);

  categorySelect.addEventListener('change', () => {
    validateCategory();
    saveDraft();
  });
  categorySelect.addEventListener('blur', validateCategory);

  descriptionInput.addEventListener('input', () => {
    updateDescriptionCounter();
    if (
      descriptionInput.classList.contains('is-invalid') ||
      descriptionInput.classList.contains('is-valid')
    ) {
      validateDescription();
    }
    saveDraft();
  });
  descriptionInput.addEventListener('blur', validateDescription);

  if (fileInput) {
    fileInput.addEventListener('change', () => {
      selectedFile = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
      validateFile();
    });
  }

  if (uploadZone) {
    ['dragenter', 'dragover'].forEach((eventName) => {
      uploadZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        event.stopPropagation();
        uploadZone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      uploadZone.addEventListener(eventName, (event) => {
        event.preventDefault();
        event.stopPropagation();
        uploadZone.classList.remove('drag-over');
      });
    });

    uploadZone.addEventListener('drop', (event) => {
      const files = event.dataTransfer && event.dataTransfer.files;
      if (files && files.length > 0) {
        validateFile(files[0]);
      }
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const isTitleValid = validateTitle();
    const isCategoryValid = validateCategory();
    const isDescValid = validateDescription();
    const isFileValid = validateFile();

    if (!isTitleValid || !isCategoryValid || !isDescValid || !isFileValid || !form.checkValidity()) {
      showFormFeedback(
        'Verifique os campos obrigatórios destacados antes de publicar a obra.',
        'error'
      );
      const firstInvalid = form.querySelector('.is-invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    let redirected = false;

    try {
      let imagemCapaUrl = null;
      let imagemPublicId = null;

      if (selectedFile) {
        setSubmittingState(true, 'Enviando imagem para o Cloudinary...');
        const uploadResult = await config.uploadImageToCloudinary(selectedFile);
        imagemCapaUrl = uploadResult.url;
        imagemPublicId = uploadResult.publicId;
      }

      setSubmittingState(true, 'Salvando obra no acervo...');

      const { autorNome, artistaId } = getCurrentUserInfo();
      const catValue = categorySelect.value;

      const novaObra = {
        id: 'obr_' + Date.now(),
        titulo: titleInput.value.trim(),
        categoria: catValue,
        categoriaLabel: CATEGORY_LABELS[catValue] || 'ACERVO CULTURAL',
        descricao: descriptionInput.value.trim(),
        imagem_capa: imagemCapaUrl,
        imagem_public_id: imagemPublicId,
        artista_id: artistaId,
        autor: autorNome,
        criadoEm: new Date().toISOString()
      };

      await salvarObraApi(novaObra);

      sessionStorage.removeItem(STORAGE_KEYS.DRAFT_OBRA);
      showFormFeedback(
        `Obra "${novaObra.titulo}" publicada com sucesso no acervo! Redirecionando...`,
        'success'
      );

      redirected = true;
      setTimeout(() => {
        window.location.href = '../05_obras_cadastradas/index.html';
      }, 900);
    } catch (err) {
      console.error('Erro ao publicar obra:', err);
      showFormFeedback(
        err && err.message ? err.message : 'Ocorreu um erro ao publicar a obra. Tente novamente.',
        'error'
      );
    } finally {
      if (!redirected) {
        setSubmittingState(false);
      }
    }
  });

  restoreDraft();
})();
