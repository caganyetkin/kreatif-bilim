// ==========================================
// 1. YAPILANDIRMA SABİTLERİ VE MERKEZİ DURUM (STATE)
// ==========================================

export const STORAGE_KEY = 'kreatif_bilim_clean_v1';
export const SUPABASE_URL = 'https://aaobcxipfozsmqibnnxx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_vQRaT9KDXVNLq8xo0MSmGQ_spjiiC9E';
export const REST_BASE = `${SUPABASE_URL}/rest/v1`;

export const CATEGORIES = [
    'ALL',
    'Evrimsel Biyoloji',
    'Fizik & Kozmoloji',
    'Astronomi',
    'Sinirbilim & Psikoloji',
    'Kimya & Malzeme',
    'Yapay Zeka & Teknoloji',
    'Bilim Felsefesi'
];

export const INITIAL_STATE = {
    users: [],
    currentUserId: null,
    articles: [],
    questions: [],
    dictionary: [],
    lessons: [],
    events: [],
    authorityRequests: [],
    notifications: []
};

export const state = {
    appData: JSON.parse(JSON.stringify(INITIAL_STATE)),
    supabaseOnline: false,
    activeSection: 'articles',
    activeCategory: 'ALL',
    activeArticleTab: 'latest',
    searchQuery: '',
    currentReadingArticleId: null,
    pendingAuthCallback: null,

    // Geçici görsel tamponları
    tempArticleImage: null,
    tempArticleGallery: [],
    tempQuestionImage: null,
    tempProfileAvatar: undefined
}