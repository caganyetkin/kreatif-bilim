// ==========================================
// 7. SÖZLÜK, AKADEMİ, ETKİNLİKLER, ÖZEL KURUCU ALANLARI VE BİLDİRİMLER MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    isValidUUID,
    getSiteConfig,
    getCurrentUser,
    isFounder,
    isAuthority,
    canWriteInCustomSection,
    canManageContent,
    getRoleBadgeText,
    renderRichMarkdown,
    showToast,
    openModal,
    closeModal
} from './utils.js';
import {
    sbFetch,
    packGalleryWithMeta,
    saveData,
    saveUserPrefs,
    createSupabasePost,
    updateSupabasePost,
    deleteSupabasePost,
    deleteSupabaseComment,
    pushNotification
} from './db.js';
import { switchSection, clearSingleImage, syncCategorySelects } from './ui.js';
import { requireAuth, openAuthModal } from './auth.js';
import { openArticleReader } from './articles-qa.js';

// ==========================================
// A. BİLİM SÖZLÜĞÜ (SUPABASE SENKRONLU + A-Z FİLTRE + DÜZENLE/SİL)
// ==========================================

export function setDictLetter(letter) {
    state.activeDictLetter = letter;
    saveData();
}

export function openDictionaryModal(editId = null) {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Sözlük yönetimi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }
    syncCategorySelects();

    const heading = document.getElementById('dict-modal-heading');
    const submitBtn = document.getElementById('dict-submit-btn');

    if (editId) {
        const item = state.appData.dictionary.find(d => d.id === editId);
        if (!item || (!isFounder(user) && item.authorId && item.authorId !== user.id)) return;
        state.editingTermId = editId;
        if (heading) heading.textContent = 'Sözlük Terimini Düzenle';
        if (submitBtn) submitBtn.textContent = 'Terimi Güncelle';

        document.getElementById('dict-term').value = item.term;
        document.getElementById('dict-category').value = item.category;
        document.getElementById('dict-definition').value = item.definition;
        const engEl = document.getElementById('dict-english');
        if (engEl) engEl.value = item.englishTerm || '';
        const etyEl = document.getElementById('dict-etymology');
        if (etyEl) etyEl.value = item.etymology || '';
    } else {
        state.editingTermId = null;
        if (heading) heading.textContent = 'Bilim Sözlüğüne Terim Ekle';
        if (submitBtn) submitBtn.textContent = 'Terimi Kaydet';
        const form = document.getElementById('form-dictionary');
        if (form) form.reset();
    }

    openModal('modal-dictionary');
}

export async function submitTerm(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Sözlüğe terim ekleme yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }

    const term = document.getElementById('dict-term').value.trim();
    const category = document.getElementById('dict-category').value;
    const definition = document.getElementById('dict-definition').value.trim();
    const englishTerm = (document.getElementById('dict-english')?.value || '').trim();
    const etymology = (document.getElementById('dict-etymology')?.value || '').trim();

    const packed = packGalleryWithMeta([], { englishTerm, etymology });

    if (state.editingTermId) {
        const existing = state.appData.dictionary.find(d => d.id === state.editingTermId);
        if (!existing) return;
        Object.assign(existing, { term, category, definition, englishTerm, etymology });

        await updateSupabasePost(existing.id, {
            title: term,
            category,
            summary: definition.slice(0, 140),
            body: definition,
            sources: etymology,
            gallery_images: packed
        });

        state.editingTermId = null;
        saveData();
        closeModal('modal-dictionary');
        showToast('Sözlük terimi güncellendi.');
        return;
    }

    const remoteId = await createSupabasePost({
        kind: 'dictionary',
        title: term,
        category,
        summary: definition.slice(0, 140),
        body: definition,
        sources: etymology,
        cover_image: '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    state.appData.dictionary.unshift({
        id: remoteId || ('term_' + Date.now()),
        term,
        category,
        definition,
        englishTerm,
        etymology,
        authorId: user.id,
        author: user.fullName,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    });

    saveData();
    e.target.reset();
    closeModal('modal-dictionary');
    switchSection('dictionary');
    showToast('Sözlük terimi eklendi.');
}

export async function deleteTerm(termId) {
    const user = getCurrentUser();
    const item = state.appData.dictionary.find(d => d.id === termId);
    if (!item || !user || (!isFounder(user) && item.authorId !== user.id)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${item.term}" terimini silmek istediğinize emin misiniz?`)) return;

    state.appData.dictionary = state.appData.dictionary.filter(d => d.id !== termId);
    await deleteSupabasePost(termId);
    saveData();
    showToast('Terim sözlükten silindi.');
}

// ==========================================
// B. KREATİF BİLİM AKADEMİ (OKUNABİLİR DERSLER + İLERLEME + DÜZENLE/SİL)
// ==========================================

export function openLessonModal(editId = null) {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Ders modülü yönetimi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }
    syncCategorySelects();

    const heading = document.getElementById('les-modal-heading');
    const submitBtn = document.getElementById('les-submit-btn');

    if (editId) {
        const les = state.appData.lessons.find(l => l.id === editId);
        if (!les || (!isFounder(user) && les.authorId && les.authorId !== user.id)) return;
        state.editingLessonId = editId;
        if (heading) heading.textContent = 'Akademi Ders Modülünü Düzenle';
        if (submitBtn) submitBtn.textContent = 'Modülü Güncelle';

        document.getElementById('les-category').value = les.category;
        document.getElementById('les-level').value = les.level;
        document.getElementById('les-title').value = les.title;
        document.getElementById('les-desc').value = les.desc;
        const durEl = document.getElementById('les-duration');
        if (durEl) durEl.value = les.duration || '15 dk';
        const contentEl = document.getElementById('les-content');
        if (contentEl) contentEl.value = les.content || les.desc;
    } else {
        state.editingLessonId = null;
        if (heading) heading.textContent = 'Akademi Ders Modülü Ekle';
        if (submitBtn) submitBtn.textContent = 'Modülü Ekle';
        const form = document.getElementById('form-lesson');
        if (form) form.reset();
    }

    openModal('modal-lesson');
}

export async function submitLesson(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    const category = document.getElementById('les-category').value;
    const level = document.getElementById('les-level').value;
    const duration = (document.getElementById('les-duration')?.value || '15 dk').trim();
    const title = document.getElementById('les-title').value.trim();
    const desc = document.getElementById('les-desc').value.trim();
    const content = (document.getElementById('les-content')?.value || '').trim() || desc;

    const packed = packGalleryWithMeta([], { level, duration });

    if (state.editingLessonId) {
        const existing = state.appData.lessons.find(l => l.id === state.editingLessonId);
        if (!existing) return;
        Object.assign(existing, { category, level, duration, title, desc, content });

        await updateSupabasePost(existing.id, {
            title,
            category,
            summary: desc,
            body: content,
            gallery_images: packed
        });

        state.editingLessonId = null;
        saveData();
        closeModal('modal-lesson');
        showToast('Ders modülü güncellendi.');
        return;
    }

    const remoteId = await createSupabasePost({
        kind: 'lesson',
        title,
        category,
        summary: desc,
        body: content,
        sources: '',
        cover_image: '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    state.appData.lessons.unshift({
        id: remoteId || ('les_' + Date.now()),
        category,
        level,
        duration,
        title,
        desc,
        content,
        authorId: user.id,
        author: user.fullName,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    });

    saveData();
    e.target.reset();
    closeModal('modal-lesson');
    switchSection('academy');
    showToast('Ders modülü oluşturuldu.');
}

export async function deleteLesson(lessonId) {
    const user = getCurrentUser();
    const les = state.appData.lessons.find(l => l.id === lessonId);
    if (!les || !user || (!isFounder(user) && les.authorId !== user.id)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${les.title}" ders modülünü silmek istediğinize emin misiniz?`)) return;

    state.appData.lessons = state.appData.lessons.filter(l => l.id !== lessonId);
    await deleteSupabasePost(lessonId);
    saveData();
    showToast('Ders modülü silindi.');
}

export function openLessonReader(lessonId) {
    const les = state.appData.lessons.find(l => l.id === lessonId);
    if (!les) return;
    state.currentReadingLessonId = lessonId;

    const completed = state.completedLessons.includes(lessonId);
    const slot = document.getElementById('lesson-reader-content');
    if (!slot) return;

    slot.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-1 rounded-lg text-xs font-bold kb-badge-accent">${escapeHTML(les.category)}</span>
                <span class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800">${escapeHTML(les.level)}</span>
                <span class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800">⏱ ${escapeHTML(les.duration || '15 dk')}</span>
            </div>
            <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">${escapeHTML(les.title)}</h2>
            <p class="text-xs text-slate-500">Eğitmen / Hazırlayan: <strong>${escapeHTML(les.author || 'Kreatif Bilim Akademi')}</strong></p>
            <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border-l-4 border-emerald-600 text-sm font-medium text-slate-700 dark:text-slate-300">
                ${escapeHTML(les.desc)}
            </div>
            <div class="article-prose font-serif text-slate-800 dark:text-slate-200 text-sm sm:text-base pt-2">
                ${renderRichMarkdown(les.content || les.desc)}
            </div>
            <div class="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span class="text-xs text-slate-500">${completed ? '✅ Bu ders modülünü tamamladınız.' : 'Dersi bitirdiğinizde tamamlandı olarak işaretleyin.'}</span>
                <button type="button" onclick="toggleLessonComplete('${les.id}')" class="px-4 py-2 rounded-xl text-xs font-bold ${
                    completed ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200' : 'kb-btn-accent'
                }">
                    ${completed ? 'Tamamlandı İşaretini Kaldır' : '✓ Dersi Tamamladım'}
                </button>
            </div>
        </div>
    `;
    openModal('modal-lesson-reader');
}

export function toggleLessonComplete(lessonId) {
    const idx = state.completedLessons.indexOf(lessonId);
    if (idx === -1) {
        state.completedLessons.push(lessonId);
        showToast('Tebrikler! Ders modülü tamamlandı olarak işaretlendi.');
    } else {
        state.completedLessons.splice(idx, 1);
        showToast('Tamamlandı işareti kaldırıldı.');
    }
    saveUserPrefs();
    saveData();
    if (!document.getElementById('modal-lesson-reader').classList.contains('hidden')) {
        openLessonReader(lessonId);
    }
}

// ==========================================
// C. BİLİM ETKİNLİKLERİ (KATILIM RSVP + BAĞLANTI + DÜZENLE/SİL)
// ==========================================

export function openEventModal(editId = null) {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Etkinlik yönetimi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }

    const heading = document.getElementById('ev-modal-heading');
    const submitBtn = document.getElementById('ev-submit-btn');

    if (editId) {
        const ev = state.appData.events.find(item => item.id === editId);
        if (!ev || (!isFounder(user) && ev.organizerId && ev.organizerId !== user.id)) return;
        state.editingEventId = editId;
        if (heading) heading.textContent = 'Bilim Etkinliğini Düzenle';
        if (submitBtn) submitBtn.textContent = 'Etkinliği Güncelle';

        document.getElementById('ev-title').value = ev.title;
        document.getElementById('ev-date').value = ev.date;
        document.getElementById('ev-location').value = ev.location;
        document.getElementById('ev-desc').value = ev.desc;
        const timeEl = document.getElementById('ev-time');
        if (timeEl) timeEl.value = ev.time || '';
        const typeEl = document.getElementById('ev-type');
        if (typeEl) typeEl.value = ev.eventType || 'Seminer';
        const urlEl = document.getElementById('ev-url');
        if (urlEl) urlEl.value = ev.joinUrl || '';
    } else {
        state.editingEventId = null;
        if (heading) heading.textContent = 'Bilim Etkinliği Oluştur';
        if (submitBtn) submitBtn.textContent = 'Etkinliği Ekle';
        const form = document.getElementById('form-event');
        if (form) form.reset();
    }

    openModal('modal-event');
}

export async function submitEvent(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    const title = document.getElementById('ev-title').value.trim();
    const date = document.getElementById('ev-date').value;
    const time = (document.getElementById('ev-time')?.value || '').trim();
    const location = document.getElementById('ev-location').value.trim();
    const eventType = document.getElementById('ev-type')?.value || 'Seminer';
    const joinUrl = (document.getElementById('ev-url')?.value || '').trim();
    const desc = document.getElementById('ev-desc').value.trim();

    const packed = packGalleryWithMeta([], { date, time, location, eventType, joinUrl });

    if (state.editingEventId) {
        const existing = state.appData.events.find(item => item.id === state.editingEventId);
        if (!existing) return;
        Object.assign(existing, { title, date, time, location, eventType, joinUrl, desc });

        await updateSupabasePost(existing.id, {
            title,
            category: location,
            summary: date,
            body: desc,
            sources: joinUrl,
            gallery_images: packed
        });

        state.editingEventId = null;
        saveData();
        closeModal('modal-event');
        showToast('Etkinlik güncellendi.');
        return;
    }

    const remoteId = await createSupabasePost({
        kind: 'event',
        title,
        category: location,
        summary: date,
        body: desc,
        sources: joinUrl,
        cover_image: '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    state.appData.events.unshift({
        id: remoteId || ('ev_' + Date.now()),
        title,
        date,
        time,
        location,
        eventType,
        joinUrl,
        desc,
        organizerId: user.id,
        organizer: user.fullName,
        attendees: []
    });

    saveData();
    e.target.reset();
    closeModal('modal-event');
    switchSection('events');
    showToast('Etkinlik takvime eklendi.');
}

export async function deleteEvent(eventId) {
    const user = getCurrentUser();
    const ev = state.appData.events.find(item => item.id === eventId);
    if (!ev || !user || (!isFounder(user) && ev.organizerId !== user.id)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${ev.title}" etkinliğini silmek istediğinize emin misiniz?`)) return;

    state.appData.events = state.appData.events.filter(item => item.id !== eventId);
    await deleteSupabasePost(eventId);
    saveData();
    showToast('Etkinlik silindi.');
}

export async function toggleEventRSVP(eventId) {
    const user = getCurrentUser();
    if (!user) {
        return requireAuth(() => toggleEventRSVP(eventId), 'Etkinliğe katılım bildirmek için üye girişi yapmalısınız.');
    }
    const ev = state.appData.events.find(item => item.id === eventId);
    if (!ev) return;
    if (!Array.isArray(ev.attendees)) ev.attendees = [];

    const idx = ev.attendees.indexOf(user.id);
    if (idx === -1) {
        ev.attendees.push(user.id);
        if (state.supabaseOnline && isValidUUID(ev.id) && isValidUUID(user.id)) {
            sbFetch('votes', '', {
                method: 'POST',
                body: JSON.stringify({ post_id: ev.id, user_id: user.id })
            }).catch(() => {});
        }
        showToast('Etkinlik katılım listesine eklendiniz!');
    } else {
        ev.attendees.splice(idx, 1);
        if (state.supabaseOnline && isValidUUID(ev.id) && isValidUUID(user.id)) {
            sbFetch('votes', `?post_id=eq.${encodeURIComponent(ev.id)}&user_id=eq.${encodeURIComponent(user.id)}`, {
                method: 'DELETE'
            }).catch(() => {});
        }
        showToast('Etkinlik katılım kaydınız iptal edildi.');
    }
    saveData();
}

// ==========================================
// D. KURUCU ÖZEL ALANLARI (CUSTOM SECTIONS) İÇERİK YÖNETİMİ
// ==========================================

export function openCustomItemModal(sectionId, editItemId = null) {
    const cfg = getSiteConfig();
    const section = cfg.customSections.find(s => s.id === sectionId);
    if (!section) return;

    const user = getCurrentUser();
    if (!user) {
        return openAuthModal('login', `"${section.title}" alanına içerik eklemek için giriş yapmalısınız.`);
    }
    if (!canWriteInCustomSection(section, user)) {
        showToast('Bu özel alana içerik ekleme yetkiniz bulunmuyor.');
        return;
    }

    state.activeCustomSectionForModal = sectionId;
    const heading = document.getElementById('ci-modal-heading');
    const submitBtn = document.getElementById('ci-submit-btn');

    if (editItemId) {
        const item = (state.appData.customItems || []).find(c => c.id === editItemId);
        if (!item || !canManageContent(item.authorId, user)) return;
        state.editingCustomItemId = editItemId;
        if (heading) heading.textContent = `${section.title} — İçeriği Düzenle`;
        if (submitBtn) submitBtn.textContent = 'Güncelle';

        document.getElementById('ci-title').value = item.title;
        document.getElementById('ci-badge').value = item.badge || '';
        document.getElementById('ci-summary').value = item.summary;
        document.getElementById('ci-body').value = item.body;
        document.getElementById('ci-url').value = item.externalUrl || '';
        if (item.imageUrl) {
            state.tempCustomItemImage = item.imageUrl;
            document.getElementById('ci-image-preview').src = item.imageUrl;
            document.getElementById('ci-image-preview-box').classList.remove('hidden');
        } else {
            clearSingleImage('custom_item');
        }
    } else {
        state.editingCustomItemId = null;
        if (heading) heading.textContent = `${section.title} — Yeni Kayıt Ekle`;
        if (submitBtn) submitBtn.textContent = 'Yayımla';
        const form = document.getElementById('form-custom-item');
        if (form) form.reset();
        clearSingleImage('custom_item');
    }

    openModal('modal-custom-item');
}

export async function submitCustomItem(e) {
    e.preventDefault();
    const sectionId = state.activeCustomSectionForModal;
    const cfg = getSiteConfig();
    const section = cfg.customSections.find(s => s.id === sectionId);
    const user = getCurrentUser();
    if (!section || !user || !canWriteInCustomSection(section, user)) return;

    const title = document.getElementById('ci-title').value.trim();
    const badge = document.getElementById('ci-badge').value.trim() || section.title;
    const summary = document.getElementById('ci-summary').value.trim();
    const body = document.getElementById('ci-body').value.trim();
    const externalUrl = document.getElementById('ci-url').value.trim();
    const readTime = Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 180));

    const packed = packGalleryWithMeta([], {
        sectionId,
        badge,
        externalUrl
    });

    if (state.editingCustomItemId) {
        const existing = state.appData.customItems.find(c => c.id === state.editingCustomItemId);
        if (!existing || !canManageContent(existing.authorId, user)) return;

        Object.assign(existing, {
            title,
            badge,
            summary,
            body,
            externalUrl,
            imageUrl: state.tempCustomItemImage || null,
            readTime
        });

        await updateSupabasePost(existing.id, {
            title,
            category: sectionId,
            summary,
            body,
            sources: externalUrl,
            cover_image: state.tempCustomItemImage || '',
            gallery_images: packed
        });

        state.editingCustomItemId = null;
        clearSingleImage('custom_item');
        saveData();
        closeModal('modal-custom-item');
        showToast('İçerik güncellendi.');
        return;
    }

    const remoteId = await createSupabasePost({
        kind: 'custom_item',
        title,
        category: sectionId,
        summary,
        body,
        sources: externalUrl,
        cover_image: state.tempCustomItemImage || '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader')
    });

    state.appData.customItems.unshift({
        id: remoteId || ('ci_' + Date.now()),
        sectionId,
        badge,
        authorId: user.id,
        authorName: user.fullName,
        author: `${user.fullName} • ${getRoleBadgeText(user.role)}`,
        title,
        summary,
        body,
        imageUrl: state.tempCustomItemImage || null,
        externalUrl,
        likedBy: [],
        comments: [],
        readTime,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        timestamp: Date.now()
    });

    clearSingleImage('custom_item');
    saveData();
    e.target.reset();
    closeModal('modal-custom-item');
    switchSection('custom:' + sectionId);
    showToast(`"${section.title}" alanına yeni içerik eklendi.`);
}

export async function deleteCustomItem(itemId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    const item = (state.appData.customItems || []).find(c => c.id === itemId);
    if (!item || !canManageContent(item.authorId, user)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${item.title}" kaydını silmek istediğinize emin misiniz?`)) return;

    state.appData.customItems = state.appData.customItems.filter(c => c.id !== itemId);
    await deleteSupabasePost(itemId);
    if (state.currentReadingCustomItemId === itemId) {
        closeModal('modal-custom-reader');
    }
    saveData();
    showToast('Kayıt silindi.');
}

export async function toggleCustomItemVote(itemId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    if (!user) return requireAuth(() => toggleCustomItemVote(itemId), 'Beğenmek için giriş yapmalısınız.');

    const item = (state.appData.customItems || []).find(c => c.id === itemId);
    if (!item) return;
    if (!Array.isArray(item.likedBy)) item.likedBy = [];

    const idx = item.likedBy.indexOf(user.id);
    if (idx === -1) {
        item.likedBy.push(user.id);
        if (state.supabaseOnline && isValidUUID(item.id) && isValidUUID(user.id)) {
            sbFetch('votes', '', {
                method: 'POST',
                body: JSON.stringify({ post_id: item.id, user_id: user.id })
            }).catch(() => {});
        }
    } else {
        item.likedBy.splice(idx, 1);
        if (state.supabaseOnline && isValidUUID(item.id) && isValidUUID(user.id)) {
            sbFetch('votes', `?post_id=eq.${encodeURIComponent(item.id)}&user_id=eq.${encodeURIComponent(user.id)}`, {
                method: 'DELETE'
            }).catch(() => {});
        }
    }
    saveData();
    if (state.currentReadingCustomItemId === itemId) {
        openCustomItemReader(itemId);
    }
}

export function openCustomItemReader(itemId) {
    const item = (state.appData.customItems || []).find(c => c.id === itemId);
    if (!item) return;
    state.currentReadingCustomItemId = itemId;

    const user = getCurrentUser();
    const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];
    const hasLiked = user && likedBy.includes(user.id);
    const comments = Array.isArray(item.comments) ? item.comments : [];

    const slot = document.getElementById('custom-reader-content');
    if (!slot) return;

    slot.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <span class="px-2.5 py-1 rounded-lg text-xs font-bold kb-badge-accent">${escapeHTML(item.badge)}</span>
                <div class="flex items-center gap-2">
                    ${canManageContent(item.authorId, user) ? `
                        <button type="button" onclick="closeModal('modal-custom-reader'); openCustomItemModal('${item.sectionId}', '${item.id}');" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Düzenle</button>
                        <button type="button" onclick="deleteCustomItem('${item.id}', event)" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">Sil</button>
                    ` : ''}
                    <button type="button" onclick="toggleCustomItemVote('${item.id}', event)" class="px-3 py-1.5 rounded-xl text-xs font-bold ${hasLiked ? 'kb-btn-accent' : 'bg-slate-100 dark:bg-slate-800'}">
                        ${hasLiked ? '♥ Beğenildi' : '♡ Beğen'} (${likedBy.length})
                    </button>
                </div>
            </div>

            <h1 class="text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">${escapeHTML(item.title)}</h1>
            <div class="text-xs text-slate-500">${escapeHTML(item.author)} • ${escapeHTML(item.createdAt)} • ${item.readTime || 1} dk okuma</div>

            <p class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border-l-4 border-emerald-600 text-sm font-medium text-slate-700 dark:text-slate-300">
                ${escapeHTML(item.summary)}
            </p>

            ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${escapeHTML(item.title)}" class="w-full max-h-96 object-cover rounded-xl border border-slate-200 dark:border-slate-800">` : ''}

            <div class="article-prose font-serif text-slate-800 dark:text-slate-200 text-base">
                ${renderRichMarkdown(item.body)}
            </div>

            ${item.externalUrl ? `
                <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <span class="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">Kaynak / Bağlantı: ${escapeHTML(item.externalUrl)}</span>
                    <a href="${escapeHTML(item.externalUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg text-xs font-bold kb-btn-accent shrink-0">Kaynağı Aç ↗</a>
                </div>
            ` : ''}

            <!-- Yorumlar -->
            <div class="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h4 class="text-sm font-bold">Yorumlar (${comments.length})</h4>
                ${comments.length === 0
                    ? `<p class="text-xs text-slate-500 italic">Henüz yorum yapılmadı.</p>`
                    : comments.map(c => {
                        const canDel = user && (isFounder(user) || (c.authorId && c.authorId === user.id));
                        return `
                            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs space-y-1">
                                <div class="flex items-center justify-between">
                                    <span class="font-bold kb-text-accent">${escapeHTML(c.author)}</span>
                                    <div class="flex items-center gap-2">
                                        <span class="text-slate-400">${escapeHTML(c.createdAt)}</span>
                                        ${canDel ? `<button type="button" onclick="deleteCustomItemComment('${item.id}', '${c.id}')" class="text-rose-500 font-bold hover:underline">Sil</button>` : ''}
                                    </div>
                                </div>
                                <p class="text-slate-700 dark:text-slate-300">${escapeHTML(c.text)}</p>
                            </div>
                        `;
                    }).join('')
                }
                ${user ? `
                    <form onsubmit="submitCustomItemComment(event, '${item.id}')" class="flex gap-2">
                        <input type="text" name="commentText" required placeholder="Yorumunuzu yazın..." class="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Gönder</button>
                    </form>
                ` : ''}
            </div>
        </div>
    `;
    openModal('modal-custom-reader');
}

export async function submitCustomItemComment(e, itemId) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;
    const inp = e.target.querySelector('input[name="commentText"]');
    const text = inp.value.trim();
    if (!text) return;

    const item = (state.appData.customItems || []).find(c => c.id === itemId);
    if (!item) return;
    if (!Array.isArray(item.comments)) item.comments = [];

    let cid = 'cc_' + Date.now();
    if (state.supabaseOnline && isValidUUID(item.id) && isValidUUID(user.id)) {
        try {
            const inserted = await sbFetch('comments', '', {
                method: 'POST',
                body: JSON.stringify({
                    post_id: item.id,
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                    content: text
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) cid = inserted[0].id;
        } catch (_) {}
    }

    item.comments.push({
        id: cid,
        authorId: user.id,
        author: `${user.fullName} (${user.academicTitle})`,
        text,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
    });

    if (item.authorId && item.authorId !== user.id) {
        pushNotification(item.authorId, 'Gönderinize Yeni Yorum', `${user.fullName}, "${item.title}" içeriğinize yorum yazdı.`, 'none', item.id, user.id, user.fullName, 'comment');
    }

    saveData();
    openCustomItemReader(itemId);
}

export async function deleteCustomItemComment(itemId, commentId) {
    const user = getCurrentUser();
    const item = (state.appData.customItems || []).find(c => c.id === itemId);
    if (!item || !Array.isArray(item.comments)) return;
    const cmt = item.comments.find(c => c.id === commentId);
    if (!cmt || !user || (!isFounder(user) && cmt.authorId !== user.id)) return;

    item.comments = item.comments.filter(c => c.id !== commentId);
    await deleteSupabaseComment(commentId);
    saveData();
    openCustomItemReader(itemId);
}

// ==========================================
// E. RASTGELE BİLİM KEŞFİ VE BİLDİRİM KUTUSU
// ==========================================

export function openRandomDiscovery() {
    const articles = state.appData.articles || [];
    if (articles.length > 0) {
        const pick = articles[Math.floor(Math.random() * articles.length)];
        openArticleReader(pick.id);
        return;
    }
    const lessons = state.appData.lessons || [];
    if (lessons.length > 0) {
        const pick = lessons[Math.floor(Math.random() * lessons.length)];
        openLessonReader(pick.id);
        return;
    }
    showToast('Keşfedilecek içerik için önce makale veya ders ekleyin.');
}

export function toggleNotificationBox(event) {
    if (event) event.stopPropagation();
    const drop = document.getElementById('notification-dropdown');
    if (drop) drop.classList.toggle('hidden');
}

export function markAllNotificationsRead() {
    const user = getCurrentUser();
    if (!user) return;
    state.appData.notifications.forEach(n => {
        if (n.userId === user.id) n.read = true;
    });
    if (state.supabaseOnline && isValidUUID(user.id)) {
        sbFetch('notifications', `?recipient_id=eq.${encodeURIComponent(user.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_read: true })
        }).catch(() => {});
    }
    saveData();
}

export function clearMyNotifications() {
    const user = getCurrentUser();
    if (!user) return;
    state.appData.notifications = state.appData.notifications.filter(n => n.userId !== user.id);
    if (state.supabaseOnline && isValidUUID(user.id)) {
        sbFetch('notifications', `?recipient_id=eq.${encodeURIComponent(user.id)}`, {
            method: 'DELETE'
        }).catch(() => {});
    }
    saveData();
}

export function handleNotificationClick(notifId) {
    const n = state.appData.notifications.find(item => item.id === notifId);
    if (!n) return;
    n.read = true;
    if (state.supabaseOnline && isValidUUID(n.id)) {
        sbFetch('notifications', `?id=eq.${encodeURIComponent(n.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_read: true })
        }).catch(() => {});
    }
    saveData();
    const drop = document.getElementById('notification-dropdown');
    if (drop) drop.classList.add('hidden');
    if (n.targetType === 'article' && n.targetId) {
        const exists = state.appData.articles.some(a => a.id === n.targetId);
        if (exists) {
            switchSection('articles');
            openArticleReader(n.targetId);
        }
    } else if (n.targetType === 'question') {
        switchSection('qa');
    } else if (n.targetType === 'members') {
        switchSection('members');
    } else if (n.targetType === 'founder') {
        switchSection('founder');
    }
}
