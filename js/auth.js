// ==========================================
// 5. ÜYELİK, PROFİL, YETKİ VE ONAY KUYRUĞU MODÜLÜ
// ==========================================

import { state } from './config.js';
import {
    getCurrentUser,
    isAuthority,
    getRoleBadgeText,
    showToast,
    openModal,
    closeModal
} from './utils.js';
import { sbFetch, saveData, pushNotification } from './db.js';
import { renderProfileAvatarPreview } from './ui.js';

export function requireAuth(callback, msg) {
    const user = getCurrentUser();
    if (user) {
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

export function openAuthModal(tab = 'login', alertMsg = '') {
    switchAuthTab(tab);
    const alertBox = document.getElementById('auth-alert-box');
    if (alertMsg) {
        alertBox.textContent = alertMsg;
        alertBox.classList.remove('hidden');
    } else {
        alertBox.classList.add('hidden');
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
            'İlk üye olarak Kurucu (Baş Yetkili) atandınız. Makale yayımlayabilir ve Üst Yetkili başvurularını onaylayabilirsiniz.',
            'members'
        );
    } else {
        pushNotification(
            newUser.id,
            'Kreatif Bilim\'e Hoş Geldiniz',
            'Okuyucu Üye hesabınız açıldı. Soru sorabilir, yorum yapabilir, oy verebilir ve dilerseniz Üst Yetkili başvurusu yapabilirsiniz.',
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
    showToast(`Tekrar hoş geldiniz, ${user.fullName}!`);

    if (typeof state.pendingAuthCallback === 'function') {
        const cb = state.pendingAuthCallback;
        state.pendingAuthCallback = null;
        cb(user);
    }
}

export function handleLogout() {
    state.appData.currentUserId = null;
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

    const authBox = document.getElementById('prof-authority-box');
    if (isAuthority(user)) {
        authBox.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div>
                    <div class="text-xs font-bold text-amber-600 dark:text-amber-400">${getRoleBadgeText(user.role)}</div>
                    <div class="text-[11px] text-slate-500">Makale yayımlama ve başvuru onaylama yetkiniz aktif.</div>
                </div>
                <button type="button" onclick="closeModal('modal-profile'); switchSection('members');" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Onay Kuyruğu</button>
            </div>
        `;
    } else {
        const pending = state.appData.authorityRequests.find(r => r.userId === user.id && r.status === 'pending');
        if (pending) {
            authBox.innerHTML = `<div class="text-xs font-bold text-amber-600">Üst Yetkili başvurunuz onay bekliyor.</div>`;
        } else {
            authBox.innerHTML = `
                <div class="flex items-center justify-between gap-2">
                    <div>
                        <div class="text-xs font-bold">Rol: Okuyucu Üye</div>
                        <div class="text-[11px] text-slate-500">Makale yazmak için Üst Yetkili başvurusu yapabilirsiniz.</div>
                    </div>
                    <button type="button" onclick="closeModal('modal-profile'); openModal('modal-apply-authority');" class="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white">Başvur</button>
                </div>
            `;
        }
    }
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

    if (state.supabaseOnline) {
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

    if (state.supabaseOnline) {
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

        if (state.supabaseOnline) {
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
            `${reviewer.fullName} başvurunuzu onayladı. Artık makale yayımlayabilirsiniz.`,
            'articles',
            null,
            reviewer.id,
            reviewer.fullName,
            'app_approved'
        );
        showToast(`${targetUser.fullName} Üst Yetkili olarak onaylandı.`);
    } else if (decision === 'rejected' && targetUser) {
        targetUser.applicationStatus = 'rejected';

        if (state.supabaseOnline) {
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
        if (state.supabaseOnline) {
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
        if (state.supabaseOnline) {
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