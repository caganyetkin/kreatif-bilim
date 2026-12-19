// ==========================================
// 10. ANA BAŞLANGIÇ VE TÜM MODÜLLERİ BİRLEŞTİRME DOSYASI (ENTRY POINT)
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
    navigateSmartTarget,
    switchSection,
    setCategory,
    setArticleTab,
    handleSearch,
    renderAll
} from './ui.js';
import {
    requireAuth,
    requireAuthority,
    requireFounder,
    openAuthModal,
    switchAuthTab,
    handleRegister,
    handleLogin,
    handleLogout,
    openProfileModal,
    submitProfileUpdate,
    openMemberProfile,
    assignCustomMemberBadge,
    toggleSuspendMember,
    setMemberSearch,
    setMemberRoleFilter,
    submitAuthorityApplication,
    reviewAuthorityRequest,
    toggleDirectEditorRole
} from './auth.js';
import {
    handleEditorToolbar,
    toggleArticlePreview,
    handleWriteArticleClick,
    openArticleModal,
    submitArticle,
    deleteArticle,
    toggleArticlePin,
    toggleArticleEditorPick,
    toggleBookmark,
    toggleArticleVote,
    toggleArticleVoteFromReader,
    submitArticleComment,
    deleteArticleComment,
    adjustReaderFontSize,
    scrollToReaderHeading,
    toggleArticleTTS,
    toggleReaderCitationBox,
    copyCitationText,
    printCurrentArticle,
    shareArticle,
    openArticleReader,
    setQAFilter,
    openQuestionModal,
    submitQuestion,
    deleteQuestion,
    toggleQuestionVote,
    submitAnswer,
    toggleAcceptAnswer,
    deleteQuestionAnswer
} from './articles-qa.js';
import {
    setDictLetter,
    openDictionaryModal,
    submitTerm,
    deleteTerm,
    openLessonModal,
    submitLesson,
    deleteLesson,
    openLessonReader,
    toggleLessonComplete,
    openEventModal,
    submitEvent,
    deleteEvent,
    toggleEventRSVP,
    openCustomItemModal,
    submitCustomItem,
    deleteCustomItem,
    toggleCustomItemVote,
    openCustomItemReader,
    submitCustomItemComment,
    deleteCustomItemComment,
    openRandomDiscovery,
    toggleNotificationBox,
    markAllNotificationsRead,
    clearMyNotifications,
    handleNotificationClick
} from './extras.js';
import {
    openQuizCreatorModal,
    addQuizQuestionDraft,
    removeQuizQuestionDraft,
    submitNewQuiz,
    deleteQuiz,
    startQuizSession,
    answerQuizQuestion,
    nextQuizStep,
    openPollCreatorModal,
    submitNewPoll,
    voteOnPoll,
    deletePoll
} from './quizzes.js';
import {
    setFounderTab,
    openQuickEditCustomSection,
    applyCustomSectionPreset,
    editCustomSection,
    cancelEditCustomSection,
    saveCustomSection,
    moveCustomSection,
    toggleCustomSectionVisibility,
    deleteCustomSection,
    selectSiteAccent,
    saveSiteIdentity,
    saveAnnouncementConfig,
    saveHeroConfig,
    editCustomBlock,
    cancelEditCustomBlock,
    saveCustomBlock,
    toggleCustomBlockVisibility,
    deleteCustomBlock,
    addCustomCategory,
    removeCustomCategory,
    forceCloudSync,
    exportPlatformBackup,
    importPlatformBackup
} from './founder-studio.js';

function shareCurrentArticle() {
    if (state.currentReadingArticleId) {
        shareArticle(state.currentReadingArticleId);
    }
}

function toggleBookmarkFromReader() {
    if (state.currentReadingArticleId) {
        toggleBookmark(state.currentReadingArticleId);
    }
}

// HTML içindeki tüm onclick / onsubmit / oninput / onchange çağrıları için global bağlantı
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
    navigateSmartTarget,
    switchSection,
    setCategory,
    setArticleTab,
    handleSearch,
    renderAll,

    // Auth & Profil
    requireAuth,
    requireAuthority,
    requireFounder,
    openAuthModal,
    switchAuthTab,
    handleRegister,
    handleLogin,
    handleLogout,
    openProfileModal,
    submitProfileUpdate,
    openMemberProfile,
    assignCustomMemberBadge,
    toggleSuspendMember,
    setMemberSearch,
    setMemberRoleFilter,
    submitAuthorityApplication,
    reviewAuthorityRequest,
    toggleDirectEditorRole,

    // Makaleler & Soru-Cevap
    handleEditorToolbar,
    toggleArticlePreview,
    handleWriteArticleClick,
    openArticleModal,
    submitArticle,
    deleteArticle,
    toggleArticlePin,
    toggleArticleEditorPick,
    toggleBookmark,
    toggleBookmarkFromReader,
    toggleArticleVote,
    toggleArticleVoteFromReader,
    submitArticleComment,
    deleteArticleComment,
    adjustReaderFontSize,
    scrollToReaderHeading,
    toggleArticleTTS,
    toggleReaderCitationBox,
    copyCitationText,
    printCurrentArticle,
    shareArticle,
    shareCurrentArticle,
    openArticleReader,
    setQAFilter,
    openQuestionModal,
    submitQuestion,
    deleteQuestion,
    toggleQuestionVote,
    submitAnswer,
    toggleAcceptAnswer,
    deleteQuestionAnswer,

    // Sözlük, Akademi, Etkinlikler, Özel Alanlar, Bildirim
    setDictLetter,
    openDictionaryModal,
    submitTerm,
    deleteTerm,
    openLessonModal,
    submitLesson,
    deleteLesson,
    openLessonReader,
    toggleLessonComplete,
    openEventModal,
    submitEvent,
    deleteEvent,
    toggleEventRSVP,
    openCustomItemModal,
    submitCustomItem,
    deleteCustomItem,
    toggleCustomItemVote,
    openCustomItemReader,
    submitCustomItemComment,
    deleteCustomItemComment,
    openRandomDiscovery,
    toggleNotificationBox,
    markAllNotificationsRead,
    clearMyNotifications,
    handleNotificationClick,

    // Quiz & Anket
    openQuizCreatorModal,
    addQuizQuestionDraft,
    removeQuizQuestionDraft,
    submitNewQuiz,
    deleteQuiz,
    startQuizSession,
    answerQuizQuestion,
    nextQuizStep,
    openPollCreatorModal,
    submitNewPoll,
    voteOnPoll,
    deletePoll,

    // Kurucu Stüdyosu
    setFounderTab,
    openQuickEditCustomSection,
    applyCustomSectionPreset,
    editCustomSection,
    cancelEditCustomSection,
    saveCustomSection,
    moveCustomSection,
    toggleCustomSectionVisibility,
    deleteCustomSection,
    selectSiteAccent,
    saveSiteIdentity,
    saveAnnouncementConfig,
    saveHeroConfig,
    editCustomBlock,
    cancelEditCustomBlock,
    saveCustomBlock,
    toggleCustomBlockVisibility,
    deleteCustomBlock,
    addCustomCategory,
    removeCustomCategory,
    forceCloudSync,
    exportPlatformBackup,
    importPlatformBackup
});

function checkDeepLinkHash() {
    if (typeof window === 'undefined' || !window.location || !window.location.hash) return;
    const hash = window.location.hash;
    if (hash.startsWith('#article=')) {
        const artId = decodeURIComponent(hash.replace('#article=', '').trim());
        if (state.appData.articles.some(a => a.id === artId)) {
            openArticleReader(artId);
        }
    }
}

async function initApp() {
    state.appData = loadData();
    injectLogos();
    initTheme();
    setArticleTab('latest');
    switchSection('articles');
    renderAll();
    checkDeepLinkHash();

    await syncFromSupabase();
    checkDeepLinkHash();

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
