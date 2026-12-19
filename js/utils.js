// ==========================================
// 2. GENEL YARDIMCI, GÜVENLİK, TEMA VE MODAL FONKSİYONLARI
// ==========================================

import { state } from './config.js';

export function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function getCurrentUser() {
    if (!state.appData.currentUserId) return null;
    return state.appData.users.find(u => u.id === state.appData.currentUserId) || null;
}

export function isAuthority(user) {
    if (!user) return false;
    return user.role === 'founder' || user.role === 'editor';
}

export function getRoleBadgeText(role) {
    if (role === 'founder') return 'Kurucu (Baş Yetkili)';
    if (role === 'editor') return 'Üst Yetkili';
    return 'Okuyucu Üye';
}

export function showToast(message) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    box.innerHTML = `
        <div class="bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl border border-slate-700">
            ${escapeHTML(message)}
        </div>
    `;
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => {
        box.innerHTML = '';
    }, 3400);
}

export function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
}

export function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
    if (id === 'modal-reader') state.currentReadingArticleId = null;
}

export function toggleMobileMenu() {
    const menu = document.getElementById('mobile-menu');
    if (menu) menu.classList.toggle('hidden');
}

export function initTheme() {
    const saved = localStorage.getItem('kb_theme');
    if (saved === 'dark') {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
}

export function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('kb_theme', isDark ? 'dark' : 'light');
}

export function injectLogos() {
    const svgMarkup = `
        <svg viewBox="0 0 200 200" class="w-full h-full" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <path id="kbTopArc" d="M 32,100 A 68,68 0 1,1 168,100" />
            </defs>
            <circle cx="100" cy="100" r="96" fill="#0f1747" stroke="#1e296b" stroke-width="4" />
            <circle cx="100" cy="100" r="54" fill="#facc15" />
            <ellipse cx="100" cy="100" rx="44" ry="16" transform="rotate(-30 100 100)" fill="none" stroke="#1e3a8a" stroke-width="3" />
            <ellipse cx="100" cy="100" rx="44" ry="16" transform="rotate(30 100 100)" fill="none" stroke="#1e3a8a" stroke-width="3" />
            <ellipse cx="100" cy="100" rx="44" ry="16" transform="rotate(90 100 100)" fill="none" stroke="#1e3a8a" stroke-width="3" />
            <circle cx="100" cy="100" r="10" fill="#ef4444" />
            <circle cx="62" cy="78" r="4.5" fill="#f97316" />
            <circle cx="138" cy="122" r="4.5" fill="#f97316" />
            <circle cx="100" cy="56" r="4.5" fill="#f97316" />
            <text fill="#ffffff" font-size="17" font-weight="800" letter-spacing="2.2">
                <textPath href="#kbTopArc" startOffset="50%" text-anchor="middle">KREATİF BİLİM</textPath>
            </text>
            <text x="100" y="182" fill="#facc15" font-size="14" font-weight="800" letter-spacing="3" text-anchor="middle">2023</text>
        </svg>
    `;
    ['navbar-logo', 'footer-logo', 'auth-modal-logo'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = svgMarkup;
    });
}
