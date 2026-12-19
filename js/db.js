// ==========================================
// 4. VERİTABANI (SUPABASE REST) VE YEREL DEPOLAMA MODÜLÜ
// ==========================================

import {
    STORAGE_KEY,
    SUPABASE_PUBLISHABLE_KEY,
    REST_BASE,
    INITIAL_STATE,
    state
} from './config.js';
import { showToast } from './utils.js';
import { renderAll } from './ui.js';

export function setDbStatus(mode, label) {
    const dot = document.getElementById('db-status-dot');
    const text = document.getElementById('db-status-text');
    if (text) text.textContent = label;
    if (!dot) return;
    dot.className = 'w-2 h-2 rounded-full ' + (
        mode === 'online' ? 'bg-emerald-500' :
        mode === 'fallback' ? 'bg-amber-500' : 'bg-rose-500'
    );
}

export function getSupabaseHeaders(extra = {}) {
    return Object.assign({
        'apikey': SUPABASE_PUBLISHABLE_KEY,
        'Authorization': `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
    }, extra);
}

export async function sbFetch(table, query = '', options = {}) {
    const url = `${REST_BASE}/${table}${query}`;
    const res = await fetch(url, Object.assign({
        headers: getSupabaseHeaders(options.headers || {})
    }, options));
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase ${table} (${res.status}): ${errText}`);
    }
    const raw = await res.text();
    return raw ? JSON.parse(raw) : null;
}

export function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const p = JSON.parse(raw);
            return {
                users: Array.isArray(p.users) ? p.users : [],
                currentUserId: p.currentUserId || null,
                articles: Array.isArray(p.articles) ? p.articles : [],
                questions: Array.isArray(p.questions) ? p.questions : [],
                dictionary: Array.isArray(p.dictionary) ? p.dictionary : [],
                lessons: Array.isArray(p.lessons) ? p.lessons : [],
                events: Array.isArray(p.events) ? p.events : [],
                authorityRequests: Array.isArray(p.authorityRequests) ? p.authorityRequests : [],
                notifications: Array.isArray(p.notifications) ? p.notifications : []
            };
        }
    } catch (err) {
        console.error('Veri okuma hatası:', err);
    }
    return JSON.parse(JSON.stringify(INITIAL_STATE));
}

export function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.appData));
    } catch (err) {
        console.error('Veri kaydetme hatası:', err);
        showToast('Tarayıcı depolama limiti doldu; daha küçük görsel deneyin.');
    }
    renderAll();
}

export function pushNotification(
    userId,
    title,
    message,
    targetType = 'none',
    targetId = null,
    actorId = null,
    actorName = 'Sistem',
    notifType = 'comment'
) {
    if (!userId) return;
    const notifItem = {
        id: 'notif_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        userId,
        title,
        message,
        targetType,
        targetId,
        read: false,
        createdAt: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    };
    state.appData.notifications.unshift(notifItem);

    if (state.supabaseOnline) {
        sbFetch('notifications', '', {
            method: 'POST',
            body: JSON.stringify({
                recipient_id: userId,
                actor_id: actorId,
                actor_name: actorName,
                notif_type: notifType,
                message: `${title}: ${message}`,
                target_post_id: targetId,
                is_read: false
            })
        }).catch(err => console.warn('Bildirim Supabase kaydı uyarısı:', err.message));
    }
}

export async function syncFromSupabase() {
    try {
        const [profilesRows, postsRows, commentsRows, votesRows, notifRows] = await Promise.all([
            sbFetch('profiles', '?select=*&order=created_at.asc'),
            sbFetch('posts', '?select=*&order=created_at.desc'),
            sbFetch('comments', '?select=*&order=created_at.asc'),
            sbFetch('votes', '?select=*'),
            sbFetch('notifications', '?select=*&order=created_at.desc')
        ]);

        const votesByPost = {};
        (votesRows || []).forEach(v => {
            if (!votesByPost[v.post_id]) votesByPost[v.post_id] = [];
            votesByPost[v.post_id].push(v.user_id);
        });

        const commentsByPost = {};
        (commentsRows || []).forEach(c => {
            if (!commentsByPost[c.post_id]) commentsByPost[c.post_id] = [];
            commentsByPost[c.post_id].push({
                id: c.id,
                author: `${c.author_name} (${c.author_role === 'founder' ? 'Kurucu' : c.author_role === 'upper_admin' ? 'Üst Yetkili' : 'Okuyucu Üye'})`,
                text: c.content,
                createdAt: new Date(c.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
            });
        });

        const mappedUsers = (profilesRows || []).map(p => ({
            id: p.id,
            fullName: p.full_name,
            username: (p.email || '').split('@')[0],
            email: p.email,
            password: p.password_hash,
            role: p.role === 'upper_admin' ? 'editor' : p.role === 'reader' ? 'member' : p.role,
            dbRole: p.role,
            academicTitle: p.title || 'Okur',
            bio: p.bio || '',
            avatarUrl: p.avatar_url || null,
            applicationStatus: p.application_status || 'none',
            applicationNote: p.application_note || '',
            joinedAt: new Date(p.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
        }));

        const mappedArticles = [];
        const mappedQuestions = [];

        (postsRows || []).forEach(post => {
            const baseItem = {
                id: post.id,
                category: post.category,
                authorId: post.author_id,
                author: `${post.author_name} • ${post.author_role === 'founder' ? 'Kurucu (Baş Yetkili)' : post.author_role === 'upper_admin' ? 'Üst Yetkili' : 'Okuyucu Üye'}`,
                title: post.title,
                likedBy: votesByPost[post.id] || [],
                createdAt: new Date(post.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
                timestamp: new Date(post.created_at).getTime()
            };

            if (post.kind === 'article') {
                const refs = (post.sources || '').split('\n').map(s => s.trim()).filter(Boolean);
                const wordCount = (post.body || '').split(/\s+/).filter(Boolean).length;
                mappedArticles.push(Object.assign(baseItem, {
                    summary: post.summary,
                    body: post.body,
                    imageUrl: post.cover_image || null,
                    imageCaption: '',
                    gallery: Array.isArray(post.gallery_images) ? post.gallery_images : [],
                    tags: [],
                    references: refs,
                    editorPick: false,
                    comments: commentsByPost[post.id] || [],
                    readTime: Math.max(1, Math.ceil(wordCount / 180))
                }));
            } else {
                mappedQuestions.push(Object.assign(baseItem, {
                    detail: post.body || post.summary,
                    imageUrl: post.cover_image || null,
                    answers: commentsByPost[post.id] || []
                }));
            }
        });

        const mappedRequests = (profilesRows || [])
            .filter(p => p.application_status && p.application_status !== 'none')
            .map(p => ({
                id: 'req_' + p.id,
                userId: p.id,
                userName: p.full_name,
                username: (p.email || '').split('@')[0],
                academicTitle: p.title || 'Okur',
                note: p.application_note || '',
                status: p.application_status,
                createdAt: new Date(p.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
            }));

        const mappedNotifs = (notifRows || []).map(n => ({
            id: n.id,
            userId: n.recipient_id,
            title: n.notif_type === 'application' ? 'Yeni Üst Yetkili Başvurusu' :
                   n.notif_type === 'app_approved' ? 'Üst Yetkili Başvurunuz Onaylandı!' :
                   n.notif_type === 'app_rejected' ? 'Üst Yetkili Başvurunuz Reddedildi' :
                   n.notif_type === 'comment' ? 'Yeni Yorum / Yanıt' : 'Yeni Oy / Beğeni',
            message: n.message,
            targetType: n.target_post_id ? 'article' : (n.notif_type.startsWith('app') ? 'members' : 'none'),
            targetId: n.target_post_id || null,
            read: Boolean(n.is_read),
            createdAt: new Date(n.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
        }));

        const keepCurrentUser = state.appData.currentUserId && mappedUsers.some(u => u.id === state.appData.currentUserId)
            ? state.appData.currentUserId
            : null;

        state.appData = Object.assign({}, state.appData, {
            users: mappedUsers,
            currentUserId: keepCurrentUser,
            articles: mappedArticles,
            questions: mappedQuestions,
            authorityRequests: mappedRequests,
            notifications: mappedNotifs
        });

        state.supabaseOnline = true;
        setDbStatus('online', 'Supabase Aktif');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.appData));
        renderAll();
    } catch (err) {
        console.warn('Supabase senkronizasyon uyarısı:', err.message);
        state.supabaseOnline = false;
        setDbStatus('fallback', 'Yerel Mod (SQL Bekleniyor)');
    }
}
