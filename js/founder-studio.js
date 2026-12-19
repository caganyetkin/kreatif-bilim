// ==========================================
// 9. KURUCU STÜDYOSU — KOD YAZMADAN SİTE İÇİ ALAN OLUŞTURMA, TASARIM VE YÖNETİM MERKEZİ
// ==========================================

import { DEFAULT_CATEGORIES, CUSTOM_SECTION_PRESETS, state } from './config.js';
import {
    escapeHTML,
    getSiteConfig,
    getActiveCategories,
    getScienceCategoriesOnly,
    getCurrentUser,
    isFounder,
    applySiteBranding,
    showToast
} from './utils.js';
import { saveData, persistSiteConfig, syncFromSupabase } from './db.js';
import { switchSection } from './ui.js';

export function setFounderTab(tab) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    state.activeFounderTab = tab;
    renderFounderStudio();
}

export function openQuickEditCustomSection(sectionId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    state.activeFounderTab = 'sections';
    state.editingCustomSectionId = sectionId;
    switchSection('founder');
    renderFounderStudio();
}

// --- 1. Özel Alan (Custom Section) İşlemleri ---

export async function applyCustomSectionPreset(presetIdx) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const preset = CUSTOM_SECTION_PRESETS[presetIdx];
    if (!preset) return;

    const cfg = getSiteConfig();
    if (cfg.customSections.some(s => s.title.toLowerCase() === preset.title.toLowerCase())) {
        showToast(`"${preset.title}" alanı zaten mevcut.`);
        return;
    }

    const newSec = {
        id: 'sec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        title: preset.title,
        subtitle: preset.subtitle,
        layout: preset.layout,
        color: preset.color,
        writePermission: preset.writePermission,
        buttonLabel: preset.buttonLabel,
        visible: true
    };

    cfg.customSections.push(newSec);
    await persistSiteConfig();
    showToast(`"${newSec.title}" alanı menüye eklendi!`);
}

export function editCustomSection(sectionId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    state.editingCustomSectionId = sectionId;
    renderFounderStudio();
}

export function cancelEditCustomSection() {
    state.editingCustomSectionId = null;
    renderFounderStudio();
}

export async function saveCustomSection(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;

    const title = document.getElementById('cs-title').value.trim();
    const subtitle = document.getElementById('cs-subtitle').value.trim();
    const layout = document.getElementById('cs-layout').value;
    const color = document.getElementById('cs-color').value;
    const writePermission = document.getElementById('cs-perm').value;
    const buttonLabel = document.getElementById('cs-btn-label').value.trim() || '+ Yeni Kayıt Ekle';

    if (!title) return;
    const cfg = getSiteConfig();

    if (state.editingCustomSectionId) {
        const target = cfg.customSections.find(s => s.id === state.editingCustomSectionId);
        if (target) {
            Object.assign(target, { title, subtitle, layout, color, writePermission, buttonLabel });
        }
        state.editingCustomSectionId = null;
        await persistSiteConfig();
        showToast('Özel alan güncellendi.');
        return;
    }

    const newSec = {
        id: 'sec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        title,
        subtitle: subtitle || `${title} içerik ve araştırma alanı.`,
        layout,
        color,
        writePermission,
        buttonLabel,
        visible: true
    };

    cfg.customSections.push(newSec);
    await persistSiteConfig();
    showToast(`"${title}" alanı oluşturuldu ve üst menüye eklendi!`);
}

export async function moveCustomSection(sectionId, direction) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    const idx = cfg.customSections.findIndex(s => s.id === sectionId);
    if (idx === -1) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= cfg.customSections.length) return;

    const temp = cfg.customSections[idx];
    cfg.customSections[idx] = cfg.customSections[targetIdx];
    cfg.customSections[targetIdx] = temp;
    await persistSiteConfig();
}

export async function toggleCustomSectionVisibility(sectionId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    const sec = cfg.customSections.find(s => s.id === sectionId);
    if (!sec) return;
    sec.visible = sec.visible === false ? true : false;
    await persistSiteConfig();
    showToast(sec.visible ? `"${sec.title}" menüde görünür yapıldı.` : `"${sec.title}" menüden gizlendi.`);
}

export async function deleteCustomSection(sectionId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    const sec = cfg.customSections.find(s => s.id === sectionId);
    if (!sec) return;
    if (typeof window !== 'undefined' && window.confirm && !window.confirm(`"${sec.title}" alanını menüden silmek istediğinize emin misiniz?`)) return;

    cfg.customSections = cfg.customSections.filter(s => s.id !== sectionId);
    if (state.editingCustomSectionId === sectionId) state.editingCustomSectionId = null;
    await persistSiteConfig();
    showToast(`"${sec.title}" alanı kaldırıldı.`);
}

// --- 2. Tasarım, Slogan, Vurgu Rengi, Duyuru Bandı, Vitrin ve Özel Bloklar ---

export async function selectSiteAccent(color) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.accentColor = color;
    applySiteBranding();
    await persistSiteConfig();
    showToast('Site ana tema rengi güncellendi.');
}

export async function saveSiteIdentity(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.slogan = document.getElementById('cfg-slogan').value.trim() || 'Kaynaklı Popüler Bilim Arşivi';
    cfg.footerSubtitle = document.getElementById('cfg-footer').value.trim() || 'Bilimsel şüphecilik ve kaynaklı popüler bilim yayıncılığı';
    await persistSiteConfig();
    showToast('Site kimlik bilgileri kaydedildi.');
}

export async function saveAnnouncementConfig(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.announcement = {
        enabled: document.getElementById('ann-enabled').checked,
        badge: document.getElementById('ann-badge').value.trim() || 'DUYURU',
        text: document.getElementById('ann-text').value.trim(),
        linkText: document.getElementById('ann-link-text').value.trim(),
        linkTarget: document.getElementById('ann-link-target').value.trim(),
        theme: document.getElementById('ann-theme').value
    };
    await persistSiteConfig();
    showToast('Üst duyuru bandı güncellendi.');
}

export async function saveHeroConfig(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.heroSpotlight = {
        enabled: document.getElementById('hero-enabled').checked,
        badge: document.getElementById('hero-badge').value.trim() || 'ÖNE ÇIKAN GÜNDEM',
        title: document.getElementById('hero-title').value.trim(),
        subtitle: document.getElementById('hero-subtitle').value.trim(),
        ctaText: document.getElementById('hero-cta-text').value.trim(),
        ctaTarget: document.getElementById('hero-cta-target').value.trim() || 'articles'
    };
    await persistSiteConfig();
    showToast('Öne çıkan vitrin alanı güncellendi.');
}

export function editCustomBlock(blockId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    state.editingCustomBlockId = blockId;
    renderFounderStudio();
}

export function cancelEditCustomBlock() {
    state.editingCustomBlockId = null;
    renderFounderStudio();
}

export async function saveCustomBlock(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;

    const placement = document.getElementById('cb-placement').value;
    const badge = document.getElementById('cb-badge').value.trim();
    const title = document.getElementById('cb-title').value.trim();
    const content = document.getElementById('cb-content').value.trim();
    const ctaText = document.getElementById('cb-cta-text').value.trim();
    const ctaTarget = document.getElementById('cb-cta-target').value.trim();
    const color = document.getElementById('cb-color').value;

    if (!title || !content) return;
    const cfg = getSiteConfig();

    if (state.editingCustomBlockId) {
        const existing = cfg.customBlocks.find(b => b.id === state.editingCustomBlockId);
        if (existing) {
            Object.assign(existing, { placement, badge, title, content, ctaText, ctaTarget, color });
        }
        state.editingCustomBlockId = null;
        await persistSiteConfig();
        showToast('Özel bilgi kartı güncellendi.');
        return;
    }

    cfg.customBlocks.push({
        id: 'blk_' + Date.now(),
        placement,
        badge,
        title,
        content,
        ctaText,
        ctaTarget,
        color,
        visible: true
    });
    await persistSiteConfig();
    showToast('Yeni bilgi kartı sayfaya eklendi!');
}

export async function toggleCustomBlockVisibility(blockId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    const blk = cfg.customBlocks.find(b => b.id === blockId);
    if (!blk) return;
    blk.visible = blk.visible === false ? true : false;
    await persistSiteConfig();
}

export async function deleteCustomBlock(blockId) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.customBlocks = cfg.customBlocks.filter(b => b.id !== blockId);
    if (state.editingCustomBlockId === blockId) state.editingCustomBlockId = null;
    await persistSiteConfig();
    showToast('Özel kart silindi.');
}

// --- 3. Dinamik Bilim Dalları (Kategori) Yönetimi ---

export async function addCustomCategory(e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const inp = document.getElementById('new-cat-name');
    const name = (inp?.value || '').trim();
    if (!name) return;

    const all = getActiveCategories();
    if (all.some(c => c.toLowerCase() === name.toLowerCase())) {
        showToast('Bu bilim dalı zaten mevcut.');
        return;
    }

    const cfg = getSiteConfig();
    cfg.customCategories.push(name);
    inp.value = '';
    await persistSiteConfig();
    showToast(`"${name}" bilim dalı eklendi.`);
}

export async function removeCustomCategory(catName) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const cfg = getSiteConfig();
    cfg.customCategories = cfg.customCategories.filter(c => c !== catName);
    if (state.activeCategory === catName) state.activeCategory = 'ALL';
    await persistSiteConfig();
    showToast(`"${catName}" kategorisi kaldırıldı.`);
}

// --- 4. Yedekleme ve Sistem İşlemleri ---

export async function forceCloudSync() {
    showToast('Supabase bulut verileri yenileniyor...');
    await syncFromSupabase();
    showToast(state.supabaseOnline ? 'Bulut senkronizasyonu tamamlandı.' : 'Yerel modda çalışılıyor.');
}

export function exportPlatformBackup() {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const payload = JSON.stringify(state.appData, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `kreatif-bilim-yedek-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Tam platform yedeği indirildi.');
}

export function importPlatformBackup(event) {
    const user = getCurrentUser();
    if (!user || !isFounder(user)) return;
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async ev => {
        try {
            const parsed = JSON.parse(ev.target.result);
            if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) {
                showToast('Geçersiz yedek dosyası formatı.');
                return;
            }
            state.appData = Object.assign({}, state.appData, parsed, {
                currentUserId: user.id
            });
            await persistSiteConfig();
            showToast('Yedek verileri başarıyla yüklendi.');
        } catch (_) {
            showToast('JSON dosyası okunamadı.');
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

// --- Kurucu Stüdyosu Arayüz Render ---

export function renderFounderStudio() {
    const container = document.getElementById('founder-studio-container');
    if (!container) return;

    const user = getCurrentUser();
    if (!user || !isFounder(user)) {
        container.innerHTML = `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900 p-8 text-center space-y-2">
                <div class="text-base font-extrabold text-rose-600">Yetkisiz Erişim</div>
                <p class="text-xs text-slate-500">Kurucu Stüdyosu yalnızca Kurucu (Baş Yetkili) hesabına özeldir.</p>
            </div>
        `;
        return;
    }

    const cfg = getSiteConfig();
    const tab = state.activeFounderTab || 'sections';

    const tabsHtml = [
        { id: 'sections', label: '🧩 Yeni Alan & Sekme Oluşturucu' },
        { id: 'design', label: '🎨 Tasarım, Vitrin & Özel Kartlar' },
        { id: 'moderation', label: '🗂️ Bilim Dalları & İçerik Denetimi' },
        { id: 'system', label: '📊 Analitik & Yedekleme' }
    ].map(t => `
        <button type="button" onclick="setFounderTab('${t.id}')" class="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
            tab === t.id
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700'
        }">${t.label}</button>
    `).join('');

    let bodyHtml = '';

    // SEKME 1: KOD YAZMADAN YENİ ALAN & SEKME OLUŞTURUCU
    if (tab === 'sections') {
        const editingSec = state.editingCustomSectionId
            ? cfg.customSections.find(s => s.id === state.editingCustomSectionId)
            : null;

        bodyHtml = `
            <div class="space-y-5">
                <!-- 1-Tık Hazır Şablonlar -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">⚡ Tek Tıkla Hazır Site Alanı Ekle</h3>
                            <p class="text-xs text-slate-500">Hiç form doldurmadan hazır bilimsel modüllerden birini anında üst menüye ekleyebilirsiniz.</p>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        ${CUSTOM_SECTION_PRESETS.map((p, idx) => `
                            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                                <div class="min-w-0">
                                    <div class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${escapeHTML(p.title)}</div>
                                    <div class="text-[11px] text-slate-500 line-clamp-1">${escapeHTML(p.subtitle)}</div>
                                </div>
                                <button type="button" onclick="applyCustomSectionPreset(${idx})" class="px-3 py-1.5 rounded-lg text-xs font-bold kb-btn-accent shrink-0">+ Ekle</button>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <!-- Özel Alan Oluşturma / Düzenleme Formu -->
                <form onsubmit="saveCustomSection(event)" class="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">
                            ${editingSec ? `✏️ "${escapeHTML(editingSec.title)}" Alanını Düzenle` : '➕ Sıfırdan Özel Site Alanı (Yeni Sekme) Oluştur'}
                        </h3>
                        ${editingSec ? `<button type="button" onclick="cancelEditCustomSection()" class="text-xs font-bold text-rose-500 hover:underline">Düzenlemeyi İptal Et</button>` : ''}
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Alan / Menü Adı *</label>
                            <input type="text" id="cs-title" required value="${escapeHTML(editingSec ? editingSec.title : '')}" placeholder="Örn: Uzay Günlüğü, Belgesel Önerileri..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-amber-500">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Yeni İçerik Butonu Metni</label>
                            <input type="text" id="cs-btn-label" value="${escapeHTML(editingSec ? editingSec.buttonLabel : '+ Yeni Kayıt Ekle')}" placeholder="+ Yeni Kayıt Ekle" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-amber-500">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Alan Açıklaması (Alt Başlık)</label>
                        <input type="text" id="cs-subtitle" value="${escapeHTML(editingSec ? editingSec.subtitle : '')}" placeholder="Bu alanda hangi içeriklerin paylaşılacağını açıklayın..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-amber-500">
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Görünüm Şablonu</label>
                            <select id="cs-layout" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                <option value="grid" ${editingSec?.layout === 'grid' ? 'selected' : ''}>Görsel Kart Izgarası (2 Sütun)</option>
                                <option value="feed" ${editingSec?.layout === 'feed' ? 'selected' : ''}>Dergi / Makale Akışı</option>
                                <option value="timeline" ${editingSec?.layout === 'timeline' ? 'selected' : ''}>Kronolojik Zaman Çizelgesi</option>
                                <option value="compact" ${editingSec?.layout === 'compact' ? 'selected' : ''}>Kompakt Bilgi Kartları</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">İçerik Ekleme Yetkisi</label>
                            <select id="cs-perm" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                <option value="founder" ${editingSec?.writePermission === 'founder' ? 'selected' : ''}>Yalnızca Kurucu</option>
                                <option value="authority" ${(!editingSec || editingSec?.writePermission === 'authority') ? 'selected' : ''}>Kurucu ve Üst Yetkililer</option>
                                <option value="member" ${editingSec?.writePermission === 'member' ? 'selected' : ''}>Giriş Yapan Tüm Üyeler</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">Kart Vurgu Rengi</label>
                            <select id="cs-color" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                <option value="emerald" ${editingSec?.color === 'emerald' ? 'selected' : ''}>Zümrüt Yeşili</option>
                                <option value="sky" ${editingSec?.color === 'sky' ? 'selected' : ''}>Gökyüzü Mavisi</option>
                                <option value="purple" ${editingSec?.color === 'purple' ? 'selected' : ''}>Kozmik Mor</option>
                                <option value="amber" ${editingSec?.color === 'amber' ? 'selected' : ''}>Kehribar Altın</option>
                                <option value="rose" ${editingSec?.color === 'rose' ? 'selected' : ''}>Kızıl Gezegen</option>
                            </select>
                        </div>
                    </div>
                    <div class="flex justify-end">
                        <button type="submit" class="px-5 py-2 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-white shadow-sm">
                            ${editingSec ? 'Değişiklikleri Kaydet' : '+ Alanı Oluştur ve Menüye Ekle'}
                        </button>
                    </div>
                </form>

                <!-- Mevcut Özel Alanlar Listesi -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">Oluşturulan Özel Site Alanları (${cfg.customSections.length})</h3>
                    ${cfg.customSections.length === 0
                        ? `<p class="text-xs text-slate-500 italic">Henüz özel bir site alanı oluşturmadınız. Yukarıdan hazır şablon seçebilir veya kendi alanınızı tanımlayabilirsiniz.</p>`
                        : `<div class="space-y-2.5">
                            ${cfg.customSections.map((s, idx) => {
                                const count = (state.appData.customItems || []).filter(i => i.sectionId === s.id).length;
                                const permText = s.writePermission === 'founder' ? 'Sadece Kurucu' : s.writePermission === 'authority' ? 'Kurucu + Üst Yetkili' : 'Tüm Üyeler';
                                return `
                                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div class="space-y-0.5">
                                            <div class="flex flex-wrap items-center gap-2">
                                                <span class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(s.title)}</span>
                                                <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 dark:bg-slate-700">${escapeHTML(s.layout)}</span>
                                                <span class="px-2 py-0.5 rounded text-[10px] font-bold kb-badge-accent">${permText}</span>
                                                <span class="text-[11px] text-slate-500">${count} içerik</span>
                                                ${s.visible === false ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">Gizli</span>` : ''}
                                            </div>
                                            <p class="text-xs text-slate-500">${escapeHTML(s.subtitle)}</p>
                                        </div>
                                        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                                            <button type="button" onclick="switchSection('custom:${s.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold kb-btn-accent">Aç ↗</button>
                                            ${idx > 0 ? `<button type="button" onclick="moveCustomSection('${s.id}', -1)" class="px-2 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">↑</button>` : ''}
                                            ${idx < cfg.customSections.length - 1 ? `<button type="button" onclick="moveCustomSection('${s.id}', 1)" class="px-2 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">↓</button>` : ''}
                                            <button type="button" onclick="toggleCustomSectionVisibility('${s.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">${s.visible === false ? 'Göster' : 'Gizle'}</button>
                                            <button type="button" onclick="editCustomSection('${s.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-sky-600 bg-sky-50 dark:bg-sky-950/50">Düzenle</button>
                                            <button type="button" onclick="deleteCustomSection('${s.id}')" class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/50">Sil</button>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>`
                    }
                </div>
            </div>
        `;
    }

    // SEKME 2: TASARIM, VİTRİN, DUYURU BANDI VE ÖZEL BİLGİ KARTLARI
    else if (tab === 'design') {
        const editingBlk = state.editingCustomBlockId
            ? cfg.customBlocks.find(b => b.id === state.editingCustomBlockId)
            : null;
        const accents = [
            { id: 'emerald', name: 'Zümrüt Yeşili', hex: '#059669' },
            { id: 'sky', name: 'Gökyüzü Mavisi', hex: '#0284c7' },
            { id: 'purple', name: 'Kozmik Mor', hex: '#7c3aed' },
            { id: 'amber', name: 'Kehribar Altın', hex: '#d97706' },
            { id: 'rose', name: 'Kızıl Gezegen', hex: '#e11d48' }
        ];

        bodyHtml = `
            <div class="space-y-5">
                <!-- Tema Rengi ve Marka Kimliği -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">🎨 Site Tema Rengi & Marka Metinleri</h3>
                    <div class="flex flex-wrap gap-2">
                        ${accents.map(a => `
                            <button type="button" onclick="selectSiteAccent('${a.id}')" class="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                                (cfg.accentColor || 'emerald') === a.id
                                    ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 shadow-sm'
                                    : 'border-slate-200 dark:border-slate-700'
                            }">
                                <span class="w-3.5 h-3.5 rounded-full" style="background:${a.hex}"></span>
                                <span>${a.name}</span>
                            </button>
                        `).join('')}
                    </div>

                    <form onsubmit="saveSiteIdentity(event)" class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Logo Altı Site Sloganı</label>
                            <input type="text" id="cfg-slogan" value="${escapeHTML(cfg.slogan)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Alt Bilgi (Footer) Açıklaması</label>
                            <input type="text" id="cfg-footer" value="${escapeHTML(cfg.footerSubtitle)}" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        </div>
                        <div class="sm:col-span-2 flex justify-end">
                            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Marka Bilgilerini Kaydet</button>
                        </div>
                    </form>
                </div>

                <!-- Üst Canlı Duyuru Bandı -->
                <form onsubmit="saveAnnouncementConfig(event)" class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">📢 Üst Canlı Duyuru Bandı</h3>
                        <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
                            <input type="checkbox" id="ann-enabled" ${cfg.announcement.enabled ? 'checked' : ''} class="w-4 h-4 accent-emerald-600">
                            <span>Duyuru Bandını Göster</span>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Etiket</label>
                            <input type="text" id="ann-badge" value="${escapeHTML(cfg.announcement.badge)}" placeholder="DUYURU" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div class="sm:col-span-3">
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Duyuru Mesajı</label>
                            <input type="text" id="ann-text" value="${escapeHTML(cfg.announcement.text)}" placeholder="Örn: Bu Cumartesi 21.00'de canlı Perseid meteor yağmuru gözlem etkinliğimiz var!" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Buton Yazısı (İsteğe Bağlı)</label>
                            <input type="text" id="ann-link-text" value="${escapeHTML(cfg.announcement.linkText)}" placeholder="İncele →" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Hedef Sekme veya https:// Link</label>
                            <input type="text" id="ann-link-target" value="${escapeHTML(cfg.announcement.linkTarget)}" placeholder="events, quizzes veya https://..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Bant Rengi</label>
                            <select id="ann-theme" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                <option value="emerald" ${cfg.announcement.theme === 'emerald' ? 'selected' : ''}>Zümrüt</option>
                                <option value="amber" ${cfg.announcement.theme === 'amber' ? 'selected' : ''}>Kehribar</option>
                                <option value="sky" ${cfg.announcement.theme === 'sky' ? 'selected' : ''}>Mavi</option>
                                <option value="purple" ${cfg.announcement.theme === 'purple' ? 'selected' : ''}>Mor</option>
                                <option value="rose" ${cfg.announcement.theme === 'rose' ? 'selected' : ''}>Kızıl</option>
                            </select>
                        </div>
                    </div>
                    <div class="flex justify-end">
                        <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Duyuru Bandını Kaydet</button>
                    </div>
                </form>

                <!-- Ana Sayfa Öne Çıkan Bilim Vitrini (Hero Banner) -->
                <form onsubmit="saveHeroConfig(event)" class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <div class="flex items-center justify-between">
                        <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">🌟 Ana Akış Öne Çıkan Vitrin (Hero Banner)</h3>
                        <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
                            <input type="checkbox" id="hero-enabled" ${cfg.heroSpotlight.enabled ? 'checked' : ''} class="w-4 h-4 accent-emerald-600">
                            <span>Vitrini Aktifleştir</span>
                        </label>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Üst Rozet</label>
                            <input type="text" id="hero-badge" value="${escapeHTML(cfg.heroSpotlight.badge)}" placeholder="HAFTANIN DOSYASI" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div class="sm:col-span-2">
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Vitrin Ana Başlığı</label>
                            <input type="text" id="hero-title" value="${escapeHTML(cfg.heroSpotlight.title)}" placeholder="Örn: Evrenin İlk Milyar Yılı: James Webb Gözlemleri" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-500 mb-1">Vitrin Açıklaması</label>
                        <textarea id="hero-subtitle" rows="2" placeholder="Okuyucuları karşılayacak kısa bilimsel tanıtım metni..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">${escapeHTML(cfg.heroSpotlight.subtitle)}</textarea>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Yönlendirme Butonu Metni</label>
                            <input type="text" id="hero-cta-text" value="${escapeHTML(cfg.heroSpotlight.ctaText)}" placeholder="Örn: Testleri Çöz / Keşfet" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Hedef Sekme (articles, qa, quizzes, academy...)</label>
                            <input type="text" id="hero-cta-target" value="${escapeHTML(cfg.heroSpotlight.ctaTarget)}" placeholder="articles" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                    </div>
                    <div class="flex justify-end">
                        <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">Vitrini Kaydet</button>
                    </div>
                </form>

                <!-- Özel Bilgi Kartları / Widget Oluşturucu -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <div class="flex items-center justify-between">
                        <div>
                            <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">🧱 Özel Bilgi Kartı / Yan Panel Bloğu Ekle</h3>
                            <p class="text-xs text-slate-500">Ana akışın üstüne veya sağ kenar çubuğuna istediğiniz sayıda özel duyuru, kural, günün sözü veya kaynak kartı ekleyin.</p>
                        </div>
                        ${editingBlk ? `<button type="button" onclick="cancelEditCustomBlock()" class="text-xs font-bold text-rose-500">İptal</button>` : ''}
                    </div>
                    <form onsubmit="saveCustomBlock(event)" class="space-y-3">
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label class="block text-xs font-semibold text-slate-500 mb-1">Konum</label>
                                <select id="cb-placement" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                    <option value="sidebar" ${editingBlk?.placement === 'sidebar' ? 'selected' : ''}>Sağ Kenar Çubuğu (Widget)</option>
                                    <option value="top" ${editingBlk?.placement === 'top' ? 'selected' : ''}>Ana Akış Üstü</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-500 mb-1">Üst Etiket</label>
                                <input type="text" id="cb-badge" value="${escapeHTML(editingBlk?.badge || '')}" placeholder="Örn: GÜNÜN NOTU" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-500 mb-1">Kart Rengi</label>
                                <select id="cb-color" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                                    <option value="emerald" ${editingBlk?.color === 'emerald' ? 'selected' : ''}>Zümrüt</option>
                                    <option value="sky" ${editingBlk?.color === 'sky' ? 'selected' : ''}>Mavi</option>
                                    <option value="amber" ${editingBlk?.color === 'amber' ? 'selected' : ''}>Kehribar</option>
                                    <option value="purple" ${editingBlk?.color === 'purple' ? 'selected' : ''}>Mor</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Kart Başlığı *</label>
                            <input type="text" id="cb-title" required value="${escapeHTML(editingBlk?.title || '')}" placeholder="Örn: Bilimsel Kaynak Gösterme İlkelerimiz" class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-500 mb-1">Kart İçeriği *</label>
                            <textarea id="cb-content" rows="2" required placeholder="Kart açıklamasını yazın..." class="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">${escapeHTML(editingBlk?.content || '')}</textarea>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input type="text" id="cb-cta-text" value="${escapeHTML(editingBlk?.ctaText || '')}" placeholder="Buton Yazısı (İsteğe Bağlı)" class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                            <input type="text" id="cb-cta-target" value="${escapeHTML(editingBlk?.ctaTarget || '')}" placeholder="Hedef sekme (dictionary) veya https://..." class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                        </div>
                        <div class="flex justify-end">
                            <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white">
                                ${editingBlk ? 'Kartı Güncelle' : '+ Bilgi Kartı Ekle'}
                            </button>
                        </div>
                    </form>

                    ${cfg.customBlocks.length > 0 ? `
                        <div class="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                            ${cfg.customBlocks.map(b => `
                                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2 text-xs">
                                    <div>
                                        <span class="font-extrabold">${escapeHTML(b.title)}</span>
                                        <span class="text-slate-400 ml-2">(${b.placement === 'top' ? 'Üst Akış' : 'Sağ Panel'})</span>
                                        ${b.visible === false ? `<span class="text-rose-500 font-bold ml-1">[Gizli]</span>` : ''}
                                    </div>
                                    <div class="flex items-center gap-1.5">
                                        <button type="button" onclick="toggleCustomBlockVisibility('${b.id}')" class="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">${b.visible === false ? 'Göster' : 'Gizle'}</button>
                                        <button type="button" onclick="editCustomBlock('${b.id}')" class="px-2 py-1 rounded bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300 font-bold">Düzenle</button>
                                        <button type="button" onclick="deleteCustomBlock('${b.id}')" class="px-2 py-1 rounded bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300 font-bold">Sil</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }

    // SEKME 3: BİLİM DALLARI VE HIZLI İÇERİK DENETİMİ
    else if (tab === 'moderation') {
        const defaultOnly = DEFAULT_CATEGORIES.filter(c => c !== 'ALL');
        const customCats = cfg.customCategories || [];

        bodyHtml = `
            <div class="space-y-5">
                <!-- Bilim Dalları Yönetimi -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                    <div>
                        <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">🗂️ Bilim Dalları (Kategori) Yönetimi</h3>
                        <p class="text-xs text-slate-500">Eklediğiniz yeni bilim dalları anında ana filtre çubuğuna ve tüm makale/soru/sözlük/test formlarına yansır.</p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        ${defaultOnly.map(c => `
                            <span class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">${escapeHTML(c)}</span>
                        `).join('')}
                        ${customCats.map(c => `
                            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold kb-badge-accent">
                                <span>${escapeHTML(c)}</span>
                                <button type="button" data-cat="${escapeHTML(c)}" onclick="removeCustomCategory(this.dataset.cat)" class="text-rose-500 hover:text-rose-700 font-extrabold">✕</button>
                            </span>
                        `).join('')}
                    </div>
                    <form onsubmit="addCustomCategory(event)" class="flex gap-2">
                        <input type="text" id="new-cat-name" required placeholder="Yeni bilim dalı ekle (Örn: Paleontoloji, Genetik & Biyoteknoloji, Ekoloji...)" class="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none">
                        <button type="submit" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">+ Kategori Ekle</button>
                    </form>
                </div>

                <!-- Hızlı İçerik Denetim Listesi -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">🛡️ Tüm Makaleler Hızlı Moderasyon (${state.appData.articles.length})</h3>
                    ${state.appData.articles.length === 0
                        ? `<p class="text-xs text-slate-500 italic">Henüz makale bulunmuyor.</p>`
                        : `<div class="space-y-2 max-h-96 overflow-y-auto">
                            ${state.appData.articles.map(a => `
                                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                                    <div class="min-w-0">
                                        <div class="font-bold text-slate-900 dark:text-white truncate">
                                            ${a.pinned ? '📌 ' : ''}${a.editorPick ? '⭐ ' : ''}${escapeHTML(a.title)}
                                        </div>
                                        <div class="text-[11px] text-slate-500">${escapeHTML(a.category)} • ${escapeHTML(a.author)}</div>
                                    </div>
                                    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                                        <button type="button" onclick="toggleArticlePin('${a.id}', event)" class="px-2.5 py-1 rounded-lg font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">${a.pinned ? 'Sabiti Kaldır' : 'Sabitle'}</button>
                                        <button type="button" onclick="toggleArticleEditorPick('${a.id}', event)" class="px-2.5 py-1 rounded-lg font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">${a.editorPick ? 'Seçimi Kaldır' : 'Editör Seçimi'}</button>
                                        <button type="button" onclick="openArticleModal('${a.id}')" class="px-2.5 py-1 rounded-lg font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">Düzenle</button>
                                        <button type="button" onclick="deleteArticle('${a.id}', event)" class="px-2.5 py-1 rounded-lg font-bold bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300">Sil</button>
                                    </div>
                                </div>
                            `).join('')}
                        </div>`
                    }
                </div>
            </div>
        `;
    }

    // SEKME 4: ANALİTİK, YEDEKLEME VE SİSTEM
    else {
        const scienceCats = getScienceCategoriesOnly();
        const totalArt = state.appData.articles.length;
        const totalVotes = state.appData.articles.reduce((s, a) => s + (a.likedBy?.length || 0), 0) +
                           state.appData.questions.reduce((s, q) => s + (q.likedBy?.length || 0), 0);
        const totalComments = state.appData.articles.reduce((s, a) => s + (a.comments?.length || 0), 0) +
                              state.appData.questions.reduce((s, q) => s + (q.answers?.length || 0), 0);

        bodyHtml = `
            <div class="space-y-5">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                        <div class="text-2xl font-extrabold kb-text-accent">${totalArt}</div>
                        <div class="text-xs text-slate-500">Makale</div>
                    </div>
                    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                        <div class="text-2xl font-extrabold text-sky-600">${totalComments}</div>
                        <div class="text-xs text-slate-500">Yorum & Yanıt</div>
                    </div>
                    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                        <div class="text-2xl font-extrabold text-amber-600">${totalVotes}</div>
                        <div class="text-xs text-slate-500">Toplam Beğeni/Oy</div>
                    </div>
                    <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                        <div class="text-2xl font-extrabold text-purple-600">${(state.appData.quizzes?.length || 0) + (state.appData.polls?.length || 0)}</div>
                        <div class="text-xs text-slate-500">Test & Anket</div>
                    </div>
                </div>

                <!-- Kategori Dağılımı -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">Bilim Dallarına Göre İçerik Dağılımı</h3>
                    <div class="space-y-2.5">
                        ${scienceCats.map(cat => {
                            const count = state.appData.articles.filter(a => a.category === cat).length +
                                          state.appData.questions.filter(q => q.category === cat).length;
                            const denom = Math.max(1, totalArt + state.appData.questions.length);
                            const pct = Math.round((count / denom) * 100);
                            return `
                                <div class="space-y-1">
                                    <div class="flex justify-between text-xs">
                                        <span class="font-semibold">${escapeHTML(cat)}</span>
                                        <span class="text-slate-500">${count} içerik (%${pct})</span>
                                    </div>
                                    <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div class="h-full kb-btn-accent rounded-full" style="width:${pct}%"></div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Bulut Senkronizasyonu ve JSON Yedekleme -->
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                    <h3 class="text-sm font-extrabold text-slate-900 dark:text-white">Veri Güvenliği, Bulut Senkronizasyonu & Yedekleme</h3>
                    <p class="text-xs text-slate-500 leading-relaxed">
                        Tüm özel alanlarınız, makaleleriniz, üyeleriniz ve ayarlarınız Supabase veritabanıyla senkronize çalışır. İsterseniz tek tıkla tam JSON yedeği bilgisayarınıza indirebilirsiniz.
                    </p>
                    <div class="flex flex-wrap gap-2.5 pt-1">
                        <button type="button" onclick="forceCloudSync()" class="px-4 py-2 rounded-xl text-xs font-bold kb-btn-accent">🔄 Supabase Bulutu Şimdi Eşitle</button>
                        <button type="button" onclick="exportPlatformBackup()" class="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white">⬇ Tam JSON Yedeği İndir</button>
                        <label class="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            ⬆ JSON Yedeği Yükle
                            <input type="file" accept=".json,application/json" onchange="importPlatformBackup(event)" class="hidden">
                        </label>
                    </div>
                </div>
            </div>
        `;
    }

    container.innerHTML = `
        <div class="space-y-5">
            <div class="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-5 rounded-2xl shadow-sm space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-500 text-white">Kurucu Özel Alanı</span>
                        <h2 class="text-lg sm:text-xl font-extrabold mt-1">Kreatif Bilim Kurucu Stüdyosu</h2>
                        <p class="text-xs text-slate-300">Kod yazmadan yeni menü alanları üretin, site temasını ve vitrinini canlı yönetin.</p>
                    </div>
                </div>
                <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                    ${tabsHtml}
                </div>
            </div>
            ${bodyHtml}
        </div>
    `;
}
