// ==========================================
// 2. GENEL YARDIMCI, GÜVENLİK, ZENGİN METİN, GÖRSEL SIKIŞTIRMA VE XP FONKSİYONLARI
// ==========================================

import { DEFAULT_CATEGORIES, DEFAULT_SITE_CONFIG, state } from './config.js';

export function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function isValidUUID(id) {
    if (!id || typeof id !== 'string') return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function getSiteConfig() {
    if (!state.appData.siteConfig) {
        state.appData.siteConfig = JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG));
    }
    const cfg = state.appData.siteConfig;
    if (!cfg.announcement) cfg.announcement = Object.assign({}, DEFAULT_SITE_CONFIG.announcement);
    if (!cfg.heroSpotlight) cfg.heroSpotlight = Object.assign({}, DEFAULT_SITE_CONFIG.heroSpotlight);
    if (!Array.isArray(cfg.customCategories)) cfg.customCategories = [];
    if (!Array.isArray(cfg.customSections)) cfg.customSections = [];
    if (!Array.isArray(cfg.customBlocks)) cfg.customBlocks = [];
    if (!cfg.memberBadges || typeof cfg.memberBadges !== 'object') cfg.memberBadges = {};
    if (!Array.isArray(cfg.suspendedUsers)) cfg.suspendedUsers = [];
    return cfg;
}

export function getActiveCategories() {
    const cfg = getSiteConfig();
    const merged = [...DEFAULT_CATEGORIES];
    cfg.customCategories.forEach(cat => {
        const clean = String(cat || '').trim();
        if (clean && !merged.includes(clean)) merged.push(clean);
    });
    return merged;
}

export function getScienceCategoriesOnly() {
    return getActiveCategories().filter(c => c !== 'ALL');
}

export function getCurrentUser() {
    if (!state.appData.currentUserId) return null;
    return state.appData.users.find(u => u.id === state.appData.currentUserId) || null;
}

export function isFounder(user) {
    return Boolean(user && user.role === 'founder');
}

export function isAuthority(user) {
    if (!user) return false;
    if (isUserSuspended(user.id) && user.role !== 'founder') return false;
    return user.role === 'founder' || user.role === 'editor';
}

export function isUserSuspended(userId) {
    if (!userId) return false;
    const cfg = getSiteConfig();
    return cfg.suspendedUsers.includes(userId);
}

export function getCustomMemberBadge(userId) {
    if (!userId) return '';
    const cfg = getSiteConfig();
    return cfg.memberBadges[userId] || '';
}

export function canWriteInCustomSection(section, user) {
    if (!section || !user) return false;
    if (isUserSuspended(user.id) && user.role !== 'founder') return false;
    if (user.role === 'founder') return true;
    if (section.writePermission === 'founder') return false;
    if (section.writePermission === 'authority') return isAuthority(user);
    return true; // 'member'
}

export function canManageContent(authorId, user) {
    if (!user) return false;
    if (user.role === 'founder') return true;
    if (isUserSuspended(user.id)) return false;
    return Boolean(authorId && authorId === user.id);
}

export function getRoleBadgeText(role) {
    if (role === 'founder') return 'Kurucu (Baş Yetkili)';
    if (role === 'editor') return 'Üst Yetkili';
    return 'Okuyucu Üye';
}

// --- Otomatik Tarayıcı İçi Görsel Sıkıştırma (HTML5 Canvas) ---

export function compressImageFile(file, maxWidth = 1150, quality = 0.8) {
    return new Promise((resolve, reject) => {
        if (!file) return reject(new Error('Dosya seçilmedi'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Görsel okunamadı'));
        reader.onload = ev => {
            const rawDataUrl = ev.target.result;
            if (typeof Image === 'undefined' || typeof document === 'undefined' || file.type === 'image/svg+xml') {
                return resolve(rawDataUrl);
            }
            const img = new Image();
            img.onerror = () => resolve(rawDataUrl);
            img.onload = () => {
                try {
                    let width = img.width;
                    let height = img.height;
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return resolve(rawDataUrl);
                    ctx.drawImage(img, 0, 0, width, height);
                    const compressed = canvas.toDataURL('image/jpeg', quality);
                    resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
                } catch (_) {
                    resolve(rawDataUrl);
                }
            };
            img.src = rawDataUrl;
        };
        reader.readAsDataURL(file);
    });
}

// --- Güvenli Zengin Bilimsel Metin (Markdown) İşleyici ---

function formatInlineMarkdown(escapedLine) {
    return escapedLine
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function extractHeadings(rawText) {
    if (!rawText) return [];
    const headings = [];
    let idx = 0;
    String(rawText).split('\n').forEach(line => {
        const trimmed = line.trim();
        if (trimmed.startsWith('### ')) {
            idx++;
            headings.push({ id: `kb-sec-${idx}`, level: 3, text: trimmed.slice(4).trim() });
        } else if (trimmed.startsWith('## ')) {
            idx++;
            headings.push({ id: `kb-sec-${idx}`, level: 2, text: trimmed.slice(3).trim() });
        }
    });
    return headings;
}

export function renderRichMarkdown(rawText) {
    if (!rawText) return '';
    const lines = String(rawText).split('\n');
    const htmlParts = [];
    let headingIdx = 0;
    let inUl = false;
    let inOl = false;
    let inCode = false;
    let codeBuffer = [];

    const closeLists = () => {
        if (inUl) {
            htmlParts.push('</ul>');
            inUl = false;
        }
        if (inOl) {
            htmlParts.push('</ol>');
            inOl = false;
        }
    };

    lines.forEach(rawLine => {
        const trimmed = rawLine.trim();

        if (trimmed.startsWith('```')) {
            closeLists();
            if (!inCode) {
                inCode = true;
                codeBuffer = [];
            } else {
                htmlParts.push(`<pre><code>${escapeHTML(codeBuffer.join('\n'))}</code></pre>`);
                inCode = false;
                codeBuffer = [];
            }
            return;
        }

        if (inCode) {
            codeBuffer.push(rawLine);
            return;
        }

        if (!trimmed) {
            closeLists();
            return;
        }

        if (trimmed.startsWith('### ')) {
            closeLists();
            headingIdx++;
            const text = formatInlineMarkdown(escapeHTML(trimmed.slice(4).trim()));
            htmlParts.push(`<h3 id="kb-sec-${headingIdx}">${text}</h3>`);
            return;
        }

        if (trimmed.startsWith('## ')) {
            closeLists();
            headingIdx++;
            const text = formatInlineMarkdown(escapeHTML(trimmed.slice(3).trim()));
            htmlParts.push(`<h2 id="kb-sec-${headingIdx}">${text}</h2>`);
            return;
        }

        if (trimmed.startsWith('> [!NOT]') || trimmed.startsWith('> [!BİLGİ]') || trimmed.startsWith('> [!BILGI]') || trimmed.startsWith('> [!UYARI]')) {
            closeLists();
            const isWarn = trimmed.startsWith('> [!UYARI]');
            const cleanText = trimmed.replace(/^>\s*\[![^\]]+\]\s*/, '');
            const label = isWarn ? 'Bilimsel Uyarı / Metodolojik Not' : 'Bilimsel Bilgi Notu';
            htmlParts.push(`
                <div class="kb-callout">
                    <div class="text-xs font-extrabold uppercase tracking-wider mb-1 kb-text-accent">${label}</div>
                    <div>${formatInlineMarkdown(escapeHTML(cleanText))}</div>
                </div>
            `);
            return;
        }

        if (trimmed.startsWith('> ')) {
            closeLists();
            htmlParts.push(`<blockquote>${formatInlineMarkdown(escapeHTML(trimmed.slice(2).trim()))}</blockquote>`);
            return;
        }

        if (/^[-*]\s+/.test(trimmed)) {
            if (inOl) {
                htmlParts.push('</ol>');
                inOl = false;
            }
            if (!inUl) {
                htmlParts.push('<ul>');
                inUl = true;
            }
            htmlParts.push(`<li>${formatInlineMarkdown(escapeHTML(trimmed.replace(/^[-*]\s+/, '')))}</li>`);
            return;
        }

        if (/^\d+\.\s+/.test(trimmed)) {
            if (inUl) {
                htmlParts.push('</ul>');
                inUl = false;
            }
            if (!inOl) {
                htmlParts.push('<ol>');
                inOl = true;
            }
            htmlParts.push(`<li>${formatInlineMarkdown(escapeHTML(trimmed.replace(/^\d+\.\s+/, '')))}</li>`);
            return;
        }

        closeLists();
        htmlParts.push(`<p>${formatInlineMarkdown(escapeHTML(trimmed))}</p>`);
    });

    closeLists();
    if (inCode && codeBuffer.length > 0) {
        htmlParts.push(`<pre><code>${escapeHTML(codeBuffer.join('\n'))}</code></pre>`);
    }
    return htmlParts.join('\n');
}

export function insertMarkdownAtCursor(textareaId, prefix, suffix = '', sampleText = 'metin') {
    const el = document.getElementById(textareaId);
    if (!el) return;
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const current = el.value || '';
    const selected = current.slice(start, end) || sampleText;
    const replacement = `${prefix}${selected}${suffix}`;
    el.value = current.slice(0, start) + replacement + current.slice(end);
    el.focus();
    const newCursor = start + prefix.length + selected.length;
    el.setSelectionRange(start + prefix.length, newCursor);
}

// --- Araştırmacı Bilim Puanı (XP) ve Seviye Sistemi ---

export function calculateUserStats(userId) {
    const user = state.appData.users.find(u => u.id === userId);
    const articles = state.appData.articles.filter(a => a.authorId === userId);
    const questions = state.appData.questions.filter(q => q.authorId === userId);
    const terms = state.appData.dictionary.filter(t => t.authorId === userId || (user && t.author === user.fullName));
    const lessons = state.appData.lessons.filter(l => l.authorId === userId || (user && l.author === user.fullName));
    const customPosts = (state.appData.customItems || []).filter(c => c.authorId === userId);

    let commentsCount = 0;
    let solutionsCount = 0;
    let likesReceived = 0;

    articles.forEach(a => {
        likesReceived += (Array.isArray(a.likedBy) ? a.likedBy.length : 0);
    });
    questions.forEach(q => {
        likesReceived += (Array.isArray(q.likedBy) ? q.likedBy.length : 0);
    });
    customPosts.forEach(c => {
        likesReceived += (Array.isArray(c.likedBy) ? c.likedBy.length : 0);
    });

    state.appData.articles.forEach(a => {
        (a.comments || []).forEach(c => {
            if (c.authorId === userId || (user && c.author && c.author.startsWith(user.fullName))) {
                commentsCount++;
            }
        });
    });

    state.appData.questions.forEach(q => {
        (q.answers || []).forEach(ans => {
            const isMine = ans.authorId === userId || (user && (ans.responder || ans.author || '').startsWith(user.fullName));
            if (isMine) {
                commentsCount++;
                if (q.acceptedAnswerId && q.acceptedAnswerId === ans.id) {
                    solutionsCount++;
                }
            }
        });
    });

    const xp =
        (articles.length * 50) +
        (customPosts.length * 30) +
        (lessons.length * 35) +
        (terms.length * 20) +
        (questions.length * 15) +
        (commentsCount * 10) +
        (solutionsCount * 35) +
        (likesReceived * 5);

    const tiers = [
        { min: 0, max: 60, title: 'Bilim Meraklısı', badge: '🌱' },
        { min: 60, max: 180, title: 'Bilimsel Gözlemci', badge: '🔭' },
        { min: 180, max: 400, title: 'Araştırmacı', badge: '🧬' },
        { min: 400, max: 800, title: 'Kıdemli Bilim İnsanı', badge: '⚛️' },
        { min: 800, max: 2000, title: 'Bilim Bilgesi', badge: '🏛️' }
    ];

    let currentTier = tiers[0];
    for (const t of tiers) {
        if (xp >= t.min) currentTier = t;
    }

    const span = Math.max(1, currentTier.max - currentTier.min);
    const progressPct = Math.min(100, Math.round(((xp - currentTier.min) / span) * 100));

    return {
        xp,
        levelTitle: currentTier.title,
        levelBadge: currentTier.badge,
        nextLevelXp: currentTier.max,
        progressPct,
        articlesCount: articles.length,
        questionsCount: questions.length,
        commentsCount,
        solutionsCount,
        termsCount: terms.length,
        customPostsCount: customPosts.length,
        likesReceived
    };
}

// --- Site Kimliği & Tema Vurgusu ---

export function applySiteBranding() {
    const cfg = getSiteConfig();
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-accent', cfg.accentColor || 'emerald');

    const sloganEl = document.getElementById('navbar-slogan');
    if (sloganEl) sloganEl.textContent = cfg.slogan || DEFAULT_SITE_CONFIG.slogan;

    const footerSubEl = document.getElementById('footer-subtitle');
    if (footerSubEl) footerSubEl.textContent = cfg.footerSubtitle || DEFAULT_SITE_CONFIG.footerSubtitle;
}

// --- Toast, Modal ve Tema ---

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
    if (id === 'modal-reader') {
        state.currentReadingArticleId = null;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            state.ttsSpeaking = false;
        }
    }
    if (id === 'modal-custom-reader') {
        state.currentReadingCustomItemId = null;
    }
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
    applySiteBranding();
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
