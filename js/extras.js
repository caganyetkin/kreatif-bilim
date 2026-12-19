// ==========================================
// 7. SÖZLÜK, AKADEMİ, ETKİNLİKLER VE BİLDİRİM KUTUSU MODÜLÜ
// ==========================================

import { state } from './config.js';
import { getCurrentUser, isAuthority, showToast, closeModal } from './utils.js';
import { sbFetch, saveData } from './db.js';
import { switchSection } from './ui.js';
import { openArticleReader } from './articles-qa.js';

// --- Bilim Sözlüğü, Akademi ve Etkinlik Ekleme ---

export function submitTerm(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Sözlüğe terim ekleme yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }

    state.appData.dictionary.unshift({
        id: 'term_' + Date.now(),
        term: document.getElementById('dict-term').value.trim(),
        category: document.getElementById('dict-category').value,
        definition: document.getElementById('dict-definition').value.trim(),
        author: user.fullName
    });
    saveData();
    e.target.reset();
    closeModal('modal-dictionary');
    switchSection('dictionary');
    showToast('Sözlük terimi eklendi.');
}

export function submitLesson(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Ders modülü ekleme yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }

    state.appData.lessons.unshift({
        id: 'les_' + Date.now(),
        category: document.getElementById('les-category').value,
        level: document.getElementById('les-level').value,
        title: document.getElementById('les-title').value.trim(),
        desc: document.getElementById('les-desc').value.trim(),
        author: user.fullName
    });
    saveData();
    e.target.reset();
    closeModal('modal-lesson');
    switchSection('academy');
    showToast('Ders modülü oluşturuldu.');
}

export function submitEvent(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Etkinlik oluşturma yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }

    state.appData.events.unshift({
        id: 'ev_' + Date.now(),
        title: document.getElementById('ev-title').value.trim(),
        date: document.getElementById('ev-date').value,
        location: document.getElementById('ev-location').value.trim(),
        desc: document.getElementById('ev-desc').value.trim(),
        organizer: user.fullName
    });
    saveData();
    e.target.reset();
    closeModal('modal-event');
    switchSection('events');
    showToast('Etkinlik takvime eklendi.');
}

// --- Bildirim Kutusu Kontrolleri ---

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
    if (state.supabaseOnline) {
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
    if (state.supabaseOnline) {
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
    if (state.supabaseOnline) {
        sbFetch('notifications', `?id=eq.${encodeURIComponent(n.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_read: true })
        }).catch(() => {});
    }
    saveData();
    const drop = document.getElementById('notification-dropdown');
    if (drop) drop.classList.add('hidden');
    if (n.targetType === 'article' && n.targetId) {
        switchSection('articles');
        openArticleReader(n.targetId);
    } else if (n.targetType === 'question') {
        switchSection('qa');
    } else if (n.targetType === 'members') {
        switchSection('members');
    }
}