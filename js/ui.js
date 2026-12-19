// ==========================================
// 3. ARAYÜZ RENDER, GÖRSEL YÜKLEME VE FİLTRELEME MODÜLÜ
// ==========================================

import { CATEGORIES, state } from './config.js';
import { escapeHTML, getCurrentUser, isAuthority, getRoleBadgeText } from './utils.js';

// --- Görsel ve Galeri Yükleme / Önizleme ---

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

export function handleSingleImageUpload(event, target) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
        const dataUrl = ev.target.result;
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
        }
    };
    reader.readAsDataURL(file);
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
    }
}

export function handleGalleryUpload(event) {
    const files = Array.from(event.target.files || []);
    files.forEach(file => {
        const reader = new FileReader();
        reader.onload = function (ev) {
            state.tempArticleGallery.push({ url: ev.target.result, caption: '' });
            renderGalleryPreviewList();
        };
        reader.readAsDataURL(file);
    });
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

// --- Filtreleme, Arama ve Sekme Geçişleri ---

export function switchSection(sectionId) {
    state.activeSection = sectionId;
    ['articles', 'qa', 'dictionary', 'academy', 'events', 'members'].forEach(sec => {
        const el = document.getElementById('section-' + sec);
        if (el) el.classList.add('hidden');
        const btn = document.getElementById('nav-' + sec);
        if (btn) {
            btn.className = 'nav-btn px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5';
        }
    });

    const activeEl = document.getElementById('section-' + sectionId);
    if (activeEl) activeEl.classList.remove('hidden');

    const activeBtn = document.getElementById('nav-' + sectionId);
    if (activeBtn) {
        activeBtn.className = 'nav-btn px-3 py-2 rounded-xl text-sm font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400 transition-colors flex items-center gap-1.5';
    }
}

export function setCategory(cat) {
    state.activeCategory = cat;
    renderCategoryBar();
    renderArticles();
}

export function setArticleTab(tab) {
    state.activeArticleTab = tab;
    ['latest', 'popular', 'editor'].forEach(t => {
        const btn = document.getElementById('tab-' + t);
        if (!btn) return;
        btn.className = t === tab
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white transition-colors'
            : 'px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors';
    });
    renderArticles();
}

export function handleSearch(val) {
    state.searchQuery = (val || '').trim().toLowerCase();
    renderArticles();
    renderQA();
    renderDictionary();
}

// --- Arayüz Render Fonksiyonları ---

export function renderAll() {
    renderAuthUI();
    renderNotifications();
    renderCategoryBar();
    renderArticles();
    renderQA();
    renderDictionary();
    renderAcademy();
    renderEvents();
    renderMembersSection();
    renderWidgets();
}

export function renderAuthUI() {
    const user = getCurrentUser();
    const headerAuth = document.getElementById('header-auth-area');
    const mobileAuth = document.getElementById('mobile-auth-actions');
    const widgetAuth = document.getElementById('widget-auth-card');

    const pendingCount = state.appData.authorityRequests.filter(r => r.status === 'pending').length;
    const navBadge = document.getElementById('nav-pending-badge');
    if (user && isAuthority(user) && pendingCount > 0) {
        navBadge.textContent = pendingCount;
        navBadge.classList.remove('hidden');
    } else {
        navBadge.classList.add('hidden');
    }

    if (!user) {
        headerAuth.innerHTML = `
            <button type="button" onclick="openAuthModal('login')" class="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">Giriş Yap</button>
            <button type="button" onclick="openAuthModal('register')" class="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800">Üye Ol</button>
        `;
        mobileAuth.innerHTML = `
            <button type="button" onclick="openAuthModal('login'); toggleMobileMenu();" class="flex-1 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Giriş Yap</button>
            <button type="button" onclick="openAuthModal('register'); toggleMobileMenu();" class="flex-1 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Üye Ol</button>
        `;
        widgetAuth.innerHTML = `
            <div class="space-y-3">
                <div class="text-sm font-bold text-slate-900 dark:text-white">Ziyaretçi Oturumu</div>
                <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Soru sormak, yorum yazmak ve tek seferlik oy vermek için üye olun. İlk kayıt olan hesap otomatik <strong>Kurucu (Baş Yetkili)</strong> atanır.
                </p>
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" onclick="openAuthModal('login')" class="py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200">Giriş Yap</button>
                    <button type="button" onclick="openAuthModal('register')" class="py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700">Üye Ol</button>
                </div>
            </div>
        `;
    } else {
        const initials = user.fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
        const avatarHtml = user.avatarUrl
            ? `<img src="${user.avatarUrl}" alt="Avatar" class="w-full h-full object-cover">`
            : escapeHTML(initials);
        const roleLabel = getRoleBadgeText(user.role);

        headerAuth.innerHTML = `
            <div class="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button type="button" onclick="openProfileModal()" class="flex items-center gap-2 text-left" title="Profili Düzenle">
                    <div class="w-6 h-6 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center overflow-hidden">${avatarHtml}</div>
                    <div class="leading-tight">
                        <div class="text-xs font-bold max-w-[100px] truncate">${escapeHTML(user.fullName)}</div>
                        <div class="text-[10px] font-semibold ${isAuthority(user) ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${roleLabel}</div>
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
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-full bg-emerald-600 text-white font-extrabold text-sm flex items-center justify-center overflow-hidden shrink-0">${avatarHtml}</div>
                        <div>
                            <div class="text-sm font-bold text-slate-900 dark:text-white">${escapeHTML(user.fullName)}</div>
                            <div class="text-[11px] font-bold ${isAuthority(user) ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${roleLabel} • ${escapeHTML(user.academicTitle)}</div>
                        </div>
                    </div>
                    <button type="button" onclick="handleLogout()" class="text-xs font-semibold text-rose-600 hover:underline">Çıkış</button>
                </div>
                ${user.bio ? `<p class="text-xs text-slate-600 dark:text-slate-400">${escapeHTML(user.bio)}</p>` : ''}
                <div class="grid grid-cols-2 gap-2">
                    <button type="button" onclick="openProfileModal()" class="py-2 px-3 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200">Profili Düzenle</button>
                    ${isAuthority(user)
                        ? `<button type="button" onclick="switchSection('members')" class="py-2 px-3 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">Onaylar (${pendingCount})</button>`
                        : `<button type="button" onclick="openModal('modal-apply-authority')" class="py-2 px-3 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">Yetki Başvurusu</button>`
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
    bar.innerHTML = CATEGORIES.map(cat => {
        const active = state.activeCategory === cat;
        const label = cat === 'ALL' ? 'Tüm Bilim Dalları' : cat;
        return `
            <button type="button" onclick="setCategory('${cat}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                    ? 'bg-slate-900 text-white dark:bg-emerald-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }">${escapeHTML(label)}</button>
        `;
    }).join('');
}

export function renderArticles() {
    const container = document.getElementById('articles-container');
    const countEl = document.getElementById('filtered-count');
    const user = getCurrentUser();

    let list = [...state.appData.articles];
    if (state.activeCategory !== 'ALL') {
        list = list.filter(a => a.category === state.activeCategory);
    }
    if (state.activeArticleTab === 'editor') {
        list = list.filter(a => a.editorPick);
    }
    if (state.searchQuery) {
        list = list.filter(a =>
            a.title.toLowerCase().includes(state.searchQuery) ||
            a.summary.toLowerCase().includes(state.searchQuery) ||
            a.body.toLowerCase().includes(state.searchQuery)
        );
    }
    if (state.activeArticleTab === 'popular') {
        list.sort((a, b) => (b.likedBy?.length || 0) - (a.likedBy?.length || 0));
    }

    if (countEl) countEl.textContent = list.length;

    if (list.length === 0) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
                <div class="text-base font-bold text-slate-900 dark:text-white">Henüz yayımlanmış bilimsel makale bulunmuyor</div>
                <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Platform sıfır başlangıç verisiyle açıldı. İlk kayıt olan Kurucu veya onaylı Üst Yetkililer yeni makale ekleyebilir.
                </p>
                <button type="button" onclick="handleWriteArticleClick()" class="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700">
                    İlk Makaleyi Yayımla
                </button>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(art => {
        const likedBy = Array.isArray(art.likedBy) ? art.likedBy : [];
        const hasLiked = user && likedBy.includes(user.id);
        return `
            <article onclick="openArticleReader('${art.id}')" class="cursor-pointer bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:border-emerald-500/60 transition-all">
                ${art.imageUrl ? `<img src="${art.imageUrl}" alt="${escapeHTML(art.title)}" class="w-full h-52 object-cover border-b border-slate-100 dark:border-slate-800">` : ''}
                <div class="p-5 space-y-3">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">${escapeHTML(art.category)}</span>
                        ${art.editorPick ? `<span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">Editör Seçimi</span>` : ''}
                        <span class="text-[11px] text-slate-400 ml-auto">${escapeHTML(art.createdAt)}</span>
                    </div>
                    <h2 class="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug">${escapeHTML(art.title)}</h2>
                    <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">${escapeHTML(art.summary)}</p>
                    <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                        <span class="font-semibold text-slate-700 dark:text-slate-300">${escapeHTML(art.author)}</span>
                        <div class="flex items-center gap-3">
                            <span>${art.readTime} dk okuma</span>
                            <span>${(art.comments || []).length} Yorum</span>
                            <button type="button" onclick="toggleArticleVote('${art.id}', event)" class="px-2.5 py-1 rounded-lg font-bold transition-colors ${
                                hasLiked
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50'
                            }">
                                ${hasLiked ? 'Beğenildi' : 'Beğen'} (${likedBy.length})
                            </button>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

export function renderQA() {
    const container = document.getElementById('qa-container');
    const user = getCurrentUser();
    let list = [...state.appData.questions];

    if (state.searchQuery) {
        list = list.filter(q =>
            q.title.toLowerCase().includes(state.searchQuery) ||
            q.detail.toLowerCase().includes(state.searchQuery)
        );
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                <div class="text-sm font-bold">Henüz soru sorulmadı</div>
                <p class="text-xs text-slate-500">Giriş yaparak bilimsel bir soru sorabilir ve tartışma başlatabilirsiniz.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(q => {
        const likedBy = Array.isArray(q.likedBy) ? q.likedBy : [];
        const hasLiked = user && likedBy.includes(user.id);
        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                <div class="flex items-start justify-between gap-3">
                    <div class="space-y-1">
                        <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">${escapeHTML(q.category)}</span>
                        <h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white pt-1">${escapeHTML(q.title)}</h3>
                        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-400">${escapeHTML(q.detail)}</p>
                    </div>
                    <button type="button" onclick="toggleQuestionVote('${q.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 ${
                        hasLiked ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }">
                        Faydalı (${likedBy.length})
                    </button>
                </div>
                ${q.imageUrl ? `<img src="${q.imageUrl}" alt="Soru Görseli" class="w-full max-h-60 object-cover rounded-xl border border-slate-200 dark:border-slate-800">` : ''}
                <div class="text-[11px] text-slate-400">Soran: ${escapeHTML(q.author)} • ${escapeHTML(q.createdAt)}</div>

                <div class="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div class="text-xs font-bold text-slate-700 dark:text-slate-300">Yanıtlar (${q.answers.length})</div>
                    ${q.answers.map(a => `
                        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs space-y-1">
                            <div class="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                                <span>${escapeHTML(a.responder)}</span>
                                <span class="text-slate-400 font-normal">${escapeHTML(a.createdAt)}</span>
                            </div>
                            <p class="text-slate-700 dark:text-slate-300">${escapeHTML(a.text)}</p>
                        </div>
                    `).join('')}
                    <form onsubmit="submitAnswer(event, '${q.id}')" class="flex gap-2 pt-1">
                        <input type="text" name="answerText" required placeholder="Bilimsel yanıtınızı yazın..." class="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        <button type="submit" class="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Yanıtla</button>
                    </form>
                </div>
            </div>
        `;
    }).join('');
}

export function renderDictionary() {
    const container = document.getElementById('dictionary-container');
    let list = [...state.appData.dictionary];
    if (state.searchQuery) {
        list = list.filter(t =>
            t.term.toLowerCase().includes(state.searchQuery) ||
            t.definition.toLowerCase().includes(state.searchQuery)
        );
    }
    if (list.length === 0) {
        container.innerHTML = `<div class="md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Bilim sözlüğünde henüz kayıtlı terim bulunmuyor.</div>`;
        return;
    }
    container.innerHTML = list.map(t => `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">${escapeHTML(t.category)}</span>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHTML(t.term)}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(t.definition)}</p>
        </div>
    `).join('');
}

export function renderAcademy() {
    const container = document.getElementById('academy-container');
    if (state.appData.lessons.length === 0) {
        container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Akademi bölümünde henüz ders modülü bulunmuyor.</div>`;
        return;
    }
    container.innerHTML = state.appData.lessons.map(l => `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2">
            <div class="flex items-center gap-2">
                <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">${escapeHTML(l.category)}</span>
                <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800">${escapeHTML(l.level)}</span>
            </div>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHTML(l.title)}</h3>
            <p class="text-xs text-slate-600 dark:text-slate-400">${escapeHTML(l.desc)}</p>
        </div>
    `).join('');
}

export function renderEvents() {
    const container = document.getElementById('events-container');
    if (state.appData.events.length === 0) {
        container.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Yaklaşan bir bilim etkinliği bulunmuyor.</div>`;
        return;
    }
    container.innerHTML = state.appData.events.map(ev => `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1">
                <div class="text-xs font-bold text-emerald-600">${escapeHTML(ev.date)} • ${escapeHTML(ev.location)}</div>
                <h3 class="text-base font-bold text-slate-900 dark:text-white">${escapeHTML(ev.title)}</h3>
                <p class="text-xs text-slate-600 dark:text-slate-400">${escapeHTML(ev.desc)}</p>
            </div>
        </div>
    `).join('');
}

export function renderMembersSection() {
    const user = getCurrentUser();
    const actionSlot = document.getElementById('members-action-slot');
    const queueEl = document.getElementById('authority-queue-container');
    const listEl = document.getElementById('members-list-container');

    if (!user) {
        actionSlot.innerHTML = `<button type="button" onclick="openAuthModal('register')" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white">Üye Ol / Giriş Yap</button>`;
    } else if (isAuthority(user)) {
        actionSlot.innerHTML = `<span class="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">${getRoleBadgeText(user.role)}</span>`;
    } else {
        const pending = state.appData.authorityRequests.find(r => r.userId === user.id && r.status === 'pending');
        actionSlot.innerHTML = pending
            ? `<span class="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-700">Başvurunuz Onay Bekliyor</span>`
            : `<button type="button" onclick="openModal('modal-apply-authority')" class="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700">Üst Yetkili Başvurusu Yap</button>`;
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

    if (state.appData.users.length === 0) {
        listEl.innerHTML = `<div class="bg-white dark:bg-slate-900 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">Henüz kayıtlı üye yok. İlk üye olduğunuzda otomatik Kurucu (Baş Yetkili) atanırsınız.</div>`;
        return;
    }

    listEl.innerHTML = state.appData.users.map(u => {
        const initials = u.fullName.split(' ').map(s => s[0]).join('').toUpperCase().slice(0, 2);
        const canToggle = user && user.role === 'founder' && u.role !== 'founder';
        return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex items-center justify-between gap-3">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                        ${u.avatarUrl ? `<img src="${u.avatarUrl}" alt="Avatar" class="w-full h-full object-cover">` : escapeHTML(initials)}
                    </div>
                    <div>
                        <div class="text-sm font-bold flex items-center gap-2">
                            <span>${escapeHTML(u.fullName)}</span>
                            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${
                                u.role === 'founder'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    : u.role === 'editor'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }">${getRoleBadgeText(u.role)}</span>
                        </div>
                        <div class="text-xs text-slate-500">@${escapeHTML(u.username)} • ${escapeHTML(u.academicTitle)} • ${escapeHTML(u.joinedAt)}</div>
                    </div>
                </div>
                ${canToggle ? `
                    <button type="button" onclick="toggleDirectEditorRole('${u.id}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:border-emerald-500">
                        ${u.role === 'editor' ? 'Yetkiyi Al' : 'Üst Yetkili Yap'}
                    </button>
                ` : ''}
            </div>
        `;
    }).join('');
}

export function renderWidgets() {
    document.getElementById('stat-articles').textContent = state.appData.articles.length;
    document.getElementById('stat-questions').textContent = state.appData.questions.length;
    document.getElementById('stat-terms').textContent = state.appData.dictionary.length;
    document.getElementById('stat-users').textContent = state.appData.users.length;

    const termWidget = document.getElementById('widget-term-content');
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