// ==========================================
// 1. YAPILANDIRMA SABİTLERİ VE MERKEZİ DURUM (STATE)
// ==========================================

export const STORAGE_KEY = 'kreatif_bilim_clean_v1';
export const PREFS_KEY = 'kreatif_bilim_user_prefs_v2';
export const SUPABASE_URL = 'https://aaobcxipfozsmqibnnxx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vQRaT9KDXVNLq8xo0MSmGQ_spjiiC9E';
export const REST_BASE = `${SUPABASE_URL}/rest/v1`;

export const DEFAULT_CATEGORIES = [
    'ALL',
    'Evrimsel Biyoloji',
    'Fizik & Kozmoloji',
    'Astronomi',
    'Sinirbilim & Psikoloji',
    'Kimya & Malzeme',
    'Yapay Zeka & Teknoloji',
    'Bilim Felsefesi'
];

// Geriye dönük uyumluluk için CATEGORIES dışa aktarımı
export const CATEGORIES = DEFAULT_CATEGORIES;

export const DEFAULT_SITE_CONFIG = {
    slogan: 'Kaynaklı Popüler Bilim Arşivi',
    footerSubtitle: 'Bilimsel şüphecilik ve kaynaklı popüler bilim yayıncılığı',
    accentColor: 'emerald', // 'emerald' | 'sky' | 'purple' | 'amber' | 'rose'
    announcement: {
        enabled: false,
        badge: 'DUYURU',
        text: '',
        linkText: '',
        linkTarget: '',
        theme: 'emerald'
    },
    heroSpotlight: {
        enabled: false,
        badge: 'ÖNE ÇIKAN GÜNDEM',
        title: '',
        subtitle: '',
        ctaText: '',
        ctaTarget: 'articles'
    },
    customCategories: [],
    customSections: [], // { id, title, subtitle, layout: 'grid'|'feed'|'timeline'|'compact', color, writePermission: 'founder'|'authority'|'member', buttonLabel, visible }
    customBlocks: [],   // { id, placement: 'top'|'sidebar', badge, title, content, ctaText, ctaTarget, color, visible }
    memberBadges: {},   // { [userId]: 'Özel Unvan' }
    suspendedUsers: []  // [userId, ...]
};

export const CUSTOM_SECTION_PRESETS = [
    {
        title: 'Uzay & Gözlem Günlüğü',
        subtitle: 'Teleskop gözlemleri, gök olayları, uzay görevleri ve astrofotoğrafçılık kayıtları.',
        layout: 'grid',
        color: 'sky',
        writePermission: 'authority',
        buttonLabel: '+ Gözlem Kaydı Ekle'
    },
    {
        title: 'Bilim Kitaplığı & İnceleme',
        subtitle: 'Popüler bilim kitapları, akademik makale özetleri ve belgesel incelemeleri.',
        layout: 'feed',
        color: 'amber',
        writePermission: 'member',
        buttonLabel: '+ Kitap / Belgesel İncele'
    },
    {
        title: 'Deney & Laboratuvar',
        subtitle: 'Evde veya laboratuvarda uygulanabilir güvenli bilimsel deney protokolleri.',
        layout: 'grid',
        color: 'emerald',
        writePermission: 'authority',
        buttonLabel: '+ Deney Protokolü Ekle'
    },
    {
        title: 'Bilim Tarihi Kronolojisi',
        subtitle: 'İnsanlığın bilimsel keşif yolculuğundaki dönüm noktaları ve öncü bilim insanları.',
        layout: 'timeline',
        color: 'purple',
        writePermission: 'authority',
        buttonLabel: '+ Tarihsel Dönüm Noktası Ekle'
    }
];

export const INITIAL_STATE = {
    users: [],
    currentUserId: null,
    articles: [],
    questions: [],
    dictionary: [],
    lessons: [],
    events: [],
    quizzes: [],
    polls: [],
    customItems: [],
    authorityRequests: [],
    notifications: [],
    siteConfig: JSON.parse(JSON.stringify(DEFAULT_SITE_CONFIG)),
    siteConfigPostId: null
};

export const state = {
    appData: JSON.parse(JSON.stringify(INITIAL_STATE)),
    supabaseOnline: false,
    activeSection: 'articles',
    activeCategory: 'ALL',
    activeArticleTab: 'latest', // 'latest' | 'popular' | 'editor' | 'saved'
    activeQAFilter: 'all',      // 'all' | 'solved' | 'unsolved'
    activeDictLetter: 'ALL',
    activeFounderTab: 'sections', // 'sections' | 'design' | 'moderation' | 'system'
    memberSearchQuery: '',
    memberRoleFilter: 'ALL',
    searchQuery: '',

    currentReadingArticleId: null,
    currentReadingLessonId: null,
    currentReadingCustomItemId: null,
    currentViewingMemberId: null,
    readerFontSize: 16,
    ttsSpeaking: false,

    // Düzenleme (Edit) durumları
    editingArticleId: null,
    editingQuestionId: null,
    editingTermId: null,
    editingLessonId: null,
    editingEventId: null,
    editingCustomSectionId: null,
    editingCustomBlockId: null,
    editingCustomItemId: null,
    activeCustomSectionForModal: null,

    // Quiz oynatıcı durumu
    activeQuizSession: null, // { quizId, currentIndex, answers: [], score: 0, finished: false }

    // Kullanıcıya özel yerel tercihler (yer imleri & tamamlanan dersler)
    bookmarks: [],
    completedLessons: [],
    quizScores: {},

    pendingAuthCallback: null,

    // Geçici görsel tamponları
    tempArticleImage: null,
    tempArticleGallery: [],
    tempQuestionImage: null,
    tempCustomItemImage: null,
    tempProfileAvatar: undefined
};
