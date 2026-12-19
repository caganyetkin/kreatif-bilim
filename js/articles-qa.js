// ==========================================
// 6. ZENGİN MAKALELER, GELİŞMİŞ OKUYUCU (TTS, İÇİNDEKİLER, KAYNAKÇA) VE ÇÖZÜMLÜ SORU-CEVAP MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    isValidUUID,
    getCurrentUser,
    isFounder,
    isAuthority,
    canManageContent,
    getRoleBadgeText,
    renderRichMarkdown,
    extractHeadings,
    insertMarkdownAtCursor,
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
import {
    switchSection,
    clearSingleImage,
    renderGalleryPreviewList,
    syncCategorySelects
} from './ui.js';
import { requireAuth, openAuthModal } from './auth.js';

// --- Zengin Metin Editör Araç Çubuğu & Canlı Önizleme ---

export function handleEditorToolbar(textareaId, action) {
    if (action === 'h2') {
        insertMarkdownAtCursor(textareaId, '\n## ', '\n', 'Alt Başlık');
    } else if (action === 'h3') {
        insertMarkdownAtCursor(textareaId, '\n### ', '\n', 'Bölüm Başlığı');
    } else if (action === 'bold') {
        insertMarkdownAtCursor(textareaId, '**', '**', 'kalın terim');
    } else if (action === 'italic') {
        insertMarkdownAtCursor(textareaId, '*', '*', 'vurgulu ifade');
    } else if (action === 'callout') {
        insertMarkdownAtCursor(textareaId, '\n> [!BİLGİ] ', '\n', 'Önemli bilimsel bulgu veya metodolojik not...');
    } else if (action === 'quote') {
        insertMarkdownAtCursor(textareaId, '\n> ', '\n', 'Bilimsel alıntı metni...');
    } else if (action === 'ul') {
        insertMarkdownAtCursor(textareaId, '\n- ', '\n', 'Madde açıklaması');
    } else if (action === 'code') {
        insertMarkdownAtCursor(textareaId, '`', '`', 'E = mc^2');
    }
}

export function toggleArticlePreview() {
    const bodyEl = document.getElementById('art-body');
    const prevBox = document.getElementById('art-body-preview');
    const btn = document.getElementById('art-preview-toggle-btn');
    if (!bodyEl || !prevBox) return;

    const showingPreview = !prevBox.classList.contains('hidden');
    if (showingPreview) {
        prevBox.classList.add('hidden');
        bodyEl.classList.remove('hidden');
        if (btn) btn.textContent = 'Önizleme';
    } else {
        prevBox.innerHTML = renderRichMarkdown(bodyEl.value || 'Önizlenecek içerik yok.');
        bodyEl.classList.add('hidden');
        prevBox.classList.remove('hidden');
        if (btn) btn.textContent = 'Düzenlemeye Dön';
    }
}

// --- Makale Oluşturma, Düzenleme, Sabitleme ve Silme ---

export function handleWriteArticleClick() {
    const user = getCurrentUser();
    if (!user) {
        return openAuthModal('login', 'Makale yayımlamak için giriş yapın. (Yalnızca Kurucu ve Üst Yetkililer makale yazabilir.)');
    }
    if (!isAuthority(user)) {
        showToast('Makale yayımlama yetkisi yalnızca Kurucu ve Üst Yetkililere aittir. Başvuru ekranına yönlendiriliyorsunuz.');
        switchSection('members');
        return;
    }
    openArticleModal(null);
}

export function openArticleModal(editArticleId = null) {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    syncCategorySelects();

    const prevBox = document.getElementById('art-body-preview');
    const bodyEl = document.getElementById('art-body');
    const prevBtn = document.getElementById('art-preview-toggle-btn');
    if (prevBox) prevBox.classList.add('hidden');
    if (bodyEl) bodyEl.classList.remove('hidden');
    if (prevBtn) prevBtn.textContent = 'Önizleme';

    const modalTitle = document.getElementById('art-modal-heading');
    const submitBtn = document.getElementById('art-submit-btn');
    const disp = document.getElementById('art-author-display');

    if (editArticleId) {
        const art = state.appData.articles.find(a => a.id === editArticleId);
        if (!art || !canManageContent(art.authorId, user)) {
            showToast('Bu makaleyi düzenleme yetkiniz bulunmuyor.');
            return;
        }
        state.editingArticleId = editArticleId;
        if (modalTitle) modalTitle.textContent = 'Bilimsel Makaleyi Düzenle';
        if (submitBtn) submitBtn.textContent = 'Değişiklikleri Kaydet';
        if (disp) disp.value = art.author;

        document.getElementById('art-category').value = art.category;
        document.getElementById('art-title').value = art.title;
        document.getElementById('art-summary').value = art.summary;
        document.getElementById('art-body').value = art.body;
        document.getElementById('art-image-caption').value = art.imageCaption || '';
        document.getElementById('art-tags').value = (art.tags || []).join(', ');
        document.getElementById('art-references').value = (art.references || []).join('\n');
        document.getElementById('art-editor-pick').checked = Boolean(art.editorPick);

        const pinCheck = document.getElementById('art-pinned');
        if (pinCheck) pinCheck.checked = Boolean(art.pinned);

        const seriesInp = document.getElementById('art-series');
        if (seriesInp) seriesInp.value = art.seriesName || '';

        if (art.imageUrl) {
            state.tempArticleImage = art.imageUrl;
            document.getElementById('art-image-preview').src = art.imageUrl;
            document.getElementById('art-image-preview-box').classList.remove('hidden');
        } else {
            clearSingleImage('article');
        }

        state.tempArticleGallery = Array.isArray(art.gallery) ? art.gallery.map(g => ({ ...g })) : [];
        renderGalleryPreviewList();
    } else {
        state.editingArticleId = null;
        if (modalTitle) modalTitle.textContent = 'Yeni Bilimsel Makale Yayımla';
        if (submitBtn) submitBtn.textContent = 'Makaleyi Yayımla';
        if (disp) disp.value = `${user.fullName} (${getRoleBadgeText(user.role)})`;

        const form = document.getElementById('form-article');
        if (form) form.reset();
        clearSingleImage('article');
        state.tempArticleGallery = [];
        renderGalleryPreviewList();
    }

    openModal('modal-article');
}

export async function submitArticle(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    const category = document.getElementById('art-category').value;
    const title = document.getElementById('art-title').value.trim();
    const summary = document.getElementById('art-summary').value.trim();
    const body = document.getElementById('art-body').value.trim();
    const imageCaption = document.getElementById('art-image-caption').value.trim();
    const tagsRaw = document.getElementById('art-tags').value.trim();
    const refsRaw = document.getElementById('art-references').value.trim();
    const editorPick = document.getElementById('art-editor-pick').checked;
    const pinnedEl = document.getElementById('art-pinned');
    const pinned = pinnedEl ? pinnedEl.checked : false;
    const seriesEl = document.getElementById('art-series');
    const seriesName = seriesEl ? seriesEl.value.trim() : '';

    const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];
    const references = refsRaw ? refsRaw.split('\n').map(r => r.trim()).filter(Boolean) : [];
    const readTime = Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 180));

    const packedGallery = packGalleryWithMeta(state.tempArticleGallery, {
        tags,
        editorPick,
        pinned,
        imageCaption,
        seriesName
    });

    if (state.editingArticleId) {
        const existing = state.appData.articles.find(a => a.id === state.editingArticleId);
        if (!existing || !canManageContent(existing.authorId, user)) return;

        Object.assign(existing, {
            category,
            title,
            summary,
            body,
            imageUrl: state.tempArticleImage || null,
            imageCaption,
            gallery: [...state.tempArticleGallery],
            tags,
            references,
            editorPick,
            pinned,
            seriesName,
            readTime
        });

        await updateSupabasePost(existing.id, {
            title,
            category,
            summary,
            body,
            sources: refsRaw,
            cover_image: state.tempArticleImage || '',
            gallery_images: packedGallery
        });

        const editedId = existing.id;
        state.editingArticleId = null;
        clearSingleImage('article');
        state.tempArticleGallery = [];
        saveData();
        closeModal('modal-article');
        if (state.currentReadingArticleId === editedId) {
            openArticleReader(editedId);
        }
        showToast('Makale başarıyla güncellendi.');
        return;
    }

    const remoteId = await createSupabasePost({
        kind: 'article',
        title,
        category,
        summary,
        body,
        sources: refsRaw,
        cover_image: state.tempArticleImage || '',
        gallery_images: packedGallery,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    const createdPostId = remoteId || ('art_' + Date.now());

    state.appData.articles.unshift({
        id: createdPostId,
        category,
        authorId: user.id,
        authorName: user.fullName,
        author: `${user.fullName} • ${getRoleBadgeText(user.role)}`,
        title,
        summary,
        body,
        imageUrl: state.tempArticleImage || null,
        imageCaption,
        gallery: [...state.tempArticleGallery],
        tags,
        references,
        editorPick,
        pinned,
        seriesName,
        likedBy: [],
        comments: [],
        readTime,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        timestamp: Date.now()
    });

    clearSingleImage('article');
    state.tempArticleGallery = [];
    saveData();
    e.target.reset();
    closeModal('modal-article');
    switchSection('articles');
    showToast('Bilimsel makaleniz yayımlandı.');
}

export async function deleteArticle(articleId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art || !canManageContent(art.authorId, user)) {
        showToast('Bu makaleyi silme yetkiniz yok.');
        return;
    }
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${art.title}" makalesini kalıcı olarak silmek istediğinize emin misiniz?`)) {
        return;
    }

    state.appData.articles = state.appData.articles.filter(a => a.id !== articleId);
    await deleteSupabasePost(articleId);
    if (state.currentReadingArticleId === articleId) {
        closeModal('modal-reader');
    }
    saveData();
    showToast('Makale arşivden silindi.');
}

export async function toggleArticlePin(articleId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;

    art.pinned = !art.pinned;
    await updateSupabasePost(art.id, {
        gallery_images: packGalleryWithMeta(art.gallery, {
            tags: art.tags || [],
            editorPick: Boolean(art.editorPick),
            pinned: art.pinned,
            imageCaption: art.imageCaption || '',
            seriesName: art.seriesName || ''
        })
    });
    saveData();
    showToast(art.pinned ? 'Makale akışın en üstüne sabitlendi.' : 'Makale sabitlemesi kaldırıldı.');
}

export async function toggleArticleEditorPick(articleId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;

    art.editorPick = !art.editorPick;
    await updateSupabasePost(art.id, {
        gallery_images: packGalleryWithMeta(art.gallery, {
            tags: art.tags || [],
            editorPick: art.editorPick,
            pinned: Boolean(art.pinned),
            imageCaption: art.imageCaption || '',
            seriesName: art.seriesName || ''
        })
    });
    saveData();
    showToast(art.editorPick ? 'Editör Seçimi rozeti eklendi.' : 'Editör Seçimi rozeti kaldırıldı.');
}

export function toggleBookmark(articleId, event) {
    if (event) event.stopPropagation();
    const idx = state.bookmarks.indexOf(articleId);
    if (idx === -1) {
        state.bookmarks.push(articleId);
        showToast('Makale okuma listenize kaydedildi.');
    } else {
        state.bookmarks.splice(idx, 1);
        showToast('Makale okuma listenizden çıkarıldı.');
    }
    saveUserPrefs();
    saveData();
    if (state.currentReadingArticleId === articleId) {
        const art = state.appData.articles.find(a => a.id === articleId);
        if (art) updateReaderActionButtons(art);
    }
}

export async function toggleArticleVote(articleId, event) {
    if (event) event.stopPropagation();
    const user = getCurrentUser();
    if (!user) {
        return requireAuth(() => toggleArticleVote(articleId), 'Gönderilere oy vermek için üye girişi yapmanız gerekmektedir.');
    }

    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;
    if (!Array.isArray(art.likedBy)) art.likedBy = [];

    const idx = art.likedBy.indexOf(user.id);
    if (idx === -1) {
        art.likedBy.push(user.id);
        if (state.supabaseOnline && isValidUUID(art.id) && isValidUUID(user.id)) {
            sbFetch('votes', '', {
                method: 'POST',
                body: JSON.stringify({ post_id: art.id, user_id: user.id })
            }).catch(err => console.warn('Oy ekleme uyarısı:', err.message));
        }
        if (art.authorId && art.authorId !== user.id) {
            pushNotification(art.authorId, 'Makalenize Oy Verildi', `${user.fullName}, "${art.title}" makalenizi beğendi.`, 'article', art.id, user.id, user.fullName, 'vote');
        }
        showToast('Makaleye oy verdiniz (+1).');
    } else {
        art.likedBy.splice(idx, 1);
        if (state.supabaseOnline && isValidUUID(art.id) && isValidUUID(user.id)) {
            sbFetch('votes', `?post_id=eq.${encodeURIComponent(art.id)}&user_id=eq.${encodeURIComponent(user.id)}`, {
                method: 'DELETE'
            }).catch(err => console.warn('Oy silme uyarısı:', err.message));
        }
        showToast('Oyunuz geri çekildi.');
    }
    saveData();
    if (state.currentReadingArticleId === articleId) updateReaderActionButtons(art);
}

export function toggleArticleVoteFromReader() {
    if (state.currentReadingArticleId) toggleArticleVote(state.currentReadingArticleId);
}

export async function submitArticleComment(e, articleId) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return requireAuth(null, 'Yorum yazmak için üye girişi yapmanız gerekmektedir.');

    const textarea = e.target.querySelector('textarea[name="commentText"]');
    const text = textarea.value.trim();
    if (!text) return;

    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;
    if (!Array.isArray(art.comments)) art.comments = [];

    let createdCommentId = 'cmt_' + Date.now();
    if (state.supabaseOnline && isValidUUID(art.id) && isValidUUID(user.id)) {
        try {
            const inserted = await sbFetch('comments', '', {
                method: 'POST',
                body: JSON.stringify({
                    post_id: art.id,
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                    content: text
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                createdCommentId = inserted[0].id;
            }
        } catch (err) {
            console.warn('Yorum Supabase kaydı uyarısı:', err.message);
        }
    }

    art.comments.push({
        id: createdCommentId,
        authorId: user.id,
        author: `${user.fullName} (${user.academicTitle})`,
        text,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
    });

    if (art.authorId && art.authorId !== user.id) {
        pushNotification(art.authorId, 'Makalenize Yeni Yorum', `${user.fullName}, "${art.title}" makalenize yorum yaptı.`, 'article', art.id, user.id, user.fullName, 'comment');
    }

    saveData();
    openArticleReader(articleId);
    showToast('Yorumunuz eklendi.');
}

export async function deleteArticleComment(articleId, commentId) {
    const user = getCurrentUser();
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art || !Array.isArray(art.comments)) return;
    const cmt = art.comments.find(c => c.id === commentId);
    if (!cmt) return;

    if (!user || (!isFounder(user) && cmt.authorId !== user.id)) {
        showToast('Bu yorumu silme yetkiniz yok.');
        return;
    }

    art.comments = art.comments.filter(c => c.id !== commentId);
    await deleteSupabaseComment(commentId);
    saveData();
    openArticleReader(articleId);
    showToast('Yorum silindi.');
}

// --- Tam Ekran Gelişmiş Makale Okuyucu (TTS, İçindekiler, Kaynakça, Boyut) ---

export function adjustReaderFontSize(delta) {
    state.readerFontSize = Math.min(22, Math.max(14, (state.readerFontSize || 16) + delta));
    saveUserPrefs();
    const bodyEl = document.getElementById('reader-body');
    if (bodyEl) bodyEl.style.fontSize = `${state.readerFontSize}px`;
}

export function scrollToReaderHeading(headingId) {
    const target = document.getElementById(headingId);
    if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

export function toggleArticleTTS() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        showToast('Tarayıcınız sesli okuma özelliğini desteklemiyor.');
        return;
    }
    const art = state.appData.articles.find(a => a.id === state.currentReadingArticleId);
    if (!art) return;

    if (state.ttsSpeaking) {
        window.speechSynthesis.cancel();
        state.ttsSpeaking = false;
        updateReaderActionButtons(art);
        return;
    }

    window.speechSynthesis.cancel();
    const cleanBody = art.body.replace(/[#*`>_~[\]!]/g, ' ');
    const utterance = new SpeechSynthesisUtterance(`${art.title}. ${art.summary}. ${cleanBody}`);
    utterance.lang = 'tr-TR';
    utterance.rate = 1.0;
    utterance.onend = () => {
        state.ttsSpeaking = false;
        updateReaderActionButtons(art);
    };
    utterance.onerror = () => {
        state.ttsSpeaking = false;
        updateReaderActionButtons(art);
    };
    state.ttsSpeaking = true;
    window.speechSynthesis.speak(utterance);
    updateReaderActionButtons(art);
    showToast('Sesli okuma başlatıldı.');
}

export function toggleReaderCitationBox() {
    const box = document.getElementById('reader-citation-box');
    if (box) box.classList.toggle('hidden');
}

export function copyCitationText(format) {
    const art = state.appData.articles.find(a => a.id === state.currentReadingArticleId);
    if (!art) return;
    const authorClean = art.authorName || (art.author || 'Kreatif Bilim').split('•')[0].trim();
    const year = new Date(art.timestamp || Date.now()).getFullYear();
    const siteUrl = typeof window !== 'undefined' && window.location ? window.location.href.split('#')[0] : 'https://caganyetkin.github.io/kreatif-bilim/';

    let textToCopy = '';
    if (format === 'bibtex') {
        const slug = (art.id || 'kb2026').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
        textToCopy = `@misc{kreatifbilim_${slug},\n  author = {${authorClean}},\n  title = {${art.title}},\n  year = {${year}},\n  howpublished = {Kreatif Bilim Popüler Bilim Arşivi},\n  url = {${siteUrl}}\n}`;
    } else {
        textToCopy = `${authorClean}. (${year}). ${art.title}. Kreatif Bilim (${art.category}). Erişim adresi: ${siteUrl}`;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textToCopy).then(() => {
            showToast(`${format.toUpperCase()} kaynakça metni panoya kopyalandı.`);
        }).catch(() => showToast('Kopyalama başarısız oldu.'));
    } else {
        showToast(textToCopy);
    }
}

export function printCurrentArticle() {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
    }
}

export function shareArticle(articleId) {
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;
    const baseUrl = typeof window !== 'undefined' && window.location ? window.location.href.split('#')[0] : 'https://caganyetkin.github.io/kreatif-bilim/';
    const shareUrl = `${baseUrl}#article=${encodeURIComponent(art.id)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(`${art.title} — Kreatif Bilim\n${shareUrl}`).then(() => {
            showToast('Makale paylaşım bağlantısı kopyalandı!');
        });
    } else {
        showToast(shareUrl);
    }
}

export function openArticleReader(articleId) {
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;
    state.currentReadingArticleId = articleId;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        state.ttsSpeaking = false;
    }

    document.getElementById('reader-category').textContent = art.category;
    document.getElementById('reader-title').textContent = art.title;

    const seriesBadge = document.getElementById('reader-series-badge');
    if (seriesBadge) {
        if (art.seriesName) {
            seriesBadge.textContent = `Dizi: ${art.seriesName}`;
            seriesBadge.classList.remove('hidden');
        } else {
            seriesBadge.classList.add('hidden');
        }
    }

    const metaEl = document.getElementById('reader-meta');
    if (art.authorId) {
        metaEl.innerHTML = `<button type="button" onclick="closeModal('modal-reader'); openMemberProfile('${art.authorId}');" class="font-bold kb-text-accent hover:underline">${escapeHTML(art.author)}</button> • ${escapeHTML(art.createdAt)} • ${art.readTime} dk okuma`;
    } else {
        metaEl.textContent = `${art.author} • ${art.createdAt} • ${art.readTime} dk okuma`;
    }

    document.getElementById('reader-summary').textContent = art.summary;

    const fig = document.getElementById('reader-image-figure');
    if (art.imageUrl) {
        document.getElementById('reader-image').src = art.imageUrl;
        document.getElementById('reader-image-caption').textContent = art.imageCaption || '';
        fig.classList.remove('hidden');
    } else {
        fig.classList.add('hidden');
    }

    // Otomatik İçindekiler (Table of Contents)
    const headings = extractHeadings(art.body);
    const tocBox = document.getElementById('reader-toc-box');
    const tocList = document.getElementById('reader-toc-list');
    if (tocBox && tocList) {
        if (headings.length >= 2) {
            tocBox.classList.remove('hidden');
            tocList.innerHTML = headings.map(h => `
                <button type="button" onclick="scrollToReaderHeading('${h.id}')" class="block text-left text-xs hover:underline kb-text-accent ${h.level === 3 ? 'pl-4 opacity-85' : 'font-semibold'}">
                    • ${escapeHTML(h.text)}
                </button>
            `).join('');
        } else {
            tocBox.classList.add('hidden');
        }
    }

    const bodyEl = document.getElementById('reader-body');
    bodyEl.style.fontSize = `${state.readerFontSize || 16}px`;
    bodyEl.innerHTML = renderRichMarkdown(art.body);

    // Akademik Kaynak Göster kutusunu hazırla
    const citBox = document.getElementById('reader-citation-box');
    if (citBox) {
        citBox.classList.add('hidden');
        const authorClean = art.authorName || (art.author || 'Kreatif Bilim').split('•')[0].trim();
        const year = new Date(art.timestamp || Date.now()).getFullYear();
        const apaPreview = document.getElementById('reader-apa-preview');
        if (apaPreview) {
            apaPreview.textContent = `${authorClean}. (${year}). ${art.title}. Kreatif Bilim (${art.category}).`;
        }
    }

    // Galeri
    const galBox = document.getElementById('reader-gallery-box');
    const galGrid = document.getElementById('reader-gallery-grid');
    if (Array.isArray(art.gallery) && art.gallery.length > 0) {
        galBox.classList.remove('hidden');
        galGrid.innerHTML = art.gallery.map(g => `
            <figure class="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                <img src="${g.url}" alt="Ek Görsel" class="w-full h-48 object-cover">
                ${g.caption ? `<figcaption class="p-2 text-xs text-slate-500 italic">${escapeHTML(g.caption)}</figcaption>` : ''}
            </figure>
        `).join('');
    } else {
        galBox.classList.add('hidden');
    }

    // Otomatik Bilim Sözlüğü Kavram Eşleştirici
    const glosBox = document.getElementById('reader-glossary-box');
    const glosList = document.getElementById('reader-glossary-list');
    if (glosBox && glosList) {
        const hay = `${art.title} ${art.summary} ${art.body}`.toLocaleLowerCase('tr-TR');
        const matchedTerms = (state.appData.dictionary || []).filter(d => {
            const needle = (d.term || '').trim().toLocaleLowerCase('tr-TR');
            return needle.length >= 3 && hay.includes(needle);
        }).slice(0, 6);

        if (matchedTerms.length > 0) {
            glosBox.classList.remove('hidden');
            glosList.innerHTML = matchedTerms.map(d => `
                <div class="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-1">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-slate-900 dark:text-white">${escapeHTML(d.term)}</span>
                        ${d.englishTerm ? `<span class="text-[10px] font-mono text-slate-400">${escapeHTML(d.englishTerm)}</span>` : ''}
                    </div>
                    <p class="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHTML(d.definition)}</p>
                </div>
            `).join('');
        } else {
            glosBox.classList.add('hidden');
        }
    }

    // Etiketler
    const tagsEl = document.getElementById('reader-tags');
    tagsEl.innerHTML = (art.tags || []).map(t => `<span class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">#${escapeHTML(t)}</span>`).join('');

    // Kaynakça
    const refBox = document.getElementById('reader-references-box');
    const refList = document.getElementById('reader-references-list');
    refList.innerHTML = '';
    if (art.references && art.references.length > 0) {
        refBox.classList.remove('hidden');
        art.references.forEach(r => {
            const li = document.createElement('li');
            li.textContent = r;
            refList.appendChild(li);
        });
    } else {
        refBox.classList.add('hidden');
    }

    // İlgili Makaleler
    const relBox = document.getElementById('reader-related-box');
    const relGrid = document.getElementById('reader-related-grid');
    if (relBox && relGrid) {
        const related = state.appData.articles
            .filter(a => a.id !== art.id)
            .sort((a, b) => (a.category === art.category ? -1 : 1))
            .slice(0, 2);
        if (related.length > 0) {
            relBox.classList.remove('hidden');
            relGrid.innerHTML = related.map(r => `
                <button type="button" onclick="openArticleReader('${r.id}')" class="text-left p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:border-emerald-500 border border-slate-200 dark:border-slate-800 transition-colors space-y-1">
                    <span class="text-[10px] font-bold kb-text-accent">${escapeHTML(r.category)}</span>
                    <div class="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">${escapeHTML(r.title)}</div>
                    <div class="text-[11px] text-slate-400">${r.readTime} dk okuma</div>
                </button>
            `).join('');
        } else {
            relBox.classList.add('hidden');
        }
    }

    // Yorumlar
    const user = getCurrentUser();
    const comments = Array.isArray(art.comments) ? art.comments : [];
    document.getElementById('reader-comments-count').textContent = comments.length;
    const cList = document.getElementById('reader-comments-list');
    cList.innerHTML = comments.length === 0
        ? `<p class="text-xs text-slate-500 italic">Bu makaleye henüz yorum yapılmadı.</p>`
        : comments.map(c => {
            const canDel = user && (isFounder(user) || (c.authorId && c.authorId === user.id));
            return `
                <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800">
                    <div class="flex items-center justify-between text-xs mb-1 gap-2">
                        <span class="font-bold kb-text-accent">${escapeHTML(c.author)}</span>
                        <div class="flex items-center gap-2">
                            <span class="text-slate-400">${escapeHTML(c.createdAt)}</span>
                            ${canDel ? `<button type="button" onclick="deleteArticleComment('${art.id}', '${c.id}')" class="text-[11px] font-bold text-rose-500 hover:underline">Sil</button>` : ''}
                        </div>
                    </div>
                    <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-300">${escapeHTML(c.text)}</p>
                </div>
            `;
        }).join('');

    const formSlot = document.getElementById('reader-comment-form-slot');
    if (user) {
        formSlot.innerHTML = `
            <form onsubmit="submitArticleComment(event, '${art.id}')" class="flex flex-col sm:flex-row gap-2">
                <textarea name="commentText" rows="2" required placeholder="${escapeHTML(user.fullName)} olarak bilimsel katkınızı yazın..." class="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-emerald-500"></textarea>
                <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold text-white kb-btn-accent shrink-0">Yorum Gönder</button>
            </form>
        `;
    } else {
        formSlot.innerHTML = `
            <button type="button" onclick="closeModal('modal-reader'); openAuthModal('login', 'Makaleye yorum yazmak için giriş yapmalısınız.');" class="w-full py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500">
                Yorum yapmak için giriş yapın veya üye olun
            </button>
        `;
    }

    updateReaderActionButtons(art);
    openModal('modal-reader');

    // Okuma ilerleme çubuğu sıfırlama ve kaydırma takibi
    const modalEl = document.getElementById('modal-reader');
    const progEl = document.getElementById('reader-progress-bar');
    if (modalEl && progEl) {
        modalEl.scrollTop = 0;
        progEl.style.width = '0%';
        modalEl.onscroll = () => {
            const maxScroll = modalEl.scrollHeight - modalEl.clientHeight;
            const pct = maxScroll > 0 ? Math.min(100, Math.round((modalEl.scrollTop / maxScroll) * 100)) : 100;
            progEl.style.width = `${pct}%`;
        };
    }
}

export function updateReaderActionButtons(art) {
    const user = getCurrentUser();
    const likedBy = Array.isArray(art.likedBy) ? art.likedBy : [];
    const hasLiked = user && likedBy.includes(user.id);
    const isSaved = state.bookmarks.includes(art.id);

    const btn = document.getElementById('reader-like-btn');
    if (btn) {
        btn.textContent = `${hasLiked ? '♥ Beğenildi' : '♡ Beğen'} (${likedBy.length})`;
        btn.className = hasLiked
            ? 'px-3 py-1.5 rounded-xl text-xs font-bold kb-btn-accent transition-colors'
            : 'px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 transition-colors';
    }

    const saveBtn = document.getElementById('reader-bookmark-btn');
    if (saveBtn) {
        saveBtn.textContent = isSaved ? '★ Kaydedildi' : '☆ Kaydet';
        saveBtn.className = isSaved
            ? 'px-2.5 py-1.5 rounded-xl text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
            : 'px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    }

    const ttsBtn = document.getElementById('reader-tts-btn');
    if (ttsBtn) {
        ttsBtn.textContent = state.ttsSpeaking ? '⏹ Durdur' : '🔊 Dinle';
        ttsBtn.className = state.ttsSpeaking
            ? 'px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white'
            : 'px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    }

    const manageSlot = document.getElementById('reader-manage-slot');
    if (manageSlot) {
        if (canManageContent(art.authorId, user)) {
            manageSlot.innerHTML = `
                <button type="button" onclick="closeModal('modal-reader'); openArticleModal('${art.id}');" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Düzenle</button>
                <button type="button" onclick="deleteArticle('${art.id}', event)" class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">Sil</button>
            `;
        } else {
            manageSlot.innerHTML = '';
        }
    }
}

export const updateReaderLikeButton = updateReaderActionButtons;

// --- Soru-Cevap (Q&A) + Çözüldü İşaretleme + Düzenle/Sil ---

export function setQAFilter(filter) {
    state.activeQAFilter = filter;
    saveData();
}

export function openQuestionModal(editQuestionId = null) {
    const user = getCurrentUser();
    if (!user) return;
    syncCategorySelects();

    const heading = document.getElementById('q-modal-heading');
    const submitBtn = document.getElementById('q-submit-btn');
    const disp = document.getElementById('q-author-display');

    if (editQuestionId) {
        const q = state.appData.questions.find(item => item.id === editQuestionId);
        if (!q || !canManageContent(q.authorId, user)) return;
        state.editingQuestionId = editQuestionId;
        if (heading) heading.textContent = 'Bilimsel Soruyu Düzenle';
        if (submitBtn) submitBtn.textContent = 'Soruyu Güncelle';
        if (disp) disp.value = q.author;

        document.getElementById('q-category').value = q.category;
        document.getElementById('q-title').value = q.title;
        document.getElementById('q-detail').value = q.detail;
        if (q.imageUrl) {
            state.tempQuestionImage = q.imageUrl;
            document.getElementById('q-image-preview').src = q.imageUrl;
            document.getElementById('q-image-preview-box').classList.remove('hidden');
        } else {
            clearSingleImage('question');
        }
    } else {
        state.editingQuestionId = null;
        if (heading) heading.textContent = 'Bilimsel Soru Sor';
        if (submitBtn) submitBtn.textContent = 'Soruyu Gönder';
        if (disp) disp.value = `${user.fullName} (${user.academicTitle})`;
        const form = document.getElementById('form-question');
        if (form) form.reset();
        clearSingleImage('question');
    }

    openModal('modal-question');
}

export async function submitQuestion(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;

    const category = document.getElementById('q-category').value;
    const title = document.getElementById('q-title').value.trim();
    const detail = document.getElementById('q-detail').value.trim();

    if (state.editingQuestionId) {
        const existing = state.appData.questions.find(q => q.id === state.editingQuestionId);
        if (!existing || !canManageContent(existing.authorId, user)) return;

        Object.assign(existing, {
            category,
            title,
            detail,
            imageUrl: state.tempQuestionImage || null
        });

        await updateSupabasePost(existing.id, {
            title,
            category,
            summary: detail.slice(0, 180),
            body: detail,
            cover_image: state.tempQuestionImage || '',
            gallery_images: packGalleryWithMeta([], { acceptedAnswerId: existing.acceptedAnswerId || null })
        });

        state.editingQuestionId = null;
        clearSingleImage('question');
        saveData();
        closeModal('modal-question');
        showToast('Sorunuz güncellendi.');
        return;
    }

    const remoteQId = await createSupabasePost({
        kind: 'question',
        title,
        category,
        summary: detail.slice(0, 180),
        body: detail,
        cover_image: state.tempQuestionImage || '',
        gallery_images: packGalleryWithMeta([], { acceptedAnswerId: null }),
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader')
    });

    const createdQId = remoteQId || ('q_' + Date.now());

    state.appData.questions.unshift({
        id: createdQId,
        category,
        authorId: user.id,
        authorName: user.fullName,
        author: `${user.fullName} (${user.academicTitle})`,
        title,
        detail,
        imageUrl: state.tempQuestionImage || null,
        acceptedAnswerId: null,
        likedBy: [],
        answers: [],
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    });

    clearSingleImage('question');
    saveData();
    e.target.reset();
    closeModal('modal-question');
    switchSection('qa');
    showToast('Sorunuz yayımlandı.');
}

export async function deleteQuestion(questionId) {
    const user = getCurrentUser();
    const q = state.appData.questions.find(item => item.id === questionId);
    if (!q || !canManageContent(q.authorId, user)) return;

    if (typeof window !== 'undefined' && window.confirm && !window.confirm('Bu soruyu silmek istediğinize emin misiniz?')) {
        return;
    }

    state.appData.questions = state.appData.questions.filter(item => item.id !== questionId);
    await deleteSupabasePost(questionId);
    saveData();
    showToast('Soru silindi.');
}

export async function toggleQuestionVote(questionId) {
    const user = getCurrentUser();
    if (!user) {
        return requireAuth(() => toggleQuestionVote(questionId), 'Sorulara oy vermek için üye girişi yapmanız gerekmektedir.');
    }
    const q = state.appData.questions.find(item => item.id === questionId);
    if (!q) return;
    if (!Array.isArray(q.likedBy)) q.likedBy = [];

    const idx = q.likedBy.indexOf(user.id);
    if (idx === -1) {
        q.likedBy.push(user.id);
        if (state.supabaseOnline && isValidUUID(q.id) && isValidUUID(user.id)) {
            sbFetch('votes', '', {
                method: 'POST',
                body: JSON.stringify({ post_id: q.id, user_id: user.id })
            }).catch(err => console.warn('Soru oyu uyarısı:', err.message));
        }
        if (q.authorId && q.authorId !== user.id) {
            pushNotification(q.authorId, 'Sorunuz Faydalı Bulundu', `${user.fullName}, "${q.title}" sorunuza oy verdi.`, 'question', q.id, user.id, user.fullName, 'vote');
        }
        showToast('Faydalı oyu verildi (+1).');
    } else {
        q.likedBy.splice(idx, 1);
        if (state.supabaseOnline && isValidUUID(q.id) && isValidUUID(user.id)) {
            sbFetch('votes', `?post_id=eq.${encodeURIComponent(q.id)}&user_id=eq.${encodeURIComponent(user.id)}`, {
                method: 'DELETE'
            }).catch(err => console.warn('Soru oyu silme uyarısı:', err.message));
        }
        showToast('Oyunuz geri çekildi.');
    }
    saveData();
}

export async function submitAnswer(e, questionId) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return requireAuth(null, 'Yanıt yazmak için üye girişi yapmanız gerekmektedir.');

    const input = e.target.querySelector('input[name="answerText"]');
    const text = input.value.trim();
    if (!text) return;

    const q = state.appData.questions.find(item => item.id === questionId);
    if (!q) return;

    let createdAnsId = 'ans_' + Date.now();
    if (state.supabaseOnline && isValidUUID(q.id) && isValidUUID(user.id)) {
        try {
            const inserted = await sbFetch('comments', '', {
                method: 'POST',
                body: JSON.stringify({
                    post_id: q.id,
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                    content: text
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                createdAnsId = inserted[0].id;
            }
        } catch (err) {
            console.warn('Yanıt Supabase kaydı uyarısı:', err.message);
        }
    }

    q.answers.push({
        id: createdAnsId,
        authorId: user.id,
        responder: `${user.fullName} • ${user.academicTitle}`,
        text,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
    });

    if (q.authorId && q.authorId !== user.id) {
        pushNotification(q.authorId, 'Sorunuza Yeni Yanıt', `${user.fullName}, "${q.title}" sorunuza yanıt yazdı.`, 'question', q.id, user.id, user.fullName, 'comment');
    }

    saveData();
    showToast('Yanıtınız eklendi.');
}

export async function toggleAcceptAnswer(questionId, answerId) {
    const user = getCurrentUser();
    const q = state.appData.questions.find(item => item.id === questionId);
    if (!q || !user) return;

    if (!isAuthority(user) && q.authorId !== user.id) {
        showToast('Çözüm seçme yetkisi soruyu soran üyeye ve yetkililere aittir.');
        return;
    }

    q.acceptedAnswerId = (q.acceptedAnswerId === answerId) ? null : answerId;

    await updateSupabasePost(q.id, {
        gallery_images: packGalleryWithMeta([], { acceptedAnswerId: q.acceptedAnswerId })
    });

    const acceptedAns = (q.answers || []).find(a => a.id === answerId);
    if (q.acceptedAnswerId && acceptedAns && acceptedAns.authorId && acceptedAns.authorId !== user.id) {
        pushNotification(
            acceptedAns.authorId,
            'Yanıtınız Doğrulanmış Çözüm Seçildi!',
            `"${q.title}" sorusuna verdiğiniz yanıt çözüm olarak işaretlendi (+35 XP).`,
            'question',
            q.id,
            user.id,
            user.fullName,
            'solution'
        );
    }

    saveData();
    showToast(q.acceptedAnswerId ? 'Yanıt doğrulanmış çözüm olarak işaretlendi!' : 'Çözüm işareti kaldırıldı.');
}

export async function deleteQuestionAnswer(questionId, answerId) {
    const user = getCurrentUser();
    const q = state.appData.questions.find(item => item.id === questionId);
    if (!q || !Array.isArray(q.answers)) return;
    const ans = q.answers.find(a => a.id === answerId);
    if (!ans) return;

    if (!user || (!isFounder(user) && ans.authorId !== user.id)) {
        showToast('Bu yanıtı silme yetkiniz yok.');
        return;
    }

    q.answers = q.answers.filter(a => a.id !== answerId);
    if (q.acceptedAnswerId === answerId) {
        q.acceptedAnswerId = null;
        await updateSupabasePost(q.id, {
            gallery_images: packGalleryWithMeta([], { acceptedAnswerId: null })
        });
    }
    await deleteSupabaseComment(answerId);
    saveData();
    showToast('Yanıt silindi.');
}
