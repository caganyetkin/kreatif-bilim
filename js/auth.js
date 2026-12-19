// ==========================================
// 5. ÜYELİK, PROFİL, ARAŞTIRMACI KARTI, ÖZEL ROZET VE ONAY KUYRUĞU MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    escapeHTML,
    isValidUUID,
    getSiteConfig,
    getCurrentUser,
    isFounder,
    isAuthority,
    isUserSuspended,
    getCustomMemberBadge,
    getRoleBadgeText,
    calculateUserStats,
    showToast,
    openModal,
    closeModal
} from './utils.js';
import { sbFetch, saveData, persistSiteConfig, pushNotification } from './db.js';
import { renderProfileAvatarPreview, switchSection } from './ui.js';

export function requireAuth(callback, msg) {
    const user = getCurrentUser();
    if (user) {
        if (isUserSuspended(user.id) && !isFounder(user)) {
            showToast('Hesabınız platform yönetimi tarafından kısıtlandığı için bu işlemi yapamazsınız.');
            return false;
        }
        if (typeof callback === 'function') callback(user);
        return true;
    }
    state.pendingAuthCallback = callback || null;
    openAuthModal('login', msg || 'Bu işlemi yapmak için üye girişi yapmanız gerekmektedir.');
    return false;
}

export function requireAuthority(callback, msg) {
    const user = getCurrentUser();
    if (!user) {
        state.pendingAuthCallback = () => requireAuthority(callback, msg);
        openAuthModal('login', 'Devam etmek için üye girişi yapmalısınız.');
        return false;
    }
    if (!isAuthority(user)) {
        showToast(msg || 'Bu yetki yalnızca Kurucu ve Üst Yetkililere aittir.');
        return false;
    }
    if (typeof callback === 'function') callback(user);
    return true;
}

export function requireFounder(callback, msg) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) {
        showToast(msg || 'Bu alan yalnızca Kurucu (Baş Yetkili) hesabına özeldir.');
        return false;
    }
    if (typeof callback === 'function') callback(user);
    return true;
}

export function openAuthModal(tab = 'login', alertMsg = '') {
    switchAuthTab(tab);
    const alertBox = document.getElementById('auth-alert-box');
    if (alertBox) {
        if (alertMsg) {
            alertBox.textContent = alertMsg;
            alertBox.classList.remove('hidden');
        } else {
            alertBox.classList.add('hidden');
        }
    }
    const hint = document.getElementById('reg-founder-hint');
    if (hint) {
        hint.textContent = state.appData.users.length === 0
            ? 'İlk üye olarak kayıt olduğunuzda otomatik Kurucu (Baş Yetkili) rolü atanacaktır.'
            : 'Kayıt sonrası Okuyucu Üye olarak başlarsınız; dilerseniz Üst Yetkili başvurusu gönderebilirsiniz.';
    }
    openModal('modal-auth');
}

export function switchAuthTab(tab) {
    const loginForm = document.getElementById('form-login');
    const regForm = document.getElementById('form-register');
    const tabLogin = document.getElementById('auth-tab-login');
    const tabReg = document.getElementById('auth-tab-register');
    if (!loginForm || !regForm) return;
    if (tab === 'login') {
        loginForm.classList.remove('hidden');
        regForm.classList.add('hidden');
        tabLogin.className = 'py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm';
        tabReg.className = 'py-2 rounded-lg text-xs font-bold text-slate-500 dark:text-slate-400';
    } else {
        loginForm.classList.add('hidden');
        regForm.classList.remove('hidden');
        tabReg.className = 'py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm';
        tabLogin.className = 'py-2 rounded-lg text-xs font-bold text-slate-500 dark:text-slate-400';
    }
}

export async function handleRegister(e) {
    e.preventDefault();
    const fullName = document.getElementById('reg-fullname').value.trim();
    const username = document.getElementById('reg-username').value.trim().toLowerCase();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const academicTitle = document.getElementById('reg-title').value;
    const password = document.getElementById('reg-password').value;
    const alertBox = document.getElementById('auth-alert-box');

    if (state.appData.users.some(u => u.username === username || u.email === email)) {
        alertBox.textContent = 'Bu kullanıcı adı veya e-posta adresi zaten kullanılıyor.';
        alertBox.classList.remove('hidden');
        return;
    }

    const isFirst = state.appData.users.length === 0;
    const dbRole = isFirst ? 'founder' : 'reader';
    const uiRole = isFirst ? 'founder' : 'member';

    let createdId = 'usr_' + Date.now();
    if (state.supabaseOnline) {
        try {
            const inserted = await sbFetch('profiles', '', {
                method: 'POST',
                body: JSON.stringify({
                    full_name: fullName,
                    email,
                    password_hash: password,
                    role: dbRole,
                    title: academicTitle
                })
            });
            if (Array.isArray(inserted) && inserted[0]?.id) {
                createdId = inserted[0].id;
            }
        } catch (err) {
            console.warn('Profil Supabase kaydı yerel moda düştü:', err.message);
        }
    }

    const newUser = {
        id: createdId,
        fullName,
        username,
        email,
        academicTitle,
        role: uiRole,
        dbRole,
        bio: '',
        avatarUrl: null,
        applicationStatus: 'none',
        applicationNote: '',
        password,
        joinedAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    };

    state.appData.users.push(newUser);
    state.appData.currentUserId = newUser.id;

    if (isFirst) {
        pushNotification(
            newUser.id,
            'Kurucu Yetkisi Tanımlandı',
            'İlk üye olarak Kurucu (Baş Yetkili) atandınız. Kurucu Stüdyosu üzerinden kod yazmadan yeni site alanları oluşturabilirsiniz.',
            'founder'
        );
    } else {
        pushNotification(
            newUser.id,
            'Kreatif Bilim\'e Hoş Geldiniz',
            'Okuyucu Üye hesabınız açıldı. Soru sorabilir, bilimsel testleri çözebilir, yorum yapabilir ve Üst Yetkili başvurusu gönderebilirsiniz.',
            'members'
        );
    }

    saveData();
    e.target.reset();
    closeModal('modal-auth');
    showToast(isFirst
        ? `Hoş geldiniz ${newUser.fullName}! Kurucu (Baş Yetkili) olarak atandınız.`
        : `Hoş geldiniz ${newUser.fullName}! Üyeliğiniz oluşturuldu.`
    );

    if (typeof state.pendingAuthCallback === 'function') {
        const cb = state.pendingAuthCallback;
        state.pendingAuthCallback = null;
        cb(newUser);
    }
}

export function handleLogin(e) {
    e.preventDefault();
    const identifier = document.getElementById('login-identifier').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;
    const alertBox = document.getElementById('auth-alert-box');

    const user = state.appData.users.find(u =>
        (u.username === identifier || u.email === identifier) && u.password === password
    );

    if (!user) {
        alertBox.textContent = 'Kullanıcı adı/e-posta veya şifre hatalı.';
        alertBox.classList.remove('hidden');
        return;
    }

    state.appData.currentUserId = user.id;
    saveData();
    e.target.reset();
    closeModal('modal-auth');

    if (isUserSuspended(user.id) && !isFounder(user)) {
        showToast('Oturum açıldı (Hesabınız salt-okunur modda kısıtlanmıştır).');
    } else {
        showToast(`Tekrar hoş geldiniz, ${user.fullName}!`);
    }

    if (typeof state.pendingAuthCallback === 'function') {
        const cb = state.pendingAuthCallback;
        state.pendingAuthCallback = null;
        cb(user);
    }
}

export function handleLogout() {
    state.appData.currentUserId = null;
    if (state.activeSection === 'founder') {
        switchSection('articles');
    }
    saveData();
    showToast('Oturumunuz kapatıldı.');
}

// --- Profil Düzenleme ---

export function openProfileModal() {
    const user = getCurrentUser();
    if (!user) return requireAuth();

    state.tempProfileAvatar = undefined;
    document.getElementById('prof-fullname').value = user.fullName;
    document.getElementById('prof-title').value = user.academicTitle || 'Okur';
    document.getElementById('prof-bio').value = user.bio || '';
    document.getElementById('prof-password').value = '';
    renderProfileAvatarPreview(user.avatarUrl, user.fullName);

    const stats = calculateUserStats(user.id);
    const customBadge = getCustomMemberBadge(user.id);

    const authBox = document.getElementById('prof-authority-box');
    authBox.innerHTML = `
        <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <div class="text-xs font-bold ${isAuthority(user) ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">
                        ${getRoleBadgeText(user.role)} ${customBadge ? `• ${escapeHTML(customBadge)}` : ''}
                    </div>
                    <div class="text-[11px] text-slate-500">${stats.levelBadge} ${stats.levelTitle} (${stats.xp} Bilim XP)</div>
                </div>
                ${isFounder(user)
                    ? `<button type="button" onclick="closeModal('modal-profile'); switchSection('founder');" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white">Kurucu Stüdyosu</button>`
                    : isAuthority(user)
                        ? `<button type="button" onclick="closeModal('modal-profile'); switchSection('members');" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Onay Kuyruğu</button>`
                        : (state.appData.authorityRequests.some(r => r.userId === user.id && r.status === 'pending')
                            ? `<span class="text-xs font-bold text-amber-600">Başvurunuz İnceleniyor</span>`
                            : `<button type="button" onclick="closeModal('modal-profile'); openModal('modal-apply-authority');" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Üst Yetkili Başvurusu</button>`)
                }
            </div>
            <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div class="h-full bg-emerald-500 rounded-full" style="width:${stats.progressPct}%"></div>
            </div>
        </div>
    `;
    openModal('modal-profile');
}

export async function submitProfileUpdate(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;

    user.fullName = document.getElementById('prof-fullname').value.trim() || user.fullName;
    user.academicTitle = document.getElementById('prof-title').value;
    user.bio = document.getElementById('prof-bio').value.trim();
    const newPass = document.getElementById('prof-password').value;
    if (newPass && newPass.length >= 4) {
        user.password = newPass;
    }
    if (state.tempProfileAvatar !== undefined) {
        user.avatarUrl = state.tempProfileAvatar;
    }

    if (state.supabaseOnline && isValidUUID(user.id)) {
        try {
            const payload = {
                full_name: user.fullName,
                title: user.academicTitle,
                bio: user.bio,
                avatar_url: user.avatarUrl || ''
            };
            if (newPass && newPass.length >= 4) payload.password_hash = newPass;
            await sbFetch('profiles', `?id=eq.${encodeURIComponent(user.id)}`, {
                method: 'PATCH',
                body: JSON.stringify(payload)
            });
        } catch (err) {
            console.warn('Profil güncelleme Supabase uyarısı:', err.message);
        }
    }

    saveData();
    closeModal('modal-profile');
    showToast('Profil bilgileriniz güncellendi.');
}

// --- Araştırmacı / Üye Detay Kartı Modalı & Kurucu Üye Yönetimi ---

export function openMemberProfile(userId) {
    const member = state.appData.users.find(u => u.id === userId);
    if (!member) {
        showToast('Üye profili bulunamadı.');
        return;
    }
    state.currentViewingMemberId = userId;
    const viewer = getCurrentUser();
    const stats = calculateUserStats(member.id);
    const customBadge = getCustomMemberBadge(member.id);
    const suspended = isUserSuspended(member.id);
    const initials = member.fullName.split(' ').map(s => s[0]).join('').toUpperCase().slice(0, 2);

    const memberArticles = state.appData.articles.filter(a => a.authorId === member.id);
    const memberQuestions = state.appData.questions.filter(q => q.authorId === member.id);

    const slot = document.getElementById('member-detail-content');
    if (!slot) return;

    slot.innerHTML = `
        <div class="space-y-5">
            <!-- Üst Kimlik -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-4">
                <div class="w-16 h-16 rounded-full bg-emerald-600 text-white font-extrabold text-xl flex items-center justify-center overflow-hidden shrink-0 shadow">
                    ${member.avatarUrl ? `<img src="${member.avatarUrl}" alt="${escapeHTML(member.fullName)}" class="w-full h-full object-cover">` : escapeHTML(initials)}
                </div>
                <div class="flex-1 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">${escapeHTML(member.fullName)}</h3>
                        <span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                            member.role === 'founder'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : member.role === 'editor'
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }">${getRoleBadgeText(member.role)}</span>
                        ${customBadge ? `<span class="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">✦ ${escapeHTML(customBadge)}</span>` : ''}
                        ${suspended ? `<span class="px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">Kısıtlı Hesap</span>` : ''}
                    </div>
                    <div class="text-xs text-slate-500 dark:text-slate-400">
                        @${escapeHTML(member.username)} • ${escapeHTML(member.academicTitle)} • Katılım: ${escapeHTML(member.joinedAt)}
                    </div>
                    ${member.bio ? `<p class="text-xs text-slate-700 dark:text-slate-300 pt-1 leading-relaxed">${escapeHTML(member.bio)}</p>` : ''}
                </div>
            </div>

            <!-- Bilim Puanı ve Katkı Özeti -->
            <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div class="flex items-center justify-between">
                    <div class="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        ${stats.levelBadge} ${stats.levelTitle}
                    </div>
                    <div class="text-xs font-extrabold kb-text-accent">${stats.xp} Bilim XP</div>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div class="h-full kb-btn-accent rounded-full" style="width:${stats.progressPct}%"></div>
                </div>
                <div class="grid grid-cols-4 gap-2 text-center pt-1">
                    <div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <div class="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">${stats.articlesCount}</div>
                        <div class="text-[10px] text-slate-500">Makale</div>
                    </div>
                    <div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <div class="text-sm font-extrabold text-sky-600 dark:text-sky-400">${stats.questionsCount}</div>
                        <div class="text-[10px] text-slate-500">Soru</div>
                    </div>
                    <div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <div class="text-sm font-extrabold text-amber-600 dark:text-amber-400">${stats.solutionsCount}</div>
                        <div class="text-[10px] text-slate-500">Çözüm</div>
                    </div>
                    <div class="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <div class="text-sm font-extrabold text-purple-600 dark:text-purple-400">${stats.likesReceived}</div>
                        <div class="text-[10px] text-slate-500">Alınan Oy</div>
                    </div>
                </div>
            </div>

            <!-- Kurucu Özel Yönetim Kutusu -->
            ${viewer && isFounder(viewer) ? `
                <div class="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-3">
                    <div class="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">⚡ Kurucu Özel Üye Yönetimi</div>
                    <div class="flex flex-col sm:flex-row gap-2">
                        <input type="text" id="founder-badge-input" value="${escapeHTML(customBadge)}" placeholder="Özel unvan / rozet ata (Örn: Astrofizik Editörü)" class="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 text-xs outline-none">
                        <button type="button" onclick="assignCustomMemberBadge('${member.id}')" class="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white">Unvan Kaydet</button>
                    </div>
                    ${member.role !== 'founder' ? `
                        <div class="flex flex-wrap gap-2 pt-1">
                            <button type="button" onclick="toggleDirectEditorRole('${member.id}'); openMemberProfile('${member.id}');" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                                ${member.role === 'editor' ? 'Üst Yetkiyi Geri Al' : 'Üst Yetkili Yap'}
                            </button>
                            <button type="button" onclick="toggleSuspendMember('${member.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold ${suspended ? 'bg-slate-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'}">
                                ${suspended ? 'Hesap Kısıtlamasını Kaldır' : 'Hesabı Kısıtla (Salt-Okunur)'}
                            </button>
                        </div>
                    ` : ''}
                </div>
            ` : ''}

            <!-- Son Yayımlanan Makaleleri -->
            <div class="space-y-2">
                <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Yayımladığı Makaleler (${memberArticles.length})</h4>
                ${memberArticles.length === 0
                    ? `<p class="text-xs text-slate-500 italic">Henüz yayımlanmış makalesi bulunmuyor.</p>`
                    : `<div class="space-y-1.5 max-h-40 overflow-y-auto">
                        ${memberArticles.map(a => `
                            <button type="button" onclick="closeModal('modal-member-detail'); openArticleReader('${a.id}');" class="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                                <span class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHTML(a.title)}</span>
                                <span class="text-[10px] text-slate-400 shrink-0">${escapeHTML(a.category)}</span>
                            </button>
                        `).join('')}
                    </div>`
                }
            </div>

            <!-- Sorduğu Sorular -->
            ${memberQuestions.length > 0 ? `
                <div class="space-y-2">
                    <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Sorduğu Bilimsel Sorular (${memberQuestions.length})</h4>
                    <div class="space-y-1.5 max-h-36 overflow-y-auto">
                        ${memberQuestions.map(q => `
                            <button type="button" onclick="closeModal('modal-member-detail'); switchSection('qa');" class="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                                <span class="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">${escapeHTML(q.title)}</span>
                                <span class="text-[10px] text-slate-400 shrink-0">${(q.answers || []).length} yanıt</span>
                            </button>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    openModal('modal-member-detail');
}

export async function assignCustomMemberBadge(targetUserId) {
    const actor = getCurrentUser();
    if (!actor || !isFounder(actor)) return;
    const inp = document.getElementById('founder-badge-input');
    if (!inp) return;
    const val = inp.value.trim();
    const cfg = getSiteConfig();

    if (val) {
        cfg.memberBadges[targetUserId] = val;
        pushNotification(
            targetUserId,
            'Yeni Özel Rozet / Unvan!',
            `Kurucu tarafından size "${val}" özel unvanı tanımlandı.`,
            'members',
            null,
            actor.id,
            actor.fullName,
            'badge'
        );
        showToast(`Özel unvan atandı: ${val}`);
    } else {
        delete cfg.memberBadges[targetUserId];
        showToast('Özel unvan kaldırıldı.');
    }

    await persistSiteConfig();
    openMemberProfile(targetUserId);
}

export async function toggleSuspendMember(targetUserId) {
    const actor = getCurrentUser();
    if (!actor || !isFounder(actor)) return;
    const target = state.appData.users.find(u => u.id === targetUserId);
    if (!target || target.role === 'founder') return;

    const cfg = getSiteConfig();
    const idx = cfg.suspendedUsers.indexOf(targetUserId);
    if (idx === -1) {
        cfg.suspendedUsers.push(targetUserId);
        showToast(`${target.fullName} hesabı salt-okunur olarak kısıtlandı.`);
    } else {
        cfg.suspendedUsers.splice(idx, 1);
        showToast(`${target.fullName} hesap kısıtlaması kaldırıldı.`);
    }

    await persistSiteConfig();
    if (!document.getElementById('modal-member-detail').classList.contains('hidden')) {
        openMemberProfile(targetUserId);
    }
}

export function setMemberSearch(val) {
    state.memberSearchQuery = (val || '').trim().toLowerCase();
    saveData();
}

export function setMemberRoleFilter(role) {
    state.memberRoleFilter = role;
    saveData();
}

// --- Üst Yetkili Başvuru ve Onay Kuyruğu ---

export async function submitAuthorityApplication(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || isAuthority(user)) return;

    if (state.appData.authorityRequests.some(r => r.userId === user.id && r.status === 'pending')) {
        showToast('Zaten incelemede olan bir başvurunuz var.');
        closeModal('modal-apply-authority');
        return;
    }

    const note = document.getElementById('auth-app-note').value.trim();
    user.applicationStatus = 'pending';
    user.applicationNote = note;

    if (state.supabaseOnline && isValidUUID(user.id)) {
        try {
            await sbFetch('profiles', `?id=eq.${encodeURIComponent(user.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    application_status: 'pending',
                    application_note: note
                })
            });
        } catch (err) {
            console.warn('Başvuru PATCH uyarısı:', err.message);
        }
    }

    const req = {
        id: 'req_' + user.id,
        userId: user.id,
        userName: user.fullName,
        username: user.username,
        academicTitle: user.academicTitle,
        note,
        status: 'pending',
        createdAt: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    };

    state.appData.authorityRequests.unshift(req);
    state.appData.users.filter(u => isAuthority(u)).forEach(authUser => {
        pushNotification(
            authUser.id,
            'Yeni Üst Yetkili Başvurusu',
            `${user.fullName} (@${user.username}) Üst Yetkili olmak için başvurdu.`,
            'members',
            null,
            user.id,
            user.fullName,
            'application'
        );
    });

    saveData();
    e.target.reset();
    closeModal('modal-apply-authority');
    showToast('Üst Yetkili başvurunuz onay kuyruğuna eklendi.');
}

export async function reviewAuthorityRequest(reqId, decision) {
    const reviewer = getCurrentUser();
    if (!reviewer || !isAuthority(reviewer)) return;

    const req = state.appData.authorityRequests.find(r => r.id === reqId);
    if (!req || req.status !== 'pending') return;

    req.status = decision;
    const targetUser = state.appData.users.find(u => u.id === req.userId);

    if (decision === 'approved' && targetUser) {
        targetUser.role = 'editor';
        targetUser.dbRole = 'upper_admin';
        targetUser.applicationStatus = 'approved';

        if (state.supabaseOnline && isValidUUID(targetUser.id)) {
            try {
                await sbFetch('profiles', `?id=eq.${encodeURIComponent(targetUser.id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                        role: 'upper_admin',
                        application_status: 'approved'
                    })
                });
            } catch (err) {
                console.warn('Onay PATCH uyarısı:', err.message);
            }
        }

        pushNotification(
            targetUser.id,
            'Üst Yetkili Başvurunuz Onaylandı!',
            `${reviewer.fullName} başvurunuzu onayladı. Artık makale, sözlük terimi, ders ve bilim testi yayımlayabilirsiniz.`,
            'articles',
            null,
            reviewer.id,
            reviewer.fullName,
            'app_approved'
        );
        showToast(`${targetUser.fullName} Üst Yetkili olarak onaylandı.`);
    } else if (decision === 'rejected' && targetUser) {
        targetUser.applicationStatus = 'rejected';

        if (state.supabaseOnline && isValidUUID(targetUser.id)) {
            try {
                await sbFetch('profiles', `?id=eq.${encodeURIComponent(targetUser.id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ application_status: 'rejected' })
                });
            } catch (err) {
                console.warn('Ret PATCH uyarısı:', err.message);
            }
        }

        pushNotification(
            targetUser.id,
            'Üst Yetkili Başvurunuz Reddedildi',
            `Başvurunuz ${reviewer.fullName} tarafından reddedildi. Okuyucu Üye olarak etkileşime devam edebilirsiniz.`,
            'members',
            null,
            reviewer.id,
            reviewer.fullName,
            'app_rejected'
        );
        showToast('Başvuru reddedildi.');
    }
    saveData();
}

export async function toggleDirectEditorRole(targetUserId) {
    const actor = getCurrentUser();
    if (!actor || actor.role !== 'founder') return;
    const target = state.appData.users.find(u => u.id === targetUserId);
    if (!target || target.role === 'founder') return;

    if (target.role === 'editor') {
        target.role = 'member';
        target.dbRole = 'reader';
        if (state.supabaseOnline && isValidUUID(target.id)) {
            try {
                await sbFetch('profiles', `?id=eq.${encodeURIComponent(target.id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ role: 'reader' })
                });
            } catch (err) {
                console.warn('Rol güncelleme uyarısı:', err.message);
            }
        }
        pushNotification(target.id, 'Yetki Güncellemesi', 'Kurucu tarafından rolünüz Okuyucu Üye olarak güncellendi.', 'members');
        showToast(`${target.fullName} Okuyucu Üye yapıldı.`);
    } else {
        target.role = 'editor';
        target.dbRole = 'upper_admin';
        if (state.supabaseOnline && isValidUUID(target.id)) {
            try {
                await sbFetch('profiles', `?id=eq.${encodeURIComponent(target.id)}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ role: 'upper_admin' })
                });
            } catch (err) {
                console.warn('Rol güncelleme uyarısı:', err.message);
            }
        }
        pushNotification(target.id, 'Üst Yetkili Atandınız', 'Kurucu tarafından size Üst Yetkili (Editör) yetkisi verildi.', 'articles');
        showToast(`${target.fullName} Üst Yetkili yapıldı.`);
    }
    saveData();
}
