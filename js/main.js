// ==========================================
// 8. ANA BAŞLANGIÇ VE MODÜL BİRLEŞTİRME DOSYASI (ENTRY POINT)
// ==========================================

import { state } from './config.js';
import {
    openModal,
    closeModal,
    toggleMobileMenu,
    initTheme,
    toggleTheme,
    injectLogos
} from './utils.js';
import { loadData, syncFromSupabase } from './db.js';
import {
    handleSingleImageUpload,
    clearSingleImage,
    handleGalleryUpload,
    updateGalleryCaption,
    removeGalleryImage,
    switchSection,
    setCategory,
    setArticleTab,
    handleSearch,
    renderAll
} from './ui.js';
import {
    requireAuth,
    requireAuthority,
    openAuthModal,
    switchAuthTab,
    handleRegister,
    handleLogin,
    handleLogout,
    openProfileModal,
    submitProfileUpdate,
    submitAuthorityApplication,
    reviewAuthorityRequest,
    toggleDirectEditorRole
} from './auth.js';
import {
    handleWriteArticleClick,
    openArticleModal,
    submitArticle,
    toggleArticleVote,
    toggleArticleVoteFromReader,
    submitArticleComment,
    openArticleReader,
    openQuestionModal,
    submitQuestion,
    toggleQuestionVote,
    submitAnswer
} from './articles-qa.js';
import {
    submitTerm,
    submitLesson,
    submitEvent,
    toggleNotificationBox,
    markAllNotificationsRead,
    clearMyNotifications,
    handleNotificationClick
} from './extras.js';

// HTML içindeki onclick / onsubmit / oninput / onchange çağrıları için global bağlantı
Object.assign(window, {
    openModal,
    closeModal,
    toggleMobileMenu,
    toggleTheme,
    handleSingleImageUpload,
    clearSingleImage,
    handleGalleryUpload,
    updateGalleryCaption,
    removeGalleryImage,
    switchSection,
    setCategory,
    setArticleTab,
    handleSearch,
    renderAll,
    requireAuth,
    requireAuthority,
    openAuthModal,
    switchAuthTab,
    handleRegister,
    handleLogin,
    handleLogout,
    openProfileModal,
    submitProfileUpdate,
    submitAuthorityApplication,
    reviewAuthorityRequest,
    toggleDirectEditorRole,
    handleWriteArticleClick,
    openArticleModal,
    submitArticle,
    toggleArticleVote,
    toggleArticleVoteFromReader,
    submitArticleComment,
    openArticleReader,
    openQuestionModal,
    submitQuestion,
    toggleQuestionVote,
    submitAnswer,
    submitTerm,
    submitLesson,
    submitEvent,
    toggleNotificationBox,
    markAllNotificationsRead,
    clearMyNotifications,
    handleNotificationClick
});

function initApp() {
    state.appData = loadData();
    injectLogos();
    initTheme();
    setArticleTab('latest');
    switchSection('articles');
    renderAll();
    syncFromSupabase();

    document.addEventListener('click', function (e) {
        const wrap = document.getElementById('notification-wrapper');
        const drop = document.getElementById('notification-dropdown');
        if (wrap && drop && !wrap.contains(e.target)) {
            drop.classList.add('hidden');
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
