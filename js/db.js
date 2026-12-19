// ==========================================
// 4. VERİTABANI (SUPABASE REST) VE TAM SENKRONİZASYON MODÜLÜ
// ==========================================

import {
    STORAGE_KEY,
    PREFS_KEY,
    SUPABASE_PUBLISHABLE_KEY,
    REST_BASE,
    DEFAULT_SITE_CONFIG,
    INITIAL_STATE,
    state
} from './config.js';
import {
    isValidUUID,
    getCurrentUser,
    isFounder,
    applySiteBranding,
    showToast
} from './utils.js';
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

// JSONB gallery_images içinde geriye dönük uyumlu meta veri paketleme
export function packGalleryWithMeta(galleryList = [], metaObj = {}) {
    const cleanImages = (Array.isArray(galleryList) ? galleryList : []).filter(item => item && !item._kb_meta && item.url);
    return [...cleanImages, Object.assign({ _kb_meta: true }, metaObj)];
}

export function unpackGalleryAndMeta(rawGallery) {
    const arr = Array.isArray(rawGallery) ? rawGallery : [];
    const images = [];
    let meta = {};
    arr.forEach(item => {
        if (item && typeof item === 'object' && item._kb_meta) {
            meta = Object.assign({}, item);
            delete meta._kb_meta;
        } else if (item && item.url) {
            images.push(item);
        }
    });
    return { images, meta };
}

export function loadUserPrefs() {
    try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (raw) {
            const p = JSON.parse(raw);
            state.bookmarks = Array.isArray(p.bookmarks) ? p.bookmarks : [];
            state.completedLessons = Array.isArray(p.completedLessons) ? p.completedLessons : [];
            state.quizScores = (p.quizScores && typeof p.quizScores === 'object') ? p.quizScores : {};
            state.readerFontSize = Number(p.readerFontSize) || 16;
        }
    } catch (err) {
        console.warn('Kullanıcı tercihleri okunamadı:', err);
    }
}

export function saveUserPrefs() {
    try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({
            bookmarks: state.bookmarks,
            completedLessons: state.completedLessons,
            quizScores: state.quizScores,
            readerFontSize: state.readerFontSize
        }));
    } catch (err) {
        console.warn('Tercih kaydı uyarısı:', err);
    }
}

export function loadData() {
    loadUserPrefs();
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const p = JSON.parse(raw);
            const mergedSiteConfig = Object.assign(
                JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG)),
                p.siteConfig || {}
            );
            mergedSiteConfig.announcement = Object.assign({}, DEFAULT_SITE_CONFIG.announcement, p.siteConfig?.announcement || {});
            mergedSiteConfig.heroSpotlight = Object.assign({}, DEFAULT_SITE_CONFIG.heroSpotlight, p.siteConfig?.heroSpotlight || {});
            if (!Array.isArray(mergedSiteConfig.customCategories)) mergedSiteConfig.customCategories = [];
            if (!Array.isArray(mergedSiteConfig.customSections)) mergedSiteConfig.customSections = [];
            if (!Array.isArray(mergedSiteConfig.customBlocks)) mergedSiteConfig.customBlocks = [];
            if (!mergedSiteConfig.memberBadges) mergedSiteConfig.memberBadges = {};
            if (!Array.isArray(mergedSiteConfig.suspendedUsers)) mergedSiteConfig.suspendedUsers = [];

            return {
                users: Array.isArray(p.users) ? p.users : [],
                currentUserId: p.currentUserId || null,
                articles: Array.isArray(p.articles) ? p.articles : [],
                questions: Array.isArray(p.questions) ? p.questions : [],
                dictionary: Array.isArray(p.dictionary) ? p.dictionary : [],
                lessons: Array.isArray(p.lessons) ? p.lessons : [],
                events: Array.isArray(p.events) ? p.events : [],
                quizzes: Array.isArray(p.quizzes) ? p.quizzes : [],
                polls: Array.isArray(p.polls) ? p.polls : [],
                customItems: Array.isArray(p.customItems) ? p.customItems : [],
                authorityRequests: Array.isArray(p.authorityRequests) ? p.authorityRequests : [],
                notifications: Array.isArray(p.notifications) ? p.notifications : [],
                siteConfig: mergedSiteConfig,
                siteConfigPostId: p.siteConfigPostId || null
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
    applySiteBranding();
    renderAll();
}

export async function createSupabasePost(postPayload) {
    if (!state.supabaseOnline || !isValidUUID(postPayload.author_id)) return null;
    try {
        const inserted = await sbFetch('posts', '', {
            method: 'POST',
            body: JSON.stringify(postPayload)
        });
        if (Array.isArray(inserted) && inserted[0]?.id) {
            return inserted[0].id;
        }
    } catch (err) {
        console.warn(`Supabase POST (${postPayload.kind}) uyarısı:`, err.message);
    }
    return null;
}

export async function updateSupabasePost(postId, patchPayload) {
    if (!state.supabaseOnline || !isValidUUID(postId)) return false;
    try {
        await sbFetch('posts', `?id=eq.${encodeURIComponent(postId)}`, {
            method: 'PATCH',
            body: JSON.stringify(patchPayload)
        });
        return true;
    } catch (err) {
        console.warn('Supabase PATCH uyarısı:', err.message);
        return false;
    }
}

export async function deleteSupabasePost(postId) {
    if (!state.supabaseOnline || !isValidUUID(postId)) return false;
    try {
        await sbFetch('posts', `?id=eq.${encodeURIComponent(postId)}`, {
            method: 'DELETE'
        });
        return true;
    } catch (err) {
        console.warn('Supabase DELETE post uyarısı:', err.message);
        return false;
    }
}

export async function deleteSupabaseComment(commentId) {
    if (!state.supabaseOnline || !isValidUUID(commentId)) return false;
    try {
        await sbFetch('comments', `?id=eq.${encodeURIComponent(commentId)}`, {
            method: 'DELETE'
        });
        return true;
    } catch (err) {
        console.warn('Supabase DELETE comment uyarısı:', err.message);
        return false;
    }
}

// Kurucu site yapılandırmasını (özel sekmeler, özel bloklar, tema, duyuru, kategoriler, rozetler) buluta kaydet
export async function persistSiteConfig() {
    saveData();
    const user = getCurrentUser();
    if (!state.supabaseOnline || !user || !isFounder(user) || !isValidUUID(user.id)) return;

    const cfgJson = JSON.stringify(state.appData.siteConfig);
    const payload = {
        kind: 'site_config',
        title: 'Kreatif Bilim Site Yapılandırması',
        category: 'SYSTEM',
        summary: 'Kurucu Stüdyosu bulut yapılandırma kaydı',
        body: cfgJson,
        sources: '',
        cover_image: '',
        gallery_images: [{ _kb_meta: true, updatedAt: Date.now() }],
        author_id: user.id,
        author_name: user.fullName,
        author_role: 'founder'
    };

    try {
        if (state.appData.siteConfigPostId && isValidUUID(state.appData.siteConfigPostId)) {
            await sbFetch('posts', `?id=eq.${encodeURIComponent(state.appData.siteConfigPostId)}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    body: cfgJson,
                    gallery_images: [{ _kb_meta: true, updatedAt: Date.now() }]
                })
            });
        } else {
            const inserted = await sbFetch('posts', '', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                state.appData.siteConfigPostId = inserted[0].id;
                localStorage.setItem(STORAGE_KEY, JSON.stringify(state.appData));
            }
        }
    } catch (err) {
        console.warn('Site yapılandırması Supabase kaydı uyarısı:', err.message);
    }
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

    if (state.supabaseOnline && isValidUUID(userId)) {
        const dbPayload = {
            recipient_id: userId,
            actor_id: isValidUUID(actorId) ? actorId : null,
            actor_name: actorName,
            notif_type: notifType,
            message: `${title}: ${message}`,
            target_post_id: isValidUUID(targetId) ? targetId : null,
            is_read: false
        };
        sbFetch('notifications', '', {
            method: 'POST',
            body: JSON.stringify(dbPayload)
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
            const roleLabel = c.author_role === 'founder' ? 'Kurucu' : c.author_role === 'upper_admin' ? 'Üst Yetkili' : 'Okuyucu Üye';
            commentsByPost[c.post_id].push({
                id: c.id,
                authorId: c.author_id,
                author: `${c.author_name} (${roleLabel})`,
                responder: `${c.author_name} • ${roleLabel}`,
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
        const mappedDictionary = [];
        const mappedLessons = [];
        const mappedEvents = [];
        const mappedQuizzes = [];
        const mappedPolls = [];
        const mappedCustomItems = [];
        let loadedSiteConfig = null;
        let loadedSiteConfigPostId = null;

        (postsRows || []).forEach(post => {
            const { images, meta } = unpackGalleryAndMeta(post.gallery_images);
            const authorBadge = post.author_role === 'founder'
                ? 'Kurucu (Baş Yetkili)'
                : post.author_role === 'upper_admin'
                    ? 'Üst Yetkili'
                    : 'Okuyucu Üye';

            const baseItem = {
                id: post.id,
                category: post.category,
                authorId: post.author_id,
                authorName: post.author_name,
                author: `${post.author_name} • ${authorBadge}`,
                title: post.title,
                likedBy: votesByPost[post.id] || [],
                createdAt: new Date(post.created_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
                timestamp: new Date(post.created_at).getTime()
            };

            if (post.kind === 'site_config') {
                if (!loadedSiteConfig) {
                    try {
                        const parsedCfg = JSON.parse(post.body || '{}');
                        loadedSiteConfig = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG)), parsedCfg);
                        loadedSiteConfig.announcement = Object.assign({}, DEFAULT_SITE_CONFIG.announcement, parsedCfg.announcement || {});
                        loadedSiteConfig.heroSpotlight = Object.assign({}, DEFAULT_SITE_CONFIG.heroSpotlight, parsedCfg.heroSpotlight || {});
                        if (!Array.isArray(loadedSiteConfig.customCategories)) loadedSiteConfig.customCategories = [];
                        if (!Array.isArray(loadedSiteConfig.customSections)) loadedSiteConfig.customSections = [];
                        if (!Array.isArray(loadedSiteConfig.customBlocks)) loadedSiteConfig.customBlocks = [];
                        if (!loadedSiteConfig.memberBadges) loadedSiteConfig.memberBadges = {};
                        if (!Array.isArray(loadedSiteConfig.suspendedUsers)) loadedSiteConfig.suspendedUsers = [];
                        loadedSiteConfigPostId = post.id;
                    } catch (e) {
                        console.warn('site_config JSON ayrıştırma uyarısı:', e);
                    }
                }
                return;
            }

            if (post.kind === 'article') {
                const refs = (post.sources || '').split('\n').map(s => s.trim()).filter(Boolean);
                const wordCount = (post.body || '').split(/\s+/).filter(Boolean).length;
                mappedArticles.push(Object.assign(baseItem, {
                    summary: post.summary,
                    body: post.body,
                    imageUrl: post.cover_image || null,
                    imageCaption: meta.imageCaption || '',
                    gallery: images,
                    tags: Array.isArray(meta.tags) ? meta.tags : [],
                    references: refs,
                    editorPick: Boolean(meta.editorPick),
                    pinned: Boolean(meta.pinned),
                    seriesName: meta.seriesName || '',
                    comments: commentsByPost[post.id] || [],
                    readTime: Math.max(1, Math.ceil(wordCount / 180))
                }));
            } else if (post.kind === 'question') {
                mappedQuestions.push(Object.assign(baseItem, {
                    detail: post.body || post.summary,
                    imageUrl: post.cover_image || null,
                    acceptedAnswerId: meta.acceptedAnswerId || null,
                    answers: commentsByPost[post.id] || []
                }));
            } else if (post.kind === 'dictionary') {
                mappedDictionary.push({
                    id: post.id,
                    term: post.title,
                    category: post.category,
                    definition: post.body,
                    englishTerm: meta.englishTerm || '',
                    etymology: meta.etymology || post.sources || '',
                    authorId: post.author_id,
                    author: post.author_name,
                    createdAt: baseItem.createdAt
                });
            } else if (post.kind === 'lesson') {
                mappedLessons.push({
                    id: post.id,
                    category: post.category,
                    level: meta.level || post.summary || 'Giriş Seviyesi',
                    duration: meta.duration || '15 dk',
                    title: post.title,
                    desc: post.summary,
                    content: post.body,
                    references: post.sources || '',
                    authorId: post.author_id,
                    author: post.author_name,
                    createdAt: baseItem.createdAt
                });
            } else if (post.kind === 'event') {
                mappedEvents.push({
                    id: post.id,
                    title: post.title,
                    date: meta.date || post.summary || '',
                    time: meta.time || '',
                    location: meta.location || post.category || '',
                    eventType: meta.eventType || 'Seminer',
                    joinUrl: post.sources || meta.joinUrl || '',
                    desc: post.body,
                    organizerId: post.author_id,
                    organizer: post.author_name,
                    attendees: votesByPost[post.id] || []
                });
            } else if (post.kind === 'quiz') {
                mappedQuizzes.push({
                    id: post.id,
                    title: post.title,
                    category: post.category,
                    description: post.summary,
                    difficulty: meta.difficulty || 'Orta',
                    questions: Array.isArray(meta.questions) ? meta.questions : [],
                    authorId: post.author_id,
                    author: post.author_name,
                    likedBy: votesByPost[post.id] || [],
                    createdAt: baseItem.createdAt
                });
            } else if (post.kind === 'poll') {
                // Anket oylarını comments tablosundaki JSON oy kayıtlarından veya meta üzerinden birleştir
                const pollComments = commentsByPost[post.id] || [];
                const options = Array.isArray(meta.options) ? meta.options.map(o => ({
                    id: o.id,
                    text: o.text,
                    voterIds: Array.isArray(o.voterIds) ? [...o.voterIds] : []
                })) : [];
                // Her kullanıcının en son oyunu uygula
                const latestVoteByUser = {};
                pollComments.forEach(c => {
                    if (c.text && c.text.startsWith('POLL_VOTE:')) {
                        const optId = c.text.replace('POLL_VOTE:', '').trim();
                        if (c.authorId) latestVoteByUser[c.authorId] = optId;
                    }
                });
                Object.entries(latestVoteByUser).forEach(([uid, optId]) => {
                    options.forEach(o => {
                        o.voterIds = o.voterIds.filter(id => id !== uid);
                        if (o.id === optId) o.voterIds.push(uid);
                    });
                });
                mappedPolls.push({
                    id: post.id,
                    question: post.title,
                    category: post.category,
                    description: post.summary !== '-' ? post.summary : '',
                    options,
                    authorId: post.author_id,
                    author: post.author_name,
                    createdAt: baseItem.createdAt
                });
            } else if (post.kind === 'custom_item') {
                const wordCount = (post.body || '').split(/\s+/).filter(Boolean).length;
                mappedCustomItems.push(Object.assign(baseItem, {
                    sectionId: meta.sectionId || post.category,
                    badge: meta.badge || post.category,
                    summary: post.summary,
                    body: post.body,
                    imageUrl: post.cover_image || null,
                    imageCaption: meta.imageCaption || '',
                    externalUrl: post.sources || meta.externalUrl || '',
                    pinned: Boolean(meta.pinned),
                    comments: commentsByPost[post.id] || [],
                    readTime: Math.max(1, Math.ceil(wordCount / 180))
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
                   n.notif_type === 'solution' ? 'Yanıtınız Doğrulanmış Çözüm Seçildi!' :
                   n.notif_type === 'badge' ? 'Yeni Özel Rozet / Unvan!' :
                   n.notif_type === 'comment' ? 'Yeni Yorum / Yanıt' : 'Yeni Oy / Etkileşim',
            message: n.message,
            targetType: n.target_post_id ? 'article' : (n.notif_type.startsWith('app') || n.notif_type === 'badge' ? 'members' : 'none'),
            targetId: n.target_post_id || null,
            read: Boolean(n.is_read),
            createdAt: new Date(n.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
        }));

        const keepCurrentUser = state.appData.currentUserId && mappedUsers.some(u => u.id === state.appData.currentUserId)
            ? state.appData.currentUserId
            : null;

        // Yerel bellekte henüz buluta gönderilmemiş eski sözlük/ders/etkinlik kayıtlarını koru
        const localOnlyDict = (state.appData.dictionary || []).filter(d => !isValidUUID(d.id));
        const localOnlyLessons = (state.appData.lessons || []).filter(l => !isValidUUID(l.id));
        const localOnlyEvents = (state.appData.events || []).filter(ev => !isValidUUID(ev.id));

        state.appData = Object.assign({}, state.appData, {
            users: mappedUsers,
            currentUserId: keepCurrentUser,
            articles: mappedArticles,
            questions: mappedQuestions,
            dictionary: [...mappedDictionary, ...localOnlyDict],
            lessons: [...mappedLessons, ...localOnlyLessons],
            events: [...mappedEvents, ...localOnlyEvents],
            quizzes: mappedQuizzes,
            polls: mappedPolls,
            customItems: mappedCustomItems,
            authorityRequests: mappedRequests,
            notifications: mappedNotifs,
            siteConfig: loadedSiteConfig || state.appData.siteConfig || JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG)),
            siteConfigPostId: loadedSiteConfigPostId || state.appData.siteConfigPostId || null
        });

        state.supabaseOnline = true;
        setDbStatus('online', 'Supabase Aktif');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.appData));
        applySiteBranding();
        renderAll();
    } catch (err) {
        console.warn('Supabase senkronizasyon uyarısı:', err.message);
        state.supabaseOnline = false;
        setDbStatus('fallback', 'Yerel Mod');
    }
}
