// ==========================================
// 6. MAKALELER, TAM EKRAN OKUYUCU VE SORU-CEVAP MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    getCurrentUser,
    isAuthority,
    getRoleBadgeText,
    showToast,
    openModal,
    closeModal
} from './utils.js';
import { sbFetch, saveData, pushNotification } from './db.js';
import { switchSection, clearSingleImage, renderGalleryPreviewList } from './ui.js';
import { requireAuth, openAuthModal } from './auth.js';

// --- Makale Oluşturma, Oylama ve Yorumlar ---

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
    openArticleModal();
}

export function openArticleModal() {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;
    clearSingleImage('article');
    state.tempArticleGallery = [];
    renderGalleryPreviewList();
    const disp = document.getElementById('art-author-display');
    if (disp) disp.value = `${user.fullName} (${getRoleBadgeText(user.role)})`;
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

    const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];
    const references = refsRaw ? refsRaw.split('\n').map(r => r.trim()).filter(Boolean) : [];
    const readTime = Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 180));

    let createdPostId = 'art_' + Date.now();
    if (state.supabaseOnline) {
        try {
            const inserted = await sbFetch('posts', '', {
                method: 'POST',
                body: JSON.stringify({
                    kind: 'article',
                    title,
                    category,
                    summary,
                    body,
                    sources: refsRaw,
                    cover_image: state.tempArticleImage || '',
                    gallery_images: [...state.tempArticleGallery],
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                createdPostId = inserted[0].id;
            }
        } catch (err) {
            console.warn('Makale Supabase kaydı uyarısı:', err.message);
        }
    }

    state.appData.articles.unshift({
        id: createdPostId,
        category,
        authorId: user.id,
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
        if (state.supabaseOnline) {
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
        if (state.supabaseOnline) {
            sbFetch('votes', `?post_id=eq.${encodeURIComponent(art.id)}&user_id=eq.${encodeURIComponent(user.id)}`, {
                method: 'DELETE'
            }).catch(err => console.warn('Oy silme uyarısı:', err.message));
        }
        showToast('Oyunuz geri çekildi.');
    }
    saveData();
    if (state.currentReadingArticleId === articleId) updateReaderLikeButton(art);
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

    if (state.supabaseOnline) {
        try {
            await sbFetch('comments', '', {
                method: 'POST',
                body: JSON.stringify({
                    post_id: art.id,
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                    content: text
                })
            });
        } catch (err) {
            console.warn('Yorum Supabase kaydı uyarısı:', err.message);
        }
    }

    art.comments.push({
        id: 'cmt_' + Date.now(),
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

// --- Tam Ekran Makale Okuyucu ---

export function openArticleReader(articleId) {
    const art = state.appData.articles.find(a => a.id === articleId);
    if (!art) return;
    state.currentReadingArticleId = articleId;

    document.getElementById('reader-category').textContent = art.category;
    document.getElementById('reader-title').textContent = art.title;
    document.getElementById('reader-meta').textContent = `${art.author} • ${art.createdAt} • ${art.readTime} dk okuma`;
    document.getElementById('reader-summary').textContent = art.summary;

    const fig = document.getElementById('reader-image-figure');
    if (art.imageUrl) {
        document.getElementById('reader-image').src = art.imageUrl;
        document.getElementById('reader-image-caption').textContent = art.imageCaption || '';
        fig.classList.remove('hidden');
    } else {
        fig.classList.add('hidden');
    }

    const bodyEl = document.getElementById('reader-body');
    bodyEl.innerHTML = '';
    art.body.split('\n').filter(p => p.trim() !== '').forEach(para => {
        const p = document.createElement('p');
        p.textContent = para;
        bodyEl.appendChild(p);
    });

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

    // Yorumlar
    const comments = Array.isArray(art.comments) ? art.comments : [];
    document.getElementById('reader-comments-count').textContent = comments.length;
    const cList = document.getElementById('reader-comments-list');
    cList.innerHTML = comments.length === 0
        ? `<p class="text-xs text-slate-500 italic">Bu makaleye henüz yorum yapılmadı.</p>`
        : comments.map(c => `
            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800">
                <div class="flex items-center justify-between text-xs mb-1">
                    <span class="font-bold text-emerald-700 dark:text-emerald-400">${escapeHTML(c.author)}</span>
                    <span class="text-slate-400">${escapeHTML(c.createdAt)}</span>
                </div>
                <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-300">${escapeHTML(c.text)}</p>
            </div>
        `).join('');

    const user = getCurrentUser();
    const formSlot = document.getElementById('reader-comment-form-slot');
    if (user) {
        formSlot.innerHTML = `
            <form onsubmit="submitArticleComment(event, '${art.id}')" class="flex flex-col sm:flex-row gap-2">
                <textarea name="commentText" rows="2" required placeholder="${escapeHTML(user.fullName)} olarak yorumunuzu yazın..." class="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-emerald-500"></textarea>
                <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shrink-0">Yorum Gönder</button>
            </form>
        `;
    } else {
        formSlot.innerHTML = `
            <button type="button" onclick="closeModal('modal-reader'); openAuthModal('login', 'Makaleye yorum yazmak için giriş yapmalısınız.');" class="w-full py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500">
                Yorum yapmak için giriş yapın veya üye olun
            </button>
        `;
    }

    updateReaderLikeButton(art);
    openModal('modal-reader');
}

export function updateReaderLikeButton(art) {
    const user = getCurrentUser();
    const likedBy = Array.isArray(art.likedBy) ? art.likedBy : [];
    const hasLiked = user && likedBy.includes(user.id);
    const btn = document.getElementById('reader-like-btn');
    btn.textContent = `${hasLiked ? 'Beğenildi' : 'Beğen'} (${likedBy.length})`;
    btn.className = hasLiked
        ? 'px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white'
        : 'px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50';
}

// --- Soru-Cevap (Q&A) ---

export function openQuestionModal() {
    const user = getCurrentUser();
    if (!user) return;
    clearSingleImage('question');
    const disp = document.getElementById('q-author-display');
    if (disp) disp.value = `${user.fullName} (${user.academicTitle})`;
    openModal('modal-question');
}

export async function submitQuestion(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;

    const category = document.getElementById('q-category').value;
    const title = document.getElementById('q-title').value.trim();
    const detail = document.getElementById('q-detail').value.trim();

    let createdQId = 'q_' + Date.now();
    if (state.supabaseOnline) {
        try {
            const inserted = await sbFetch('posts', '', {
                method: 'POST',
                body: JSON.stringify({
                    kind: 'question',
                    title,
                    category,
                    summary: detail.slice(0, 180),
                    body: detail,
                    cover_image: state.tempQuestionImage || '',
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader')
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                createdQId = inserted[0].id;
            }
        } catch (err) {
            console.warn('Soru Supabase kaydı uyarısı:', err.message);
        }
    }

    state.appData.questions.unshift({
        id: createdQId,
        category,
        authorId: user.id,
        author: `${user.fullName} (${user.academicTitle})`,
        title,
        detail,
        imageUrl: state.tempQuestionImage || null,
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
        if (state.supabaseOnline) {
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
        if (state.supabaseOnline) {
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

    if (state.supabaseOnline) {
        try {
            await sbFetch('comments', '', {
                method: 'POST',
                body: JSON.stringify({
                    post_id: q.id,
                    author_id: user.id,
                    author_name: user.fullName,
                    author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                    content: text
                })
            });
        } catch (err) {
            console.warn('Yanıt Supabase kaydı uyarısı:', err.message);
        }
    }

    q.answers.push({
        id: 'ans_' + Date.now(),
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
