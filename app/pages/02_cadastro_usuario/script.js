/**
 * LATINA — Acervo Cultural
 * Script da Página 02: Cadastro de Usuário
 *
 * Contempla:
 * - ID 11: Validação HTML5 nativa (Constraint Validation API) com mensagens de erro/sucesso.
 * - ID 12: Expressões Regulares (REGEX) para nome, telefone, e-mail, data de nascimento e senha.
 * - ID 13: Coleta de elemento de seleção (radio account_type).
 * - ID 14: Leitura e escrita no Web Storage (localStorage e sessionStorage).
 * - ID 20: Uso de jQuery para manipulação do DOM, eventos, alternância de senha e animações.
 * - ID 21: Integração e configuração do jQuery Mask Plugin para máscara dinâmica de telefone brasileiro (fixo 10 dígitos / celular 11 dígitos).
 */

$(function () {
    'use strict';

    const $form = $('form').first();
    if (!$form.length) return;

    const STORAGE_KEYS = {
        USERS: 'latina_usuarios',
        CURRENT_USER: 'latina_usuario_atual',
        DRAFT_USER: 'latina_rascunho_usuario'
    };

    const $campos = $form.find('.editorial-input');
    const $phone = $('#phone');
    const $password = $('#password');
    const $togglePassword = $('#toggle-password');
    const $feedbackGlobal = $('#form-feedback');

    // ID 21: Configuração do jQuery Mask Plugin com máscara dinâmica (10 ou 11 dígitos)
    const comportamentoMascaraTelefone = function (val) {
        return val.replace(/\D/g, '').length === 11
            ? '(00) 00000-0000'
            : '(00) 0000-00009';
    };

    const opcoesMascaraTelefone = {
        onKeyPress: function (val, e, field, options) {
            field.mask(comportamentoMascaraTelefone.apply({}, arguments), options);
        },
        clearIfNotMatch: false
    };

    if ($phone.length && typeof $.fn.mask === 'function') {
        $phone.mask(comportamentoMascaraTelefone, opcoesMascaraTelefone);
    }

    // ID 20: Interatividade com jQuery — alternar visibilidade da senha
    if ($togglePassword.length && $password.length) {
        $togglePassword.on('click', function () {
            const isPassword = $password.attr('type') === 'password';
            $password.attr('type', isPassword ? 'text' : 'password');
            const $icon = $(this).find('.material-symbols-outlined');
            const $label = $(this).find('span').last();
            $icon.text(isPassword ? 'visibility_off' : 'visibility');
            $label.text(isPassword ? 'Ocultar' : 'Mostrar');
        });
    }

    // ID 12: Expressões Regulares (REGEX) para validação customizada (nome, telefone, e-mail, data e senha)
    const expressoesRegulares = {
        username: /^[A-Za-zÀ-ÖØ-öø-ÿ\s]{3,80}$/,
        phone: /^\(?[1-9]{2}\)?\s?(?:9\d{4}|[2-8]\d{3})-?\d{4}$/,
        email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
        dob: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
        password: /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/
    };

    const mensagensCampo = {
        username: {
            valueMissing: 'Por favor, informe seu nome de usuário.',
            tooShort: 'O nome de usuário deve ter pelo menos 3 caracteres.',
            tooLong: 'O nome de usuário deve ter no máximo 80 caracteres.',
            patternMismatch: 'O nome deve conter apenas letras e espaços (3 a 80 caracteres).',
            regexInvalid: 'O nome deve conter apenas letras e espaços (3 a 80 caracteres).',
            sucesso: 'Nome de usuário válido.'
        },
        email: {
            valueMissing: 'Por favor, informe seu endereço de e-mail.',
            typeMismatch: 'Insira um endereço de e-mail válido (ex.: nome@dominio.com).',
            tooShort: 'O e-mail deve ter pelo menos 5 caracteres.',
            tooLong: 'O e-mail deve ter no máximo 120 caracteres.',
            regexInvalid: 'Insira um endereço de e-mail com domínio válido (ex.: nome@dominio.com).',
            duplicado: 'Este endereço de e-mail já está cadastrado no acervo.',
            sucesso: 'E-mail válido.'
        },
        phone: {
            valueMissing: 'Por favor, informe seu número de telefone.',
            tooShort: 'O telefone deve conter DDD e número completo (10 ou 11 dígitos).',
            tooLong: 'O telefone deve ter no máximo 15 caracteres.',
            patternMismatch: 'Formato inválido. Informe um DDD válido e o número (ex.: (11) 99999-9999).',
            regexInvalid: 'Telefone inválido. Informe um DDD válido (11 a 99) e o número (ex.: (11) 99999-9999).',
            sucesso: 'Telefone válido.'
        },
        dob: {
            valueMissing: 'Por favor, informe sua data de nascimento.',
            rangeUnderflow: 'A data de nascimento não pode ser anterior a 01/01/1900.',
            rangeOverflow: 'A data de nascimento não pode ser superior a 31/12/2026.',
            regexInvalid: 'Formato de data inválido.',
            sucesso: 'Data de nascimento válida.'
        },
        password: {
            valueMissing: 'Por favor, crie uma senha.',
            tooShort: 'A senha deve conter no mínimo 8 caracteres.',
            tooLong: 'A senha deve conter no máximo 64 caracteres.',
            regexInvalid: 'A senha deve conter no mínimo 8 caracteres, incluindo letras e números.',
            sucesso: 'Senha válida.'
        }
    };

    // ID 14: Funções de leitura e escrita no Web Storage (localStorage e sessionStorage)
    function lerUsuariosStorage() {
        try {
            const dados = localStorage.getItem(STORAGE_KEYS.USERS);
            return dados ? JSON.parse(dados) : [];
        } catch (erro) {
            console.error('Erro ao ler usuários do localStorage:', erro);
            return [];
        }
    }

    function salvarUsuariosStorage(usuarios) {
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(usuarios));
    }

    function salvarRascunhoSessao() {
        const rascunho = {};
        $campos.each(function () {
            const $campo = $(this);
            const id = $campo.attr('id');
            if (id && id !== 'password') {
                rascunho[id] = $campo.val();
            }
        });
        const tipoConta = $form.find('input[name="account_type"]:checked').val();
        if (tipoConta) {
            rascunho.account_type = tipoConta;
        }
        sessionStorage.setItem(STORAGE_KEYS.DRAFT_USER, JSON.stringify(rascunho));
    }

    function restaurarRascunhoSessao() {
        try {
            const dados = sessionStorage.getItem(STORAGE_KEYS.DRAFT_USER);
            if (!dados) return;
            const rascunho = JSON.parse(dados);
            $campos.each(function () {
                const $campo = $(this);
                const id = $campo.attr('id');
                if (id && id !== 'password' && rascunho[id]) {
                    $campo.val(rascunho[id]);
                }
            });
            // Reaplica a máscara do jQuery Mask Plugin caso o telefone tenha sido restaurado
            if ($phone.length && $phone.val() && typeof $.fn.mask === 'function') {
                $phone.trigger('input');
            }
        } catch (erro) {
            console.error('Erro ao restaurar rascunho do sessionStorage:', erro);
        }
    }

    function exibirFeedbackGlobal(mensagem, tipo) {
        if (!$feedbackGlobal.length) return;
        $feedbackGlobal
            .stop(true, true)
            .hide()
            .text(mensagem)
            .removeClass('error success')
            .addClass(tipo === 'success' ? 'success' : 'error')
            .fadeIn(200);
    }

    function obterMensagemErro(campo) {
        const { validity, id, minLength, maxLength, min, max } = campo;
        const valor = String($(campo).val() || '').trim();
        const config = mensagensCampo[id] || {};
        const regex = expressoesRegulares[id];

        if (validity.valueMissing || valor === '') {
            return config.valueMissing || 'Este campo é obrigatório.';
        }
        if (validity.typeMismatch) {
            return config.typeMismatch || 'O formato informado é inválido.';
        }
        if (validity.tooShort) {
            return config.tooShort || `O campo deve ter no mínimo ${minLength} caracteres.`;
        }
        if (validity.tooLong) {
            return config.tooLong || `O campo deve ter no máximo ${maxLength} caracteres.`;
        }
        if (validity.rangeUnderflow) {
            return config.rangeUnderflow || `O valor mínimo permitido é ${min}.`;
        }
        if (validity.rangeOverflow) {
            return config.rangeOverflow || `O valor máximo permitido é ${max}.`;
        }
        if (validity.patternMismatch) {
            return config.patternMismatch || 'O valor informado não corresponde ao formato esperado.';
        }
        if (regex && !regex.test(valor)) {
            return config.regexInvalid || 'O valor informado não corresponde ao padrão esperado.';
        }
        if (id === 'email') {
            const usuariosCadastrados = lerUsuariosStorage();
            const jaExiste = usuariosCadastrados.some(
                (u) => u.email && u.email.toLowerCase() === valor.toLowerCase()
            );
            if (jaExiste) {
                return config.duplicado;
            }
        }
        return '';
    }

    function validarCampo(campo) {
        const $campo = $(campo);
        campo.setCustomValidity('');

        const $mensagemSpan = $campo.parent().find('.validation-message').first();
        const mensagemErro = obterMensagemErro(campo);

        if (mensagemErro) {
            campo.setCustomValidity(mensagemErro);
        }

        const valido = campo.checkValidity();

        if (!valido) {
            $campo.addClass('input-error').removeClass('input-success');
            if ($mensagemSpan.length) {
                $mensagemSpan
                    .text(campo.validationMessage)
                    .addClass('error')
                    .removeClass('success');
            }
            return false;
        }

        $campo.removeClass('input-error').addClass('input-success');
        if ($mensagemSpan.length) {
            const config = mensagensCampo[campo.id] || {};
            $mensagemSpan
                .text(config.sucesso || 'Campo preenchido corretamente.')
                .removeClass('error')
                .addClass('success');
        }
        return true;
    }

    // ID 20: Delegação e vinculação de eventos com jQuery
    $campos.on('blur', function () {
        $(this).data('interagido', true);
        validarCampo(this);
    });

    $campos.on('input', function () {
        this.setCustomValidity('');
        if ($(this).data('interagido')) {
            validarCampo(this);
        }
        salvarRascunhoSessao();
    });

    const $botaoSubmit = $form.find('button[type="submit"]');
    const $linkSubmit = $botaoSubmit.find('a[href]');

    if ($linkSubmit.length) {
        $linkSubmit.on('click', function (event) {
            event.preventDefault();
            const formEl = $form.get(0);
            if (formEl && typeof formEl.requestSubmit === 'function') {
                formEl.requestSubmit();
            } else {
                $form.trigger('submit');
            }
        });
    }

    $form.on('submit', function (event) {
        event.preventDefault();

        let formularioValido = true;
        let $primeiroInvalido = null;

        $campos.each(function () {
            const $campo = $(this);
            $campo.data('interagido', true);
            const campoValido = validarCampo(this);
            if (!campoValido) {
                formularioValido = false;
                if (!$primeiroInvalido) {
                    $primeiroInvalido = $campo;
                }
            }
        });

        if (!formularioValido) {
            exibirFeedbackGlobal('Corrija os campos destacados antes de concluir o cadastro.', 'error');
            if ($primeiroInvalido && $primeiroInvalido.length) {
                $('html, body').animate(
                    { scrollTop: Math.max(0, $primeiroInvalido.offset().top - 120) },
                    250
                );
                $primeiroInvalido.trigger('focus');
            }
            return;
        }

        // Coleta dados do formulário com jQuery e persiste no Web Storage (ID 13, ID 14 e ID 20)
        const tipoConta = $form.find('input[name="account_type"]:checked').val() || 'comum';
        const telefoneFormatado = String($phone.val() || '').trim();
        const telefoneLimpo =
            typeof $.fn.cleanVal === 'function' ? $phone.cleanVal() : telefoneFormatado.replace(/\D/g, '');

        const novoUsuario = {
            id: 'usr_' + Date.now(),
            nome: String($('#username').val() || '').trim(),
            email: String($('#email').val() || '').trim().toLowerCase(),
            telefone: telefoneFormatado,
            telefoneDigitos: telefoneLimpo,
            dataNascimento: String($('#dob').val() || ''),
            tipoConta,
            criadoEm: new Date().toISOString()
        };

        const usuarios = lerUsuariosStorage();
        usuarios.push(novoUsuario);
        salvarUsuariosStorage(usuarios);

        localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(novoUsuario));
        sessionStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(novoUsuario));
        sessionStorage.removeItem(STORAGE_KEYS.DRAFT_USER);

        exibirFeedbackGlobal(
            `Cadastro realizado com sucesso! Bem-vinda(o), ${novoUsuario.nome}.`,
            'success'
        );

        const destino = $linkSubmit.length
            ? $linkSubmit.attr('href')
            : '../03_area_membros_sem_obras/index.html';

        setTimeout(() => {
            window.location.href = destino;
        }, 800);
    });

    restaurarRascunhoSessao();
});
