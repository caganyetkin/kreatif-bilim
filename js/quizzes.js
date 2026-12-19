// ==========================================
// 8. İNTERAKTİF BİLİM TESTLERİ (QUIZ) VE BİLİMSEL TOPLULUK ANKETLERİ MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    isValidUUID,
    getCurrentUser,
    isFounder,
    isAuthority,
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
    deleteSupabasePost
} from './db.js';
import { syncCategorySelects } from './ui.js';
import { requireAuth } from './auth.js';

let quizDraftQuestions = [];

export function openQuizCreatorModal() {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Bilim testi hazırlama yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }
    syncCategorySelects();
    const form = document.getElementById('form-quiz-creator');
    if (form) form.reset();

    quizDraftQuestions = [
        { q: '', options: ['', '', '', ''], answerIdx: 0, explanation: '' }
    ];
    renderQuizDraftQuestions();
    openModal('modal-quiz-creator');
}

export function addQuizQuestionDraft() {
    syncDraftInputsFromDOM();
    if (quizDraftQuestions.length >= 10) {
        showToast('Bir testte en fazla 10 soru bulunabilir.');
        return;
    }
    quizDraftQuestions.push({ q: '', options: ['', '', '', ''], answerIdx: 0, explanation: '' });
    renderQuizDraftQuestions();
}

export function removeQuizQuestionDraft(idx) {
    syncDraftInputsFromDOM();
    if (quizDraftQuestions.length <= 1) {
        showToast('Testte en az 1 soru yer almalıdır.');
        return;
    }
    quizDraftQuestions.splice(idx, 1);
    renderQuizDraftQuestions();
}

function syncDraftInputsFromDOM() {
    quizDraftQuestions.forEach((item, idx) => {
        const qEl = document.getElementById(`qd-q-${idx}`);
        if (qEl) item.q = qEl.value;
        for (let o = 0; o < 4; o++) {
            const optEl = document.getElementById(`qd-opt-${idx}-${o}`);
            if (optEl) item.options[o] = optEl.value;
        }
        const ansEl = document.getElementById(`qd-ans-${idx}`);
        if (ansEl) item.answerIdx = Number(ansEl.value) || 0;
        const expEl = document.getElementById(`qd-exp-${idx}`);
        if (expEl) item.explanation = expEl.value;
    });
}

export function renderQuizDraftQuestions() {
    const box = document.getElementById('quiz-draft-questions-box');
    if (!box) return;
    box.innerHTML = quizDraftQuestions.map((item, idx) => `
        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold kb-text-accent">Soru ${idx + 1}</span>
                ${quizDraftQuestions.length > 1 ? `<button type="button" onclick="removeQuizQuestionDraft(${idx})" class="text-xs font-bold text-rose-500 hover:underline">Soruyu Kaldır</button>` : ''}
            </div>
            <input type="text" id="qd-q-${idx}" value="${escapeHTML(item.q)}" required placeholder="Soru kökünü yazın..." class="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${[0, 1, 2, 3].map(o => `
                    <input type="text" id="qd-opt-${idx}-${o}" value="${escapeHTML(item.options[o])}" required placeholder="${['A', 'B', 'C', 'D'][o]} Şıkkı" class="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                `).join('')}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Doğru Şık</label>
                    <select id="qd-ans-${idx}" class="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
                        <option value="0" ${item.answerIdx === 0 ? 'selected' : ''}>A Şıkkı</option>
                        <option value="1" ${item.answerIdx === 1 ? 'selected' : ''}>B Şıkkı</option>
                        <option value="2" ${item.answerIdx === 2 ? 'selected' : ''}>C Şıkkı</option>
                        <option value="3" ${item.answerIdx === 3 ? 'selected' : ''}>D Şıkkı</option>
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-500 mb-1">Bilimsel Açıklama (Çözüm Notu)</label>
                    <input type="text" id="qd-exp-${idx}" value="${escapeHTML(item.explanation)}" placeholder="Yanıt sonrası gösterilecek açıklama..." class="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                </div>
            </div>
        </div>
    `).join('');
}

export async function submitNewQuiz(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    syncDraftInputsFromDOM();
    const title = document.getElementById('quiz-title').value.trim();
    const category = document.getElementById('quiz-category').value;
    const difficulty = document.getElementById('quiz-difficulty').value;
    const description = document.getElementById('quiz-desc').value.trim();

    const cleanQuestions = quizDraftQuestions
        .map(q => ({
            q: q.q.trim(),
            options: q.options.map(o => o.trim()),
            answerIdx: q.answerIdx,
            explanation: q.explanation.trim()
        }))
        .filter(q => q.q && q.options.every(Boolean));

    if (cleanQuestions.length === 0) {
        showToast('Lütfen en az bir soruyu tüm şıklarıyla eksiksiz doldurun.');
        return;
    }

    const packed = packGalleryWithMeta([], { difficulty, questions: cleanQuestions });

    const remoteId = await createSupabasePost({
        kind: 'quiz',
        title,
        category,
        summary: description || `${cleanQuestions.length} soruluk bilimsel bilgi testi`,
        body: JSON.stringify({ count: cleanQuestions.length }),
        sources: '',
        cover_image: '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    state.appData.quizzes.unshift({
        id: remoteId || ('qz_' + Date.now()),
        title,
        category,
        description: description || `${cleanQuestions.length} soruluk bilimsel bilgi testi`,
        difficulty,
        questions: cleanQuestions,
        authorId: user.id,
        author: user.fullName,
        likedBy: [],
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    });

    saveData();
    closeModal('modal-quiz-creator');
    showToast('Bilim testi yayımlandı!');
}

export async function deleteQuiz(quizId) {
    const user = getCurrentUser();
    const qz = state.appData.quizzes.find(q => q.id === quizId);
    if (!qz || !user || (!isFounder(user) && qz.authorId !== user.id)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${qz.title}" testini silmek istediğinize emin misiniz?`)) return;

    state.appData.quizzes = state.appData.quizzes.filter(q => q.id !== quizId);
    await deleteSupabasePost(quizId);
    saveData();
    showToast('Bilim testi silindi.');
}

// --- İnteraktif Quiz Oynatıcı ---

export function startQuizSession(quizId) {
    const qz = state.appData.quizzes.find(q => q.id === quizId);
    if (!qz || !Array.isArray(qz.questions) || qz.questions.length === 0) return;

    state.activeQuizSession = {
        quizId,
        currentIndex: 0,
        selectedOption: null,
        correctCount: 0,
        finished: false
    };
    renderQuizPlayerModal();
    openModal('modal-quiz-player');
}

export function answerQuizQuestion(optIdx) {
    const sess = state.activeQuizSession;
    if (!sess || sess.selectedOption !== null) return;
    const qz = state.appData.quizzes.find(q => q.id === sess.quizId);
    if (!qz) return;

    const currentQ = qz.questions[sess.currentIndex];
    sess.selectedOption = optIdx;
    if (optIdx === Number(currentQ.answerIdx)) {
        sess.correctCount++;
    }
    renderQuizPlayerModal();
}

export function nextQuizStep() {
    const sess = state.activeQuizSession;
    if (!sess) return;
    const qz = state.appData.quizzes.find(q => q.id === sess.quizId);
    if (!qz) return;

    if (sess.currentIndex + 1 < qz.questions.length) {
        sess.currentIndex++;
        sess.selectedOption = null;
    } else {
        sess.finished = true;
        const pct = Math.round((sess.correctCount / qz.questions.length) * 100);
        state.quizScores[qz.id] = Math.max(pct, state.quizScores[qz.id] || 0);
        saveUserPrefs();
        saveData();
    }
    renderQuizPlayerModal();
}

export function renderQuizPlayerModal() {
    const slot = document.getElementById('quiz-player-content');
    const sess = state.activeQuizSession;
    if (!slot || !sess) return;

    const qz = state.appData.quizzes.find(q => q.id === sess.quizId);
    if (!qz) return;

    if (sess.finished) {
        const total = qz.questions.length;
        const pct = Math.round((sess.correctCount / total) * 100);
        slot.innerHTML = `
            <div class="text-center py-4 space-y-4">
                <div class="text-4xl">${pct >= 80 ? '🏆' : pct >= 50 ? '🧬' : '🔭'}</div>
                <h3 class="text-xl font-extrabold text-slate-900 dark:text-white">${escapeHTML(qz.title)} Tamamlandı!</h3>
                <div class="text-3xl font-extrabold kb-text-accent">%${pct} Başarı</div>
                <p class="text-xs text-slate-500">Toplam <strong>${total}</strong> sorudan <strong>${sess.correctCount}</strong> tanesini doğru yanıtladınız.</p>
                <div class="flex justify-center gap-2 pt-2">
                    <button type="button" onclick="startQuizSession('${qz.id}')" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800">Tekrar Çöz</button>
                    <button type="button" onclick="closeModal('modal-quiz-player')" class="px-5 py-2 rounded-xl text-xs font-bold kb-btn-accent">Kapat</button>
                </div>
            </div>
        `;
        return;
    }

    const total = qz.questions.length;
    const qObj = qz.questions[sess.currentIndex];
    const answered = sess.selectedOption !== null;
    const letters = ['A', 'B', 'C', 'D'];

    slot.innerHTML = `
        <div class="space-y-4">
            <div class="flex items-center justify-between text-xs text-slate-500">
                <span class="font-bold kb-text-accent">${escapeHTML(qz.title)}</span>
                <span>Soru ${sess.currentIndex + 1} / ${total}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div class="h-full kb-btn-accent rounded-full" style="width:${Math.round(((sess.currentIndex + 1) / total) * 100)}%"></div>
            </div>
            <h4 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white pt-1">${escapeHTML(qObj.q)}</h4>
            <div class="space-y-2">
                ${qObj.options.map((opt, idx) => {
                    let btnClass = 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-emerald-500';
                    if (answered) {
                        if (idx === Number(qObj.answerIdx)) {
                            btnClass = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold';
                        } else if (idx === sess.selectedOption) {
                            btnClass = 'border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200';
                        } else {
                            btnClass = 'border-slate-200 dark:border-slate-800 opacity-60';
                        }
                    }
                    return `
                        <button type="button" ${answered ? 'disabled' : ''} onclick="answerQuizQuestion(${idx})" class="w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm transition-all flex items-center gap-3 ${btnClass}">
                            <span class="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold flex items-center justify-center shrink-0">${letters[idx]}</span>
                            <span>${escapeHTML(opt)}</span>
                        </button>
                    `;
                }).join('')}
            </div>

            ${answered ? `
                <div class="p-3.5 rounded-xl ${sess.selectedOption === Number(qObj.answerIdx) ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800' : 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800'} text-xs space-y-1">
                    <div class="font-extrabold">${sess.selectedOption === Number(qObj.answerIdx) ? '✓ Doğru Yanıt!' : `✕ Doğru Yanıt: ${letters[Number(qObj.answerIdx)]}`}</div>
                    ${qObj.explanation ? `<p class="text-slate-700 dark:text-slate-300">${escapeHTML(qObj.explanation)}</p>` : ''}
                </div>
                <div class="flex justify-end">
                    <button type="button" onclick="nextQuizStep()" class="px-5 py-2 rounded-xl text-xs font-bold kb-btn-accent">
                        ${sess.currentIndex + 1 < total ? 'Sonraki Soru →' : 'Sonucu Gör'}
                    </button>
                </div>
            ` : ''}
        </div>
    `;
}

// --- Bilimsel Topluluk Anketleri (Polls) ---

export function openPollCreatorModal() {
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) {
        showToast('Anket başlatma yetkisi yalnızca Kurucu ve Üst Yetkililere aittir.');
        return;
    }
    syncCategorySelects();
    const form = document.getElementById('form-poll-creator');
    if (form) form.reset();
    openModal('modal-poll-creator');
}

export async function submitNewPoll(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isAuthority(user)) return;

    const question = document.getElementById('poll-question').value.trim();
    const category = document.getElementById('poll-category').value;
    const description = document.getElementById('poll-desc').value.trim();
    const rawOpts = [
        document.getElementById('poll-opt-1').value.trim(),
        document.getElementById('poll-opt-2').value.trim(),
        document.getElementById('poll-opt-3').value.trim(),
        document.getElementById('poll-opt-4').value.trim()
    ].filter(Boolean);

    if (rawOpts.length < 2) {
        showToast('Anket için en az 2 seçenek girmelisiniz.');
        return;
    }

    const options = rawOpts.map((text, idx) => ({
        id: `opt_${idx + 1}`,
        text,
        voterIds: []
    }));

    const packed = packGalleryWithMeta([], { options });

    const remoteId = await createSupabasePost({
        kind: 'poll',
        title: question,
        category,
        summary: description || '-',
        body: 'Bilimsel topluluk anketi',
        sources: '',
        cover_image: '',
        gallery_images: packed,
        author_id: user.id,
        author_name: user.fullName,
        author_role: user.dbRole || (user.role === 'founder' ? 'founder' : 'upper_admin')
    });

    state.appData.polls.unshift({
        id: remoteId || ('poll_' + Date.now()),
        question,
        category,
        description,
        options,
        authorId: user.id,
        author: user.fullName,
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    });

    saveData();
    closeModal('modal-poll-creator');
    showToast('Bilimsel anket yayımlandı!');
}

export async function voteOnPoll(pollId, optionId) {
    const user = getCurrentUser();
    if (!user) {
        return requireAuth(() => voteOnPoll(pollId, optionId), 'Ankete katılmak için üye girişi yapmanız gerekmektedir.');
    }

    const poll = state.appData.polls.find(p => p.id === pollId);
    if (!poll) return;

    poll.options.forEach(opt => {
        if (!Array.isArray(opt.voterIds)) opt.voterIds = [];
        opt.voterIds = opt.voterIds.filter(uid => uid !== user.id);
        if (opt.id === optionId) {
            opt.voterIds.push(user.id);
        }
    });

    if (state.supabaseOnline && isValidUUID(poll.id) && isValidUUID(user.id)) {
        // Hem comments tablosuna oy kaydı ekle hem de meta güncelle
        sbFetch('comments', '', {
            method: 'POST',
            body: JSON.stringify({
                post_id: poll.id,
                author_id: user.id,
                author_name: user.fullName,
                author_role: user.dbRole || (user.role === 'founder' ? 'founder' : user.role === 'editor' ? 'upper_admin' : 'reader'),
                content: `POLL_VOTE:${optionId}`
            })
        }).catch(() => {});

        updateSupabasePost(poll.id, {
            gallery_images: packGalleryWithMeta([], { options: poll.options })
        });
    }

    saveData();
    showToast('Anket oyunuz kaydedildi.');
}

export async function deletePoll(pollId) {
    const user = getCurrentUser();
    const poll = state.appData.polls.find(p => p.id === pollId);
    if (!poll || !user || (!isFounder(user) && poll.authorId !== user.id)) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm('Bu anketi silmek istediğinize emin misiniz?')) return;

    state.appData.polls = state.appData.polls.filter(p => p.id !== pollId);
    await deleteSupabasePost(pollId);
    saveData();
    showToast('Anket silindi.');
}
