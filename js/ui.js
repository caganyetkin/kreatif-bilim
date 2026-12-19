// ==========================================
// 3. ARAYÜZ RENDER, DİNAMİK MENÜLER, ÖZEL ALAN ŞABLONLARI VE GÖRSEL YÜKLEME MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    getSiteConfig,
    getActiveCategories,
    getScienceCategoriesOnly,
    getCurrentUser,
    isFounder,
    isAuthority,
    isUserSuspended,
    getCustomMemberBadge,
    canWriteInCustomSection,
    canManageContent,
    getRoleBadgeText,
    compressImageFile,
    calculateUserStats
} from './utils.js';
import { renderFounderStudio } from './founder-studio.js';

// --- Sıkıştırmalı Görsel ve Galeri Yükleme / Önizleme ---

export function renderProfileAvatarPreview(avatarUrl, fullName) {
    const box = document.getElementById('prof-avatar-preview');
    if (!box) return;
    if (avatarUrl) {
        box.innerHTML = `<img src="${avatarUrl}" alt="Avatar" class="w-full h-full object-cover">`;
    } else {
        const initials = (fullName || 'KB').split(' ').map(s => s[0]).join('').toUpperCase().slice(0, 2);
        box.textContent = initials;
    }
}

export async function handleSingleImageUpload(event, target) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const maxW = target === 'avatar' ? 320 : 1150;
    const qual = target === 'avatar' ? 0.85 : 0.8;

    try {
        const dataUrl = await compressImageFile(file, maxW, qual);
        if (target === 'avatar') {
            state.tempProfileAvatar = dataUrl;
            const user = getCurrentUser();
            renderProfileAvatarPreview(dataUrl, user ? user.fullName : 'KB');
        } else if (target === 'article') {
            state.tempArticleImage = dataUrl;
            document.getElementById('art-image-preview').src = dataUrl;
            document.getElementById('art-image-preview-box').classList.remove('hidden');
        } else if (target === 'question') {
            state.tempQuestionImage = dataUrl;
            document.getElementById('q-image-preview').src = dataUrl;
            document.getElementById('q-image-preview-box').classList.remove('hidden');
        } else if (target === 'custom_item') {
            state.tempCustomItemImage = dataUrl;
            document.getElementById('ci-image-preview').src = dataUrl;
            document.getElementById('ci-image-preview-box').classList.remove('hidden');
        }
    } catch (err) {
        console.warn('Görsel işleme uyarısı:', err);
    }
}

export function clearSingleImage(target) {
    if (target === 'avatar') {
        state.tempProfileAvatar = null;
        const user = getCurrentUser();
        renderProfileAvatarPreview(null, user ? user.fullName : 'KB');
        const inp = document.getElementById('prof-avatar-input');
        if (inp) inp.value = '';
    } else if (target === 'article') {
        state.tempArticleImage = null;
        const box = document.getElementById('art-image-preview-box');
        if (box) box.classList.add('hidden');
        const inp = document.getElementById('art-image-input');
        if (inp) inp.value = '';
    } else if (target === 'question') {
        state.tempQuestionImage = null;
        const box = document.getElementById('q-image-preview-box');
        if (box) box.classList.add('hidden');
        const inp = document.getElementById('q-image-input');
        if (inp) inp.value = '';
    } else if (target === 'custom_item') {
        state.tempCustomItemImage = null;
        const box = document.getElementById('ci-image-preview-box');
        if (box) box.classList.add('hidden');
        const inp = document.getElementById('ci-image-input');
        if (inp) inp.value = '';
    }
}

export async function handleGalleryUpload(event) {
    const files = Array.from(event.target.files || []);
    for (const file of files) {
        try {
            const dataUrl = await compressImageFile(file, 1080, 0.8);
            state.tempArticleGallery.push({ url: dataUrl, caption: '' });
        } catch (_) {}
    }
    renderGalleryPreviewList();
    event.target.value = '';
}

export function updateGalleryCaption(idx, value) {
    if (state.tempArticleGallery[idx]) {
        state.tempArticleGallery[idx].caption = value;
    }
}

export function renderGalleryPreviewList() {
    const list = document.getElementById('art-gallery-preview-list');
    if (!list) return;
    list.innerHTML = state.tempArticleGallery.map((item, idx) => `
        <div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div class="relative">
                <img src="${item.url}" alt="Ek Görsel" class="w-full h-24 object-cover rounded-lg">
                <button type="button" onclick="removeGalleryImage(${idx})" class="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[10px]">Sil</button>
            </div>
            <input type="text" value="${escapeHTML(item.caption)}" oninput="updateGalleryCaption(${idx}, this.value)" placeholder="Görsel açıklaması..." class="w-full px-2 py-1 rounded bg-slate-50 dark:bg-slate-800 text-[11px] outline-none">
        </div>
    `).join('');
}

export function removeGalleryImage(idx) {
    state.tempArticleGallery.splice(idx, 1);
    renderGalleryPreviewList();
}

// --- Dinamik Bilim Dalı Dropdown Senkronizasyonu ---

export function syncCategorySelects() {
    const cats = getScienceCategoriesOnly();
    ['art-category', 'q-category', 'dict-category', 'les-category', 'quiz-category', 'poll-category'].forEach(selectId => {
        const sel = document.getElementById(selectId);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = cats.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
        if (prev && cats.includes(prev)) {
            sel.value = prev;
        }
    });
}

// --- Akıllı Hedef Yönlendirici (Duyuru / Vitrin / Özel Kart Butonları İçin) ---

export function navigateSmartTarget(target) {
    if (!target) return;
    const clean = String(target).trim();
    if (/^https?:\/\//i.test(clean)) {
        window.open(clean, '_blank', 'noopener,noreferrer');
        return;
    }
    switchSection(clean);
}

// --- Dinamik Üst Menü, Mobil Menü ve Sekme Geçişleri ---

export function renderNavigationMenus() {
    const user = getCurrentUser();
    const cfg = getSiteConfig();
    const pendingCount = state.appData.authorityRequests.filter(r => r.status === 'pending').length;

    const baseItems = [
        { id: 'articles', label: 'Makaleler' },
        { id: 'qa', label: 'Soru-Cevap' },
        { id: 'dictionary', label: 'Sözlük' },
        { id: 'academy', label: 'Akademi' },
        { id: 'quizzes', label: 'Test & Anket' },
        { id: 'events', label: 'Etkinlikler' },
        { id: 'members', label: 'Üyeler', badge: (user && isAuthority(user) && pendingCount > 0) ? pendingCount : 0 }
    ];

    const customNavItems = (cfg.customSections || [])
        .filter(s => s.visible !== false)
        .map(s => ({ id: `custom:${s.id}`, label: s.title, isCustom: true }));

    const allNav = [...baseItems, ...customNavItems];

    const desktopNav = document.getElementById('desktop-nav');
    if (desktopNav) {
        desktopNav.innerHTML = allNav.map(item => {
            const active = state.activeSection === item.id;
            return `
                <button type="button" onclick="switchSection('${escapeHTML(item.id)}')" class="nav-btn px-2.5 py-1.5 rounded-xl text-xs lg:text-sm whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    active
                        ? 'font-bold kb-badge-accent'
                        : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                }">
                    <span>${escapeHTML(item.label)}</span>
                    ${item.badge ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white">${item.badge}</span>` : ''}
                </button>
            `;
        }).join('') + (user && isFounder(user) ? `
            <button type="button" onclick="switchSection('founder')" class="px-3 py-1.5 rounded-xl text-xs lg:text-sm font-extrabold whitespace-nowrap transition-all flex items-center gap-1 ${
                state.activeSection === 'founder'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
            }">
                <span>⚡ Stüdyo</span>
            </button>
        ` : '');
    }

    const mobileGrid = document.getElementById('mobile-nav-grid');
    if (mobileGrid) {
        mobileGrid.innerHTML = allNav.map(item => `
            <button type="button" onclick="switchSection('${escapeHTML(item.id)}'); toggleMobileMenu();" class="px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between ${
                state.activeSection === item.id
                    ? 'kb-badge-accent font-bold'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }">
                <span class="truncate">${escapeHTML(item.label)}</span>
                ${item.badge ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white">${item.badge}</span>` : ''}
            </button>
        `).join('') + (user && isFounder(user) ? `
            <button type="button" onclick="switchSection('founder'); toggleMobileMenu();" class="col-span-2 px-3 py-2 rounded-xl text-center text-xs font-extrabold bg-amber-500 text-white">
                ⚡ Kurucu Stüdyosu (Alan & Tasarım Yönetimi)
            </button>
        ` : '');
    }
}

export function switchSection(sectionId) {
    const user = getCurrentUser();
    if (sectionId === 'founder' && (!user || !isFounder(user))) {
        sectionId = 'articles';
    }
    state.activeSection = sectionId;

    ['articles', 'qa', 'dictionary', 'academy', 'quizzes', 'events', 'members', 'custom', 'founder'].forEach(sec => {
        const el = document.getElementById('section-' + sec);
        if (el) el.classList.add('hidden');
    });

    if (sectionId.startsWith('custom:')) {
        const customEl = document.getElementById('section-custom');
        if (customEl) customEl.classList.remove('hidden');
        renderCustomSection();
    } else {
        const activeEl = document.getElementById('section-' + sectionId);
        if (activeEl) activeEl.classList.remove('hidden');
        if (sectionId === 'founder') {
            renderFounderStudio();
        }
    }

    renderNavigationMenus();
}

export function setCategory(cat) {
    state.activeCategory = cat;
    renderCategoryBar();
    renderArticles();
}

export function setArticleTab(tab) {
    state.activeArticleTab = tab;
    ['latest', 'popular', 'editor', 'saved'].forEach(t => {
        const btn = document.getElementById('tab-' + t);
        if (!btn) return;
        btn.className = t === tab
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold kb-btn-accent transition-colors'
            : 'px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors';
    });
    renderArticles();
}

export function handleSearch(val) {
    state.searchQuery = (val || '').trim().toLowerCase();
    renderArticles();
    renderQA();
    renderDictionary();
    renderCustomSection();
}

// --- Ana Arayüz Render Orkestratörü ---

export function renderAll() {
    syncCategorySelects();
    renderNavigationMenus();
    renderAnnouncementAndBlocks();
    renderAuthUI();
    renderNotifications();
    renderCategoryBar();
    renderArticles();
    renderQA();
    renderDictionary();
    renderAcademy();
    renderQuizzesAndPolls();
    renderEvents();
    renderCustomSection();
    renderMembersSection();
    renderWidgets();
    if (state.activeSection === 'founder') {
        renderFounderStudio();
    }
}

export function renderAnnouncementAndBlocks() {
    const cfg = getSiteConfig();
    const user = getCurrentUser();

    // 1. Üst Canlı Duyuru Bandı
    const annSlot = document.getElementById('top-announcement-slot');
    if (annSlot) {
        if (cfg.announcement && cfg.announcement.enabled && cfg.announcement.text) {
            const themeMap = {
                emerald: 'bg-emerald-600 text-white',
                amber: 'bg-amber-500 text-white',
                sky: 'bg-sky-600 text-white',
                purple: 'bg-purple-600 text-white',
                rose: 'bg-rose-600 text-white'
            };
            const cls = themeMap[cfg.announcement.theme] || themeMap.emerald;
            annSlot.innerHTML = `
                <div class="${cls} px-4 py-2 text-xs">
                    <div class="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2 text-center">
                        <span class="px-2 py-0.5 rounded-md bg-black/20 font-extrabold uppercase tracking-wider text-[10px]">${escapeHTML(cfg.announcement.badge || 'DUYURU')}</span>
                        <span class="font-medium">${escapeHTML(cfg.announcement.text)}</span>
                        ${cfg.announcement.linkText && cfg.announcement.linkTarget ? `
                            <button type="button" data-target="${escapeHTML(cfg.announcement.linkTarget)}" onclick="navigateSmartTarget(this.dataset.target)" class="underline font-extrabold hover:opacity-90 ml-1">${escapeHTML(cfg.announcement.linkText)}</button>
                        ` : ''}
                    </div>
                </div>
            `;
        } else {
            annSlot.innerHTML = '';
        }
    }

    // 2. Öne Çıkan Vitrin (Hero Spotlight)
    const heroSlot = document.getElementById('hero-spotlight-slot');
    if (heroSlot) {
        if (cfg.heroSpotlight && cfg.heroSpotlight.enabled && cfg.heroSpotlight.title) {
            heroSlot.innerHTML = `
                <div class="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-6 shadow-sm border border-slate-800">
                    <div class="space-y-2.5 max-w-2xl">
                        <div class="flex items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider kb-btn-accent">${escapeHTML(cfg.heroSpotlight.badge || 'VİTRİN')}</span>
                            ${user && isFounder(user) ? `<button type="button" onclick="setFounderTab('design'); switchSection('founder');" class="text-[11px] text-amber-300 hover:underline font-semibold">Vitrini Düzenle ✎</button>` : ''}
                        </div>
                        <h2 class="text-xl sm:text-2xl font-extrabold leading-snug">${escapeHTML(cfg.heroSpotlight.title)}</h2>
                        ${cfg.heroSpotlight.subtitle ? `<p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${escapeHTML(cfg.heroSpotlight.subtitle)}</p>` : ''}
                        ${cfg.heroSpotlight.ctaText ? `
                            <div class="pt-1">
                                <button type="button" data-target="${escapeHTML(cfg.heroSpotlight.ctaTarget || 'articles')}" onclick="navigateSmartTarget(this.dataset.target)" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent shadow-sm">
                                    ${escapeHTML(cfg.heroSpotlight.ctaText)}
                                </button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
        } else {
            heroSlot.innerHTML = '';
        }
    }

    // 3. Ana Akış Üstü Özel Bilgi Kartları (placement === 'top')
    const topBlocksSlot = document.getElementById('custom-top-blocks-slot');
    if (topBlocksSlot) {
        const topBlocks = (cfg.customBlocks || []).filter(b => b.visible !== false && b.placement === 'top');
        topBlocksSlot.innerHTML = topBlocks.map(b => renderCustomBlockCard(b, user)).join('');
    }
}

function renderCustomBlockCard(b, user) {
    return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2">
            <div class="flex items-center justify-between gap-2">
                ${b.badge ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider kb-badge-accent">${escapeHTML(b.badge)}</span>` : '<span></span>'}
                ${user && isFounder(user) ? `<button type="button" onclick="setFounderTab('design'); editCustomBlock('${b.id}'); switchSection('founder');" class="text-[10px] font-bold text-amber-600 hover:underline">Düzenle</button>` : ''}
            </div>
            <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(b.title)}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(b.content)}</p>
            ${b.ctaText && b.ctaTarget ? `
                <div class="pt-1">
                    <button type="button" data-target="${escapeHTML(b.ctaTarget)}" onclick="navigateSmartTarget(this.dataset.target)" class="text-xs font-bold kb-text-accent hover:underline">${escapeHTML(b.ctaText)} →</button>
                </div>
            ` : ''}
        </div>
    `;
}

export function renderAuthUI() {
    const user = getCurrentUser();
    const headerAuth = document.getElementById('header-auth-area');
    const mobileAuth = document.getElementById('mobile-auth-actions');
    const widgetAuth = document.getElementById('widget-auth-card');
    if (!headerAuth || !mobileAuth || !widgetAuth) return;

    const pendingCount = state.appData.authorityRequests.filter(r => r.status === 'pending').length;

    if (!user) {
        headerAuth.innerHTML = `
            <button type="button" onclick="openAuthModal('login')" class="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">Giriş Yap</button>
            <button type="button" onclick="openAuthModal('register')" class="px-3 py-1.5 rounded-xl text-xs font-bold kb-badge-accent border border-emerald-200/60 dark:border-emerald-800/60">Üye Ol</button>
        `;
        mobileAuth.innerHTML = `
            <button type="button" onclick="openAuthModal('login'); toggleMobileMenu();" class="flex-1 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Giriş Yap</button>
            <button type="button" onclick="openAuthModal('register'); toggleMobileMenu();" class="flex-1 py-2 rounded-xl text-xs font-bold kb-btn-accent">Üye Ol</button>
        `;
        widgetAuth.innerHTML = `
            <div class="space-y-3">
                <div class="text-sm font-bold text-slate-900 dark:text-white">Ziyaretçi Oturumu</div>
                <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Soru sormak, yorum yazmak, bilimsel anketlere katılmak ve Bilim XP kazanmak için üye olun.
                </p>
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" onclick="openAuthModal('login')" class="py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200">Giriş Yap</button>
                    <button type="button" onclick="openAuthModal('register')" class="py-2 rounded-xl text-xs font-bold kb-btn-accent">Üye Ol</button>
                </div>
            </div>
        `;
    } else {
        const initials = user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        const avatarHtml = user.avatarUrl
            ? `<img src="${user.avatarUrl}" alt="Avatar" class="w-full h-full object-cover">`
            : escapeHTML(initials);
        const roleLabel = getRoleBadgeText(user.role);
        const stats = calculateUserStats(user.id);
        const customBadge = getCustomMemberBadge(user.id);

        headerAuth.innerHTML = `
            <div class="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button type="button" onclick="openProfileModal()" class="flex items-center gap-2 text-left" title="Profili Düzenle">
                    <div class="w-6 h-6 rounded-full kb-btn-accent text-[10px] font-bold flex items-center justify-center overflow-hidden">${avatarHtml}</div>
                    <div class="leading-tight">
                        <div class="text-xs font-bold max-w-[100px] truncate">${escapeHTML(user.fullName)}</div>
                        <div class="text-[10px] font-semibold ${isAuthority(user) ? 'text-amber-600 dark:text-amber-400' : 'kb-text-accent'}">${roleLabel}</div>
                    </div>
                </button>
                <button type="button" onclick="handleLogout()" title="Çıkış Yap" class="text-xs font-bold text-slate-400 hover:text-rose-600 px-1">Çıkış</button>
            </div>
        `;
        mobileAuth.innerHTML = `
            <div class="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button type="button" onclick="openProfileModal(); toggleMobileMenu();" class="text-xs font-bold text-left">${escapeHTML(user.fullName)} (${roleLabel})</button>
                <button type="button" onclick="handleLogout(); toggleMobileMenu();" class="text-xs font-bold text-rose-600">Çıkış</button>
            </div>
        `;
        widgetAuth.innerHTML = `
            <div class="space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <button type="button" onclick="openMemberProfile('${user.id}')" class="flex items-center gap-3 text-left group">
                        <div class="w-11 h-11 rounded-full kb-btn-accent font-extrabold text-sm flex items-center justify-center overflow-hidden shrink-0">${avatarHtml}</div>
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white group-hover:underline">${escapeHTML(user.fullName)}</div>
                            <div class="text-[11px] font-bold ${isAuthority(user) ? 'text-amber-600 dark:text-amber-400' : 'kb-text-accent'}">${roleLabel} • ${escapeHTML(user.academicTitle)}</div>
                            ${customBadge ? `<div class="text-[10px] font-bold text-purple-600 dark:text-purple-400">✦ ${escapeHTML(customBadge)}</div>` : ''}
                        </div>
                    </button>
                    <button type="button" onclick="handleLogout()" class="text-xs font-semibold text-rose-600 hover:underline">Çıkış</button>
                </div>

                <!-- XP Seviye Çubuğu -->
                <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5">
                    <div class="flex items-center justify-between text-[11px] font-bold">
                        <span>${stats.levelBadge} ${stats.levelTitle}</span>
                        <span class="kb-text-accent">${stats.xp} XP</span>
                    </div>
                    <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div class="h-full kb-btn-accent rounded-full" style="width:${stats.progressPct}%"></div>
                    </div>
                </div>

                ${user.bio ? `<p class="text-xs text-slate-600 dark:text-slate-400">${escapeHTML(user.bio)}</p>` : ''}
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" onclick="openProfileModal()" class="py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200">Profili Düzenle</button>
                    ${isFounder(user)
                        ? `<button type="button" onclick="switchSection('founder')" class="py-2 px-3 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-white">⚡ Kurucu Stüdyo</button>`
                        : isAuthority(user)
                            ? `<button type="button" onclick="switchSection('members')" class="py-2 px-3 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">Onaylar (${pendingCount})</button>`
                            : `<button type="button" onclick="openModal('modal-apply-authority')" class="py-2 px-3 rounded-xl text-xs font-bold kb-badge-accent">Yetki Başvurusu</button>`
                    }
                </div>
            </div>
        `;
    }
}

export function renderNotifications() {
    const user = getCurrentUser();
    const badge = document.getElementById('notif-unread-badge');
    const list = document.getElementById('notification-list');
    if (!badge || !list) return;

    if (!user) {
        badge.classList.add('hidden');
        list.innerHTML = `<div class="p-6 text-center text-xs text-slate-500">Bildirimlerinizi görmek için giriş yapın.</div>`;
        return;
    }

    const mine = state.appData.notifications.filter(n => n.userId === user.id);
    const unread = mine.filter(n => !n.read).length;

    if (unread > 0) {
        badge.textContent = unread > 9 ? '9+' : unread;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }

    if (mine.length === 0) {
        list.innerHTML = `<div class="p-6 text-center text-xs text-slate-500">Bildirim kutunuz şu an boş.</div>`;
        return;
    }

    list.innerHTML = mine.map(n => `
        <div onclick="handleNotificationClick('${n.id}')" class="p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${!n.read ? 'bg-emerald-50/50 dark:bg-emerald-950/25' : ''}">
            <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    ${!n.read ? '<span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>' : ''}
                    <span>${escapeHTML(n.title)}</span>
                </div>
                <span class="text-[10px] text-slate-400">${escapeHTML(n.createdAt)}</span>
            </div>
            <p class="text-xs text-slate-600 dark:text-slate-400 mt-1">${escapeHTML(n.message)}</p>
        </div>
    `).join('');
}

export function renderCategoryBar() {
    const bar = document.getElementById('category-bar');
    if (!bar) return;
    const cats = getActiveCategories();
    bar.innerHTML = cats.map(cat => {
        const active = state.activeCategory === cat;
        const label = cat === 'ALL' ? 'Tüm Bilim Dalları' : cat;
        return `
            <button type="button" data-cat="${escapeHTML(cat)}" onclick="setCategory(this.dataset.cat)" class="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                    ? 'kb-btn-accent shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }">${escapeHTML(label)}</button>
        `;
    }).join('');
}

// --- 1. Makaleler Render ---

export function renderArticles() {
    const container = document.getElementById('articles-container');
    const countEl = document.getElementById('filtered-count');
    if (!container) return;
    const user = getCurrentUser();

    const savedBadge = document.getElementById('saved-count-badge');
    if (savedBadge) savedBadge.textContent = state.bookmarks.length;

    let list = [...state.appData.articles];
    if (state.activeCategory !== 'ALL') {
        list = list.filter(a => a.category === state.activeCategory);
    }
    if (state.activeArticleTab === 'editor') {
        list = list.filter(a => a.editorPick);
    } else if (state.activeArticleTab === 'saved') {
        list = list.filter(a => state.bookmarks.includes(a.id));
    }
    if (state.searchQuery) {
        list = list.filter(a =>
            a.title.toLowerCase().includes(state.searchQuery) ||
            a.summary.toLowerCase().includes(state.searchQuery) ||
            a.body.toLowerCase().includes(state.searchQuery) ||
            (a.tags || []).some(t => t.toLowerCase().includes(state.searchQuery))
        );
    }
    if (state.activeArticleTab === 'popular') {
        list.sort((a, b) => (b.likedBy?.length || 0) - (a.likedBy?.length || 0));
    } else {
        list.sort((a, b) => (Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))) || ((b.timestamp || 0) - (a.timestamp || 0)));
    }

    if (countEl) countEl.textContent = list.length;

    if (list.length === 0) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                <div class="text-base font-bold text-slate-900 dark:text-white">
                    ${state.activeArticleTab === 'saved' ? 'Okuma listenizde kayıtlı makale yok' : 'Gösterilecek bilimsel makale bulunamadı'}
                </div>
                <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    ${state.activeArticleTab === 'saved'
                        ? 'Makale kartlarındaki ☆ Kaydet simgesine tıklayarak içerikleri daha sonra okumak üzere saklayabilirsiniz.'
                        : 'Kurucu veya onaylı Üst Yetkililer zengin bilimsel makaleler yayımlayabilir.'}
                </p>
                ${state.activeArticleTab !== 'saved' ? `
                    <button type="button" onclick="handleWriteArticleClick()" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">
                        Makale Yayımla
                    </button>
                ` : ''}
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(art => {
        const likedBy = Array.isArray(art.likedBy) ? art.likedBy : [];
        const hasLiked = user && likedBy.includes(user.id);
        const isSaved = state.bookmarks.includes(art.id);
        const canManage = canManageContent(art.authorId, user);

        return `
            <article onclick="openArticleReader('${art.id}')" class="cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border ${art.pinned ? 'border-amber-400/80 dark:border-amber-600/70' : 'border-slate-200 dark:border-slate-800'} overflow-hidden shadow-sm hover:border-emerald-500/60 transition-all">
                ${art.imageUrl ? `<img src="${art.imageUrl}" alt="${escapeHTML(art.title)}" class="w-full h-52 object-cover border-b border-slate-100 dark:border-slate-800">` : ''}
                <div class="p-5 space-y-3">
                    <div class="flex flex-wrap items-center gap-2">
                        ${art.pinned ? `<span class="px-2 py-0.5 rounded-lg text-[11px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">📌 Sabit</span>` : ''}
                        <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold kb-badge-accent">${escapeHTML(art.category)}</span>
                        ${art.editorPick ? `<span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">⭐ Editör Seçimi</span>` : ''}
                        ${art.seriesName ? `<span class="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">📚 ${escapeHTML(art.seriesName)}</span>` : ''}
                        <span class="text-[11px] text-slate-400 ml-auto">${escapeHTML(art.createdAt)}</span>
                    </div>

                    <h2 class="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug">${escapeHTML(art.title)}</h2>
                    <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">${escapeHTML(art.summary)}</p>

                    ${Array.isArray(art.tags) && art.tags.length > 0 ? `
                        <div class="flex flex-wrap gap-1.5">
                            ${art.tags.slice(0, 4).map(t => `<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500">#${escapeHTML(t)}</span>`).join('')}
                        </div>
                    ` : ''}

                    <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                        <span onclick="event.stopPropagation(); ${art.authorId ? `openMemberProfile('${art.authorId}')` : ''}" class="font-semibold text-slate-700 dark:text-slate-300 hover:underline">${escapeHTML(art.author)}</span>
                        <div class="flex flex-wrap items-center gap-2">
                            <span>${art.readTime} dk</span>
                            <span>${(art.comments || []).length} Yorum</span>
                            ${canManage ? `
                                <button type="button" onclick="event.stopPropagation(); openArticleModal('${art.id}');" class="px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Düzenle</button>
                                <button type="button" onclick="deleteArticle('${art.id}', event)" class="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">Sil</button>
                            ` : ''}
                            <button type="button" onclick="toggleBookmark('${art.id}', event)" title="Okuma Listeme Kaydet" class="px-2 py-1 rounded-lg font-bold ${isSaved ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-slate-100 dark:bg-slate-800'}">
                                ${isSaved ? '★' : '☆'}
                            </button>
                            <button type="button" onclick="toggleArticleVote('${art.id}', event)" class="px-2.5 py-1 rounded-lg font-bold transition-colors ${
                                hasLiked
                                    ? 'kb-btn-accent'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50'
                            }">
                                ${hasLiked ? '♥ Beğenildi' : '♡ Beğen'} (${likedBy.length})
                            </button>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

// --- 2. Soru-Cevap (Q&A) Render ---

export function renderQA() {
    const container = document.getElementById('qa-container');
    if (!container) return;
    const user = getCurrentUser();

    ['all', 'solved', 'unsolved'].forEach(f => {
        const btn = document.getElementById('qa-filter-' + f);
        if (btn) {
            btn.className = state.activeQAFilter === f
                ? 'px-3 py-1.5 rounded-xl text-xs font-bold kb-btn-accent'
                : 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
        }
    });

    let list = [...state.appData.questions];
    if (state.activeQAFilter === 'solved') {
        list = list.filter(q => Boolean(q.acceptedAnswerId));
    } else if (state.activeQAFilter === 'unsolved') {
        list = list.filter(q => !q.acceptedAnswerId);
    }
    if (state.searchQuery) {
        list = list.filter(q =>
            q.title.toLowerCase().includes(state.searchQuery) ||
            q.detail.toLowerCase().includes(state.searchQuery)
        );
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                <div class="text-sm font-bold">Bu filtrede soru bulunmuyor</div>
                <p class="text-xs text-slate-500">Giriş yaparak yeni bir bilimsel soru sorabilir ve tartışma başlatabilirsiniz.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(q => {
        const likedBy = Array.isArray(q.likedBy) ? q.likedBy : [];
        const hasLiked = user && likedBy.includes(user.id);
        const canManageQ = canManageContent(q.authorId, user);
        const canSelectSolution = user && (isAuthority(user) || q.authorId === user.id);

        const sortedAnswers = [...(q.answers || [])].sort((a, b) => {
            if (q.acceptedAnswerId === a.id) return -1;
            if (q.acceptedAnswerId === b.id) return 1;
            return 0;
        });

        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border ${q.acceptedAnswerId ? 'border-emerald-400/70 dark:border-emerald-700' : 'border-slate-200 dark:border-slate-800'} p-5 shadow-sm space-y-4">
                <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">${escapeHTML(q.category)}</span>
                            ${q.acceptedAnswerId ? `<span class="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">✓ Çözüldü</span>` : ''}
                        </div>
                        <h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white">${escapeHTML(q.title)}</h3>
                        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400">${escapeHTML(q.detail)}</p>
                    </div>
                    <div class="flex flex-col items-end gap-1.5 shrink-0">
                        <button type="button" onclick="toggleQuestionVote('${q.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${
                            hasLiked ? 'kb-btn-accent' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }">
                            ▲ Faydalı (${likedBy.length})
                        </button>
                        ${canManageQ ? `
                            <div class="flex gap-1">
                                <button type="button" onclick="openQuestionModal('${q.id}')" class="px-2 py-1 rounded text-[11px] font-bold text-sky-600 hover:underline">Düzenle</button>
                                <button type="button" onclick="deleteQuestion('${q.id}')" class="px-2 py-1 rounded text-[11px] font-bold text-rose-500 hover:underline">Sil</button>
                            </div>
                        ` : ''}
                    </div>
                </div>
                ${q.imageUrl ? `<img src="${q.imageUrl}" alt="Soru Görseli" class="w-full max-h-60 object-cover rounded-xl border border-slate-200 dark:border-slate-800">` : ''}
                <div class="text-[11px] text-slate-400">
                    Soran: <button type="button" onclick="${q.authorId ? `openMemberProfile('${q.authorId}')` : ''}" class="font-semibold hover:underline">${escapeHTML(q.author)}</button> • ${escapeHTML(q.createdAt)}
                </div>

                <div class="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div class="text-xs font-bold text-slate-700 dark:text-slate-300">Yanıtlar (${sortedAnswers.length})</div>
                    ${sortedAnswers.map(a => {
                        const isAccepted = q.acceptedAnswerId === a.id;
                        const canDelAns = user && (isFounder(user) || (a.authorId && a.authorId === user.id));
                        return `
                            <div class="p-3.5 rounded-xl text-xs space-y-1.5 ${
                                isAccepted
                                    ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800'
                                    : 'bg-slate-50 dark:bg-slate-800/70'
                            }">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex items-center gap-2">
                                        <span class="font-bold kb-text-accent">${escapeHTML(a.responder || a.author)}</span>
                                        ${isAccepted ? `<span class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">✓ Doğrulanmış Çözüm</span>` : ''}
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <span class="text-slate-400">${escapeHTML(a.createdAt)}</span>
                                        ${canSelectSolution ? `
                                            <button type="button" onclick="toggleAcceptAnswer('${q.id}', '${a.id}')" class="font-bold ${isAccepted ? 'text-amber-600' : 'text-emerald-600'} hover:underline">
                                                ${isAccepted ? 'Çözümü Kaldır' : '✓ Çözüm Seç'}
                                            </button>
                                        ` : ''}
                                        ${canDelAns ? `<button type="button" onclick="deleteQuestionAnswer('${q.id}', '${a.id}')" class="font-bold text-rose-500 hover:underline">Sil</button>` : ''}
                                    </div>
                                </div>
                                <p class="text-slate-700 dark:text-slate-300 leading-relaxed">${escapeHTML(a.text)}</p>
                            </div>
                        `;
                    }).join('')}
                    <form onsubmit="submitAnswer(event, '${q.id}')" class="flex gap-2 pt-1">
                        <input type="text" name="answerText" required placeholder="Kaynaklı bilimsel yanıtınızı yazın..." class="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        <button type="submit" class="px-3.5 py-2 rounded-xl text-xs font-bold kb-btn-accent">Yanıtla</button>
                    </form>
                </div>
            </div>
        `;
    }).join('');
}

// --- 3. Bilim Sözlüğü Render ---

export function renderDictionary() {
    const container = document.getElementById('dictionary-container');
    const alphaBar = document.getElementById('dictionary-alpha-bar');
    if (!container) return;
    const user = getCurrentUser();

    const letters = ['ALL', 'A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ', 'K', 'L', 'M', 'N', 'O', 'Ö', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z'];
    if (alphaBar) {
        alphaBar.innerHTML = letters.map(l => `
            <button type="button" onclick="setDictLetter('${l}')" class="px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                state.activeDictLetter === l
                    ? 'kb-btn-accent'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }">${l === 'ALL' ? 'Tümü' : l}</button>
        `).join('');
    }

    let list = [...state.appData.dictionary];
    if (state.activeDictLetter && state.activeDictLetter !== 'ALL') {
        list = list.filter(t => (t.term || '').toLocaleUpperCase('tr-TR').startsWith(state.activeDictLetter));
    }
    if (state.searchQuery) {
        list = list.filter(t =>
            t.term.toLowerCase().includes(state.searchQuery) ||
            t.definition.toLowerCase().includes(state.searchQuery) ||
            (t.englishTerm || '').toLowerCase().includes(state.searchQuery)
        );
    }

    if (list.length === 0) {
        container.innerHTML = `<div class="md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Seçili kriterde sözlük terimi bulunamadı.</div>`;
        return;
    }

    container.innerHTML = list.map(t => {
        const canEdit = user && (isFounder(user) || (t.authorId && t.authorId === user.id));
        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2.5 flex flex-col justify-between">
                <div class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold kb-badge-accent">${escapeHTML(t.category)}</span>
                        ${t.englishTerm ? `<span class="text-[11px] font-mono text-slate-400">EN: ${escapeHTML(t.englishTerm)}</span>` : ''}
                    </div>
                    <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(t.term)}</h3>
                    <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(t.definition)}</p>
                    ${t.etymology ? `<div class="text-[11px] text-slate-500 italic pt-1">Köken / Not: ${escapeHTML(t.etymology)}</div>` : ''}
                </div>
                <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                    <span>Hazırlayan: ${escapeHTML(t.author || 'Yetkili')}</span>
                    ${canEdit ? `
                        <div class="flex gap-2">
                            <button type="button" onclick="openDictionaryModal('${t.id}')" class="font-bold text-sky-600 hover:underline">Düzenle</button>
                            <button type="button" onclick="deleteTerm('${t.id}')" class="font-bold text-rose-500 hover:underline">Sil</button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// --- 4. Akademi Render ---

export function renderAcademy() {
    const container = document.getElementById('academy-container');
    const progSlot = document.getElementById('academy-progress-slot');
    if (!container) return;
    const user = getCurrentUser();
    const lessons = state.appData.lessons || [];

    if (progSlot) {
        if (lessons.length > 0) {
            const doneCount = lessons.filter(l => state.completedLessons.includes(l.id)).length;
            const pct = Math.round((doneCount / lessons.length) * 100);
            progSlot.innerHTML = `
                <div class="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <div class="flex justify-between text-xs font-bold">
                        <span>Kişisel Akademi İlerlemeniz</span>
                        <span class="kb-text-accent">${doneCount} / ${lessons.length} Modül (%${pct})</span>
                    </div>
                    <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div class="h-full kb-btn-accent rounded-full" style="width:${pct}%"></div>
                    </div>
                </div>
            `;
        } else {
            progSlot.innerHTML = '';
        }
    }

    if (lessons.length === 0) {
        container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Akademi bölümünde henüz ders modülü bulunmuyor.</div>`;
        return;
    }

    container.innerHTML = lessons.map(l => {
        const done = state.completedLessons.includes(l.id);
        const canEdit = user && (isFounder(user) || (l.authorId && l.authorId === user.id));
        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border ${done ? 'border-emerald-400/70 dark:border-emerald-700' : 'border-slate-200 dark:border-slate-800'} p-5 shadow-sm space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold kb-badge-accent">${escapeHTML(l.category)}</span>
                    <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">${escapeHTML(l.level)}</span>
                    <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">⏱ ${escapeHTML(l.duration || '15 dk')}</span>
                    ${done ? `<span class="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 ml-auto">✓ Tamamlandı</span>` : ''}
                </div>
                <h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">${escapeHTML(l.title)}</h3>
                <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(l.desc)}</p>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <span class="text-[11px] text-slate-400">Eğitmen: ${escapeHTML(l.author || 'Kreatif Bilim')}</span>
                    <div class="flex items-center gap-2">
                        ${canEdit ? `
                            <button type="button" onclick="openLessonModal('${l.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Düzenle</button>
                            <button type="button" onclick="deleteLesson('${l.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">Sil</button>
                        ` : ''}
                        <button type="button" onclick="openLessonReader('${l.id}')" class="px-4 py-1.5 rounded-xl text-xs font-bold kb-btn-accent">Dersi Aç & Oku →</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// --- 5. Bilim Testleri (Quiz) ve Topluluk Anketleri Render ---

export function renderQuizzesAndPolls() {
    const qBox = document.getElementById('quizzes-list-container');
    const pBox = document.getElementById('polls-list-container');
    if (!qBox || !pBox) return;
    const user = getCurrentUser();

    const quizzes = state.appData.quizzes || [];
    if (quizzes.length === 0) {
        qBox.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Henüz bilimsel bilgi testi oluşturulmadı.</div>`;
    } else {
        qBox.innerHTML = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">` + quizzes.map(qz => {
            const best = state.quizScores[qz.id];
            const canDel = user && (isFounder(user) || qz.authorId === user.id);
            return `
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between gap-3">
                    <div class="space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold kb-badge-accent">${escapeHTML(qz.category)}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">${escapeHTML(qz.difficulty || 'Orta')} • ${(qz.questions || []).length} Soru</span>
                        </div>
                        <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(qz.title)}</h3>
                        <p class="text-xs text-slate-500">${escapeHTML(qz.description)}</p>
                    </div>
                    <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                        <span class="text-xs font-bold ${best !== undefined ? 'text-emerald-600' : 'text-slate-400'}">
                            ${best !== undefined ? `En İyi Skor: %${best}` : 'Henüz çözülmedi'}
                        </span>
                        <div class="flex items-center gap-2">
                            ${canDel ? `<button type="button" onclick="deleteQuiz('${qz.id}')" class="text-xs font-bold text-rose-500 hover:underline">Sil</button>` : ''}
                            <button type="button" onclick="startQuizSession('${qz.id}')" class="px-3.5 py-1.5 rounded-xl text-xs font-bold kb-btn-accent">Testi Başlat ▶</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('') + `</div>`;
    }

    const polls = state.appData.polls || [];
    if (polls.length === 0) {
        pBox.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Henüz aktif bir bilimsel tartışma anketi bulunmuyor.</div>`;
    } else {
        pBox.innerHTML = polls.map(poll => {
            const totalVotes = (poll.options || []).reduce((sum, o) => sum + (Array.isArray(o.voterIds) ? o.voterIds.length : 0), 0);
            const canDel = user && (isFounder(user) || poll.authorId === user.id);
            return `
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3">
                    <div class="flex items-center justify-between">
                        <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300">${escapeHTML(poll.category)}</span>
                        <div class="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>${totalVotes} toplam oy</span>
                            ${canDel ? `<button type="button" onclick="deletePoll('${poll.id}')" class="text-rose-500 font-bold hover:underline">Sil</button>` : ''}
                        </div>
                    </div>
                    <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(poll.question)}</h3>
                    ${poll.description ? `<p class="text-xs text-slate-500">${escapeHTML(poll.description)}</p>` : ''}
                    <div class="space-y-2 pt-1">
                        ${(poll.options || []).map(opt => {
                            const count = Array.isArray(opt.voterIds) ? opt.voterIds.length : 0;
                            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                            const myVote = user && Array.isArray(opt.voterIds) && opt.voterIds.includes(user.id);
                            return `
                                <button type="button" onclick="voteOnPoll('${poll.id}', '${opt.id}')" class="w-full text-left relative overflow-hidden rounded-xl border ${myVote ? 'border-emerald-500' : 'border-slate-200 dark:border-slate-700'} p-3 transition-all hover:border-emerald-500">
                                    <div class="absolute inset-y-0 left-0 bg-emerald-500/15 dark:bg-emerald-500/20" style="width:${pct}%"></div>
                                    <div class="relative flex items-center justify-between text-xs font-semibold">
                                        <span>${myVote ? '✓ ' : ''}${escapeHTML(opt.text)}</span>
                                        <span class="font-extrabold">%${pct} (${count})</span>
                                    </div>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }).join('');
    }
}

// --- 6. Etkinlikler Render ---

export function renderEvents() {
    const container = document.getElementById('events-container');
    if (!container) return;
    const user = getCurrentUser();

    if (state.appData.events.length === 0) {
        container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Yaklaşan bir bilim etkinliği bulunmuyor.</div>`;
        return;
    }
    container.innerHTML = state.appData.events.map(ev => {
        const attendees = Array.isArray(ev.attendees) ? ev.attendees : [];
        const attending = user && attendees.includes(user.id);
        const canEdit = user && (isFounder(user) || (ev.organizerId && ev.organizerId === user.id));
        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="space-y-1.5">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold kb-badge-accent">${escapeHTML(ev.eventType || 'Seminer')}</span>
                        <span class="text-xs font-bold kb-text-accent">📅 ${escapeHTML(ev.date)} ${ev.time ? `• 🕒 ${escapeHTML(ev.time)}` : ''} • 📍 ${escapeHTML(ev.location)}</span>
                    </div>
                    <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(ev.title)}</h3>
                    <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(ev.desc)}</p>
                    <div class="text-[11px] text-slate-400">Düzenleyen: ${escapeHTML(ev.organizer || 'Kreatif Bilim')}</div>
                </div>
                <div class="flex flex-wrap sm:flex-col items-end gap-2 shrink-0">
                    <button type="button" onclick="toggleEventRSVP('${ev.id}')" class="px-3.5 py-2 rounded-xl text-xs font-bold ${
                        attending ? 'kb-btn-accent' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }">
                        ${attending ? '✓ Katılıyorum' : '+ Katıl'} (${attendees.length})
                    </button>
                    ${ev.joinUrl ? `<a href="${escapeHTML(ev.joinUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Bağlantıyı Aç ↗</a>` : ''}
                    ${canEdit ? `
                        <div class="flex gap-2 text-xs">
                            <button type="button" onclick="openEventModal('${ev.id}')" class="font-bold text-sky-600 hover:underline">Düzenle</button>
                            <button type="button" onclick="deleteEvent('${ev.id}')" class="font-bold text-rose-500 hover:underline">Sil</button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// --- 7. Kurucu Tarafından Oluşturulan Özel Site Alanları Render ---

export function renderCustomSection() {
    const container = document.getElementById('custom-section-view');
    if (!container || !state.activeSection.startsWith('custom:')) return;

    const sectionId = state.activeSection.replace('custom:', '');
    const cfg = getSiteConfig();
    const section = (cfg.customSections || []).find(s => s.id === sectionId);
    const user = getCurrentUser();

    if (!section) {
        container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center text-xs text-slate-500">Bu alan bulunamadı.</div>`;
        return;
    }

    let items = (state.appData.customItems || []).filter(i => i.sectionId === sectionId);
    if (state.searchQuery) {
        items = items.filter(i =>
            i.title.toLowerCase().includes(state.searchQuery) ||
            i.summary.toLowerCase().includes(state.searchQuery) ||
            i.body.toLowerCase().includes(state.searchQuery)
        );
    }

    const canPost = canWriteInCustomSection(section, user);

    let itemsHtml = '';
    if (items.length === 0) {
        itemsHtml = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                <div class="text-sm font-bold text-slate-900 dark:text-white">"${escapeHTML(section.title)}" alanında henüz kayıt bulunmuyor</div>
                <p class="text-xs text-slate-500">${escapeHTML(section.subtitle)}</p>
                ${canPost ? `<button type="button" onclick="openCustomItemModal('${section.id}')" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">${escapeHTML(section.buttonLabel || '+ Yeni Kayıt Ekle')}</button>` : ''}
            </div>
        `;
    } else if (section.layout === 'timeline') {
        itemsHtml = `<div class="kb-timeline-line space-y-4">` + items.map(item => `
            <div onclick="openCustomItemReader('${item.id}')" class="relative cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:border-emerald-500 transition-all space-y-2">
                <span class="kb-timeline-dot"></span>
                <div class="flex items-center justify-between text-xs">
                    <span class="px-2.5 py-0.5 rounded-lg font-bold kb-badge-accent">${escapeHTML(item.badge)}</span>
                    <span class="text-slate-400">${escapeHTML(item.createdAt)}</span>
                </div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(item.title)}</h3>
                <p class="text-xs text-slate-600 dark:text-slate-400">${escapeHTML(item.summary)}</p>
            </div>
        `).join('') + `</div>`;
    } else if (section.layout === 'compact') {
        itemsHtml = `<div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">` + items.map(item => `
            <div onclick="openCustomItemReader('${item.id}')" class="cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm hover:border-emerald-500 transition-all space-y-2">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold kb-badge-accent">${escapeHTML(item.badge)}</span>
                <h3 class="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">${escapeHTML(item.title)}</h3>
                <p class="text-xs text-slate-500 line-clamp-3">${escapeHTML(item.summary)}</p>
            </div>
        `).join('') + `</div>`;
    } else if (section.layout === 'feed') {
        itemsHtml = `<div class="space-y-4">` + items.map(item => renderCustomCard(item, user, false)).join('') + `</div>`;
    } else {
        itemsHtml = `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">` + items.map(item => renderCustomCard(item, user, true)).join('') + `</div>`;
    }

    container.innerHTML = `
        <div class="space-y-5">
            <div class="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="text-lg font-extrabold text-slate-900 dark:text-white">${escapeHTML(section.title)}</h2>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHTML(section.subtitle)}</p>
                </div>
                <div class="flex items-center gap-2">
                    ${user && isFounder(user) ? `
                        <button type="button" onclick="openQuickEditCustomSection('${section.id}')" class="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            ⚙️ Alanı Düzenle
                        </button>
                    ` : ''}
                    ${canPost || !user ? `
                        <button type="button" onclick="openCustomItemModal('${section.id}')" class="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold kb-btn-accent">
                            ${escapeHTML(section.buttonLabel || '+ Yeni Kayıt Ekle')}
                        </button>
                    ` : ''}
                </div>
            </div>
            ${itemsHtml}
        </div>
    `;
}

function renderCustomCard(item, user, isGrid) {
    const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];
    const hasLiked = user && likedBy.includes(user.id);
    const canManage = canManageContent(item.authorId, user);
    return `
        <article onclick="openCustomItemReader('${item.id}')" class="cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:border-emerald-500 transition-all flex flex-col justify-between">
            <div>
                ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${escapeHTML(item.title)}" class="w-full ${isGrid ? 'h-40' : 'h-52'} object-cover border-b border-slate-100 dark:border-slate-800">` : ''}
                <div class="p-4 space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold kb-badge-accent">${escapeHTML(item.badge)}</span>
                        <span class="text-[11px] text-slate-400">${escapeHTML(item.createdAt)}</span>
                    </div>
                    <h3 class="text-base font-extrabold text-slate-900 dark:text-white leading-snug">${escapeHTML(item.title)}</h3>
                    <p class="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">${escapeHTML(item.summary)}</p>
                </div>
            </div>
            <div class="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span class="truncate max-w-[140px]">${escapeHTML(item.authorName || item.author)}</span>
                <div class="flex items-center gap-2">
                    ${canManage ? `<button type="button" onclick="event.stopPropagation(); openCustomItemModal('${item.sectionId}', '${item.id}');" class="text-sky-600 font-bold hover:underline">Düzenle</button>` : ''}
                    <button type="button" onclick="toggleCustomItemVote('${item.id}', event)" class="px-2 py-1 rounded-lg font-bold ${hasLiked ? 'kb-btn-accent' : 'bg-slate-100 dark:bg-slate-800'}">
                        ♥ ${likedBy.length}
                    </button>
                </div>
            </div>
        </article>
    `;
}

// --- 8. Üyeler ve Onay Kuyruğu Render ---

export function renderMembersSection() {
    const user = getCurrentUser();
    const actionSlot = document.getElementById('members-action-slot');
    const queueEl = document.getElementById('authority-queue-container');
    const listEl = document.getElementById('members-list-container');
    if (!actionSlot || !queueEl || !listEl) return;

    if (!user) {
        actionSlot.innerHTML = `<button type="button" onclick="openAuthModal('register')" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Üye Ol / Giriş Yap</button>`;
    } else if (isAuthority(user)) {
        actionSlot.innerHTML = `<span class="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">${getRoleBadgeText(user.role)}</span>`;
    } else {
        const pending = state.appData.authorityRequests.find(r => r.userId === user.id && r.status === 'pending');
        actionSlot.innerHTML = pending
            ? `<span class="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-700">Başvurunuz Onay Bekliyor</span>`
            : `<button type="button" onclick="openModal('modal-apply-authority')" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Üst Yetkili Başvurusu Yap</button>`;
    }

    const pendingList = state.appData.authorityRequests.filter(r => r.status === 'pending');
    if (user && isAuthority(user)) {
        queueEl.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 p-5 shadow-sm space-y-3">
                <h3 class="text-sm font-bold text-slate-900 dark:text-white">Onay Bekleyen Üst Yetkili Başvuruları (${pendingList.length})</h3>
                ${pendingList.length === 0
                    ? `<p class="text-xs text-slate-500">Şu an bekleyen bir başvuru bulunmuyor.</p>`
                    : pendingList.map(r => `
                        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div class="space-y-1">
                                <div class="text-sm font-bold">${escapeHTML(r.userName)} <span class="text-xs font-normal text-slate-500">(@${escapeHTML(r.username)} • ${escapeHTML(r.academicTitle)})</span></div>
                                <p class="text-xs text-slate-600 dark:text-slate-300">"${escapeHTML(r.note)}"</p>
                            </div>
                            <div class="flex gap-2 shrink-0">
                                <button type="button" onclick="reviewAuthorityRequest('${r.id}', 'approved')" class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Onayla</button>
                                <button type="button" onclick="reviewAuthorityRequest('${r.id}', 'rejected')" class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white">Reddet</button>
                            </div>
                        </div>
                    `).join('')
                }
            </div>
        `;
    } else {
        queueEl.innerHTML = '';
    }

    let members = [...state.appData.users];
    if (state.memberRoleFilter === 'AUTHORITY') {
        members = members.filter(u => u.role === 'founder' || u.role === 'editor');
    } else if (state.memberRoleFilter === 'MEMBER') {
        members = members.filter(u => u.role === 'member');
    }
    if (state.memberSearchQuery) {
        members = members.filter(u =>
            u.fullName.toLowerCase().includes(state.memberSearchQuery) ||
            u.username.toLowerCase().includes(state.memberSearchQuery) ||
            (u.academicTitle || '').toLowerCase().includes(state.memberSearchQuery)
        );
    }

    if (members.length === 0) {
        listEl.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Eşleşen kayıtlı üye bulunamadı.</div>`;
        return;
    }

    listEl.innerHTML = members.map(u => {
        const initials = u.fullName.split(' ').map(s => s[0]).join('').toUpperCase().slice(0, 2);
        const canToggle = user && user.role === 'founder' && u.role !== 'founder';
        const stats = calculateUserStats(u.id);
        const customBadge = getCustomMemberBadge(u.id);
        const suspended = isUserSuspended(u.id);

        return `
            <div onclick="openMemberProfile('${u.id}')" class="cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500/60 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 transition-all">
                <div class="flex items-center gap-3">
                    <div class="w-11 h-11 rounded-full kb-btn-accent font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                        ${u.avatarUrl ? `<img src="${u.avatarUrl}" alt="Avatar" class="w-full h-full object-cover">` : escapeHTML(initials)}
                    </div>
                    <div class="space-y-0.5">
                        <div class="text-sm font-bold flex flex-wrap items-center gap-1.5">
                            <span>${escapeHTML(u.fullName)}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${
                                u.role === 'founder'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    : u.role === 'editor'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }">${getRoleBadgeText(u.role)}</span>
                            ${customBadge ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">✦ ${escapeHTML(customBadge)}</span>` : ''}
                            ${suspended ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">Kısıtlı</span>` : ''}
                        </div>
                        <div class="text-xs text-slate-500">
                            @${escapeHTML(u.username)} • ${escapeHTML(u.academicTitle)} • <span class="font-semibold kb-text-accent">${stats.levelBadge} ${stats.xp} XP</span>
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-2" onclick="event.stopPropagation()">
                    <button type="button" onclick="openMemberProfile('${u.id}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200">Profil</button>
                    ${canToggle ? `
                        <button type="button" onclick="toggleDirectEditorRole('${u.id}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-emerald-500">
                            ${u.role === 'editor' ? 'Yetkiyi Al' : 'Üst Yetkili Yap'}
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// --- 9. Sağ Kenar Çubuğu Widget'ları, Özel Kartlar ve Liderlik Tablosu ---

export function renderWidgets() {
    const setStat = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };
    setStat('stat-articles', state.appData.articles.length);
    setStat('stat-questions', state.appData.questions.length);
    setStat('stat-terms', state.appData.dictionary.length);
    setStat('stat-users', state.appData.users.length);

    const cfg = getSiteConfig();
    const user = getCurrentUser();

    // Sağ Panel Özel Kurucu Kartları
    const sidebarCustomSlot = document.getElementById('custom-sidebar-blocks-slot');
    if (sidebarCustomSlot) {
        const blocks = (cfg.customBlocks || []).filter(b => b.visible !== false && b.placement === 'sidebar');
        sidebarCustomSlot.innerHTML = blocks.map(b => renderCustomBlockCard(b, user)).join('');
    }

    // Araştırmacı Katkı Liderlik Tablosu (Top 5 XP)
    const leaderSlot = document.getElementById('widget-leaderboard');
    if (leaderSlot) {
        if (state.appData.users.length === 0) {
            leaderSlot.innerHTML = `<p class="text-xs text-slate-500">Henüz kayıtlı araştırmacı bulunmuyor.</p>`;
        } else {
            const ranked = state.appData.users
                .map(u => ({ user: u, stats: calculateUserStats(u.id) }))
                .sort((a, b) => b.stats.xp - a.stats.xp)
                .slice(0, 5);

            leaderSlot.innerHTML = ranked.map((entry, idx) => `
                <button type="button" onclick="openMemberProfile('${entry.user.id}')" class="w-full text-left py-2 px-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                            idx === 0 ? 'bg-amber-400 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }">${idx + 1}</span>
                        <div class="truncate">
                            <div class="text-xs font-bold text-slate-900 dark:text-white truncate">${escapeHTML(entry.user.fullName)}</div>
                            <div class="text-[10px] text-slate-400">${entry.stats.levelBadge} ${entry.stats.levelTitle}</div>
                        </div>
                    </div>
                    <span class="text-xs font-extrabold kb-text-accent shrink-0">${entry.stats.xp} XP</span>
                </button>
            `).join('');
        }
    }

    // Sözlükten Son Terim
    const termWidget = document.getElementById('widget-term-content');
    if (termWidget) {
        if (state.appData.dictionary.length === 0) {
            termWidget.innerHTML = `<p class="text-xs text-slate-500">Henüz sözlük terimi eklenmedi.</p>`;
        } else {
            const last = state.appData.dictionary[0];
            termWidget.innerHTML = `
                <div class="space-y-1">
                    <div class="text-sm font-bold text-slate-900 dark:text-white">${escapeHTML(last.term)}</div>
                    <p class="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">${escapeHTML(last.definition)}</p>
                </div>
            `;
        }
    }
}
