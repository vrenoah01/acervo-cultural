/**
 * LATINA — Acervo Cultural
 * Script da Página 03: Área de Membros (Estado Inicial)
 *
 * Contempla:
 * - ID 14: Leitura de dados persistidos no Web Storage (sessionStorage e localStorage)
 *   para personalizar a saudação do membro cadastrado.
 * - Verificação assíncrona no JSON Server: redireciona para 05_obras_cadastradas caso já existam obras no db.json.
 */

document.addEventListener('DOMContentLoaded', async () => {
    const config = window.LATINA_CONFIG || {};
    const API_BASE_URL = config.API_BASE_URL || 'http://localhost:3001';

    const STORAGE_KEYS = {
        CURRENT_USER: 'latina_usuario_atual'
    };

    const welcomeTitle = document.getElementById('welcome-title');

    try {
        const rawUser =
            sessionStorage.getItem(STORAGE_KEYS.CURRENT_USER) ||
            localStorage.getItem(STORAGE_KEYS.CURRENT_USER);

        if (rawUser && welcomeTitle) {
            const user = JSON.parse(rawUser);
            if (user && user.nome) {
                const firstName = user.nome.split(' ')[0];
                welcomeTitle.textContent = `Bem-vinda(o) ao Arquivo, ${firstName}.`;
            }
        }
    } catch (err) {
        console.error('Erro ao ler dados do usuário no Web Storage:', err);
    }

    try {
        const isLocal =
            typeof config.isLocalEnvironment === 'function' ? config.isLocalEnvironment() : true;

        if (isLocal) {
            const response = await fetch(`${API_BASE_URL}/obras`);
            if (response.ok) {
                const obras = await response.json();
                if (Array.isArray(obras) && obras.length > 0) {
                    window.location.replace('../05_obras_cadastradas/index.html');
                }
            }
        } else {
            const response = await fetch('../../db.json');
            if (response.ok) {
                const db = await response.json();
                const obras = Array.isArray(db && db.obras) ? db.obras : [];
                if (obras.length > 0) {
                    window.location.replace('../05_obras_cadastradas/index.html');
                }
            }
        }
    } catch (err) {
        // Mantém a página de estado vazio caso o servidor não esteja disponível
    }
});
