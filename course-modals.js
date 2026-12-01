/**
 * ==============================================================================
 * course-modals.js — מנוע ההדרכה והפצת הקורס
 * שפות תכנות (EOPL) (20905) • האוניברסיטה הפתוחה
 * ==============================================================================
 * 1. חלון מדריך ומפת האתר (מוצג אוטומטית בכניסה ראשונה אי-פעם לעמוד הראשי בלבד)
 * 2. חלון שיתוף ומאגר הקורסים (מוצג בעמוד הראשי בלבד החל מ-24 שעות לאחר כניסה ראשונה וכל 5 ימים)
 * מנוהל במלואו באמצעות localStorage ללא איסוף מידע וללא שרת.
 * ==============================================================================
 */

(function () {
    'use strict';

    if (window.__PROGLANG_MODALS_INITIALIZED__) return;
    window.__PROGLANG_MODALS_INITIALIZED__ = true;

    const COURSE_URL = 'https://summary-of-programming-languages.pages.dev/';
    const PORTAL_URL = 'https://all-the-courses.pages.dev/';

    const STORAGE_KEYS = {
        FIRST_VISIT: 'proglang_modal_first_seen_ts',
        WELCOME_SHOWN: 'proglang_welcome_modal_shown',
        SHARE_LAST_SHOWN: 'proglang_last_share_popup_ts'
    };

    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const FIVE_DAYS_MS = 5 * ONE_DAY_MS;

    let activeWelcomeEscHandler = null;
    let activeShareEscHandler = null;

    function isMainPage() {
        try {
            const pathname = (window.location.pathname || '').toLowerCase().replace(/\\/g, '/');
            if (pathname === '' || pathname === '/' || pathname.endsWith('/')) return true;
            const segments = pathname.split('/').filter(Boolean);
            if (segments.length === 0) return true;
            const lastSegment = segments[segments.length - 1];
            return lastSegment === 'index.html' || lastSegment === 'index.htm' || lastSegment === 'index';
        } catch (e) {
            return false;
        }
    }

    function isStorageAvailable() {
        try {
            const testKey = '__proglang_ls_test__';
            localStorage.setItem(testKey, '1');
            localStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }

    function injectStyles() {
        if (document.getElementById('proglang-modals-styles')) return;

        const styleEl = document.createElement('style');
        styleEl.id = 'proglang-modals-styles';
        styleEl.textContent = `
            @keyframes proglangFadeInBackdrop {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes proglangScaleInModal {
                from { opacity: 0; transform: scale(0.94) translateY(16px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes proglangToastSlide {
                from { opacity: 0; transform: translate(-50%, -20px); }
                to { opacity: 1; transform: translate(-50%, 0); }
            }

            .proglang-backdrop {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.72);
                backdrop-filter: blur(4px);
                -webkit-backdrop-filter: blur(4px);
                z-index: 99999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                opacity: 0;
                animation: proglangFadeInBackdrop 0.25s ease-out forwards;
                font-family: 'Heebo', 'Rubik', system-ui, -apple-system, sans-serif;
                direction: rtl;
                text-align: right;
                box-sizing: border-box;
                -webkit-font-smoothing: antialiased;
                -moz-osx-font-smoothing: grayscale;
            }
            .proglang-backdrop * {
                box-sizing: border-box;
            }

            .proglang-modal-card {
                position: relative;
                width: 100%;
                background: #ffffff;
                color: #0f172a;
                border: 1.5px solid #a7f3d0;
                border-radius: 22px;
                box-shadow: 0 24px 54px -12px rgba(15, 23, 42, 0.42), 0 0 28px rgba(5, 150, 105, 0.22);
                display: flex;
                flex-direction: column;
                max-height: 88vh;
                opacity: 0;
                animation: proglangScaleInModal 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                overflow: hidden;
            }
            .proglang-modal-card.welcome-size {
                max-width: 800px;
            }
            .proglang-modal-card.share-size {
                max-width: 560px;
            }

            .proglang-close-btn {
                position: absolute;
                top: 14px;
                left: 14px;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #f1f5f9;
                border: 1px solid #cbd5e1;
                color: #334155;
                font-size: 17px;
                font-weight: 700;
                line-height: 1;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
                z-index: 10;
            }
            .proglang-close-btn:hover {
                background: #ef4444;
                color: #ffffff;
                border-color: #ef4444;
                transform: rotate(90deg);
            }

            .proglang-header {
                padding: 20px 26px 14px 56px;
                border-bottom: 1px solid #a7f3d0;
                background: linear-gradient(180deg, #ecfdf5 0%, #ffffff 100%);
                position: relative;
                flex-shrink: 0;
            }
            .proglang-badge {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 4px 12px;
                border-radius: 9999px;
                font-size: 12.5px;
                font-weight: 800;
                background: #ecfdf5;
                color: #047857;
                border: 1px solid #a7f3d0;
                margin-bottom: 8px;
            }
            .proglang-title {
                margin: 0 0 4px 0;
                font-size: 20px;
                font-weight: 900;
                color: #047857;
                line-height: 1.3;
            }
            .proglang-subtitle {
                margin: 0;
                font-size: 13.5px;
                color: #475569;
                line-height: 1.45;
            }

            .proglang-body {
                padding: 18px 26px;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
                flex-grow: 1;
            }

            .proglang-guide-card {
                background: linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%);
                border: 1px solid #a7f3d0;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 16px;
            }
            .proglang-guide-title {
                font-size: 14.5px;
                font-weight: 800;
                color: #047857;
                margin-bottom: 4px;
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .proglang-guide-text {
                font-size: 13.5px;
                color: #334155;
                line-height: 1.55;
                margin: 0;
            }

            .proglang-acc-container {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 10px;
            }
            .proglang-acc-item {
                border: 1.5px solid #e2e8f0;
                background: #ffffff;
                border-radius: 14px;
                transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
                overflow: hidden;
                flex-shrink: 0;
            }
            .proglang-acc-item:hover {
                border-color: #a7f3d0;
                background: #ecfdf5;
                box-shadow: 0 4px 14px rgba(5, 150, 105, 0.16);
            }
            .proglang-acc-item.open {
                border-color: #059669;
                box-shadow: 0 4px 18px rgba(5, 150, 105, 0.18);
                background: #ffffff;
            }
            .proglang-acc-header {
                width: 100%;
                background: none;
                border: none;
                padding: 13px 16px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                cursor: pointer;
                text-align: right;
                gap: 12px;
                font-family: inherit;
            }
            .proglang-acc-header-left {
                display: flex;
                align-items: center;
                gap: 12px;
                flex: 1;
                min-width: 0;
            }
            .proglang-acc-icon {
                font-size: 20px;
                width: 38px;
                height: 38px;
                border-radius: 10px;
                background: #ecfdf5;
                border: 1px solid #a7f3d0;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
            }
            .proglang-acc-header-text {
                flex: 1;
                min-width: 0;
            }
            .proglang-acc-name {
                font-size: 14.5px;
                font-weight: 800;
                color: #0f172a;
                line-height: 1.35;
                margin-bottom: 2px;
            }
            .proglang-acc-item.open .proglang-acc-name {
                color: #047857;
            }
            .proglang-acc-snippet {
                font-size: 12.5px;
                color: #64748b;
                line-height: 1.4;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .proglang-acc-chevron {
                font-size: 12px;
                color: #94a3b8;
                width: 28px;
                height: 28px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: transform 0.25s ease, color 0.2s ease, background 0.2s ease;
                flex-shrink: 0;
            }
            .proglang-acc-item.open .proglang-acc-chevron {
                transform: rotate(180deg);
                color: #059669;
                background: #ecfdf5;
            }

            .proglang-acc-content {
                display: none;
                padding: 0 18px 16px 18px;
                animation: proglangFadeInBackdrop 0.2s ease-out forwards;
            }
            .proglang-acc-item.open .proglang-acc-content {
                display: block;
            }
            .proglang-acc-desc {
                font-size: 13.5px;
                color: #0f172a;
                line-height: 1.65;
                padding-top: 12px;
                border-top: 1px dashed #a7f3d0;
            }
            .proglang-acc-desc code {
                background: #f1f5f9;
                padding: 1px 5px;
                border-radius: 5px;
                font-size: 12px;
                color: #0f172a;
                direction: ltr;
                unicode-bidi: isolate;
            }
            .proglang-acc-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
                margin: 12px 0 8px 0;
            }
            .proglang-tag {
                font-size: 11.5px;
                font-weight: 700;
                background: #ecfdf5;
                color: #047857;
                border: 1px solid #a7f3d0;
                padding: 2px 10px;
                border-radius: 9999px;
            }
            .proglang-acc-action-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                font-size: 12.5px;
                font-weight: 800;
                color: #ffffff;
                background: #059669;
                padding: 7px 14px;
                border-radius: 9px;
                text-decoration: none;
                margin-top: 6px;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .proglang-acc-action-btn:hover {
                background: #047857;
                transform: translateX(-2px);
            }

            .proglang-footer {
                padding: 14px 26px;
                border-top: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
            .proglang-footer-notice {
                font-size: 12.5px;
                color: #475569;
                font-weight: 600;
                line-height: 1.45;
                flex: 1;
                min-width: 200px;
            }
            .proglang-btn-row {
                display: flex;
                gap: 8px;
                align-items: center;
            }
            .proglang-btn-primary {
                background: #059669;
                color: #ffffff;
                border: none;
                padding: 8px 18px;
                border-radius: 10px;
                font-size: 13.5px;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .proglang-btn-primary:hover {
                background: #047857;
                transform: translateY(-1px);
            }
            .proglang-btn-secondary {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                color: #334155;
                padding: 8px 14px;
                border-radius: 10px;
                font-size: 13px;
                font-weight: 700;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                text-decoration: none;
                transition: all 0.15s ease;
            }
            .proglang-btn-secondary:hover {
                background: #f1f5f9;
                border-color: #94a3b8;
            }
            .proglang-btn-success {
                background: #10b981 !important;
                border-color: #10b981 !important;
                color: #ffffff !important;
            }

            .proglang-share-box {
                background: #ecfdf5;
                border: 1.5px solid #a7f3d0;
                border-radius: 14px;
                padding: 14px 16px;
                margin-bottom: 14px;
            }
            .proglang-share-text {
                margin: 0;
                font-size: 13.5px;
                color: #1e293b;
                line-height: 1.6;
                font-weight: 600;
            }
            .proglang-share-hub-card {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 14px;
                padding: 14px 16px;
                background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
                border: 1.5px solid #bbf7d0;
                border-radius: 14px;
                flex-wrap: wrap;
            }
            .proglang-hub-btn {
                padding: 8px 16px;
                background: #16a34a;
                color: #ffffff;
                text-decoration: none;
                border-radius: 10px;
                font-weight: 800;
                font-size: 13px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25);
                white-space: nowrap;
                transition: background 0.15s ease, transform 0.15s ease;
            }
            .proglang-hub-btn:hover {
                background: #15803d;
                transform: translateY(-1px);
            }

            .proglang-toast {
                position: fixed;
                top: 24px;
                left: 50%;
                transform: translateX(-50%);
                background: #0f172a;
                color: #ffffff;
                padding: 11px 22px;
                border-radius: 9999px;
                font-size: 13.5px;
                font-weight: 700;
                display: flex;
                align-items: center;
                gap: 8px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
                border: 1px solid #059669;
                z-index: 100000;
                animation: proglangToastSlide 0.3s cubic-bezier(0.16, 1, 0.3, 1);
            }

            @media (max-width: 640px) {
                .proglang-header {
                    padding: 18px 18px 12px 52px;
                }
                .proglang-title {
                    font-size: 17.5px;
                }
                .proglang-body {
                    padding: 14px 16px;
                }
                .proglang-footer {
                    padding: 12px 16px 16px 16px;
                }
                .proglang-btn-row {
                    flex-direction: column;
                    width: 100%;
                }
                .proglang-btn-primary, .proglang-btn-secondary {
                    width: 100%;
                }
            }
        `;
        document.head.appendChild(styleEl);
    }

    function showToast(message, emoji) {
        const existing = document.querySelector('.proglang-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = 'proglang-toast no-invert';
        toast.innerHTML = `<span>${emoji || '✅'}</span><span>${message}</span>`;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3000);
    }

    function copyCourseLink(btnElement) {
        const handleSuccess = () => {
            showToast('הקישור הועתק ללוח: ' + COURSE_URL, '📋');
            if (btnElement) {
                const origHtml = btnElement.innerHTML;
                btnElement.classList.add('proglang-btn-success');
                btnElement.innerHTML = '<span>✓</span><span>הקישור הועתק!</span>';
                setTimeout(() => {
                    btnElement.classList.remove('proglang-btn-success');
                    btnElement.innerHTML = origHtml;
                }, 2200);
            }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(COURSE_URL).then(handleSuccess).catch(() => {
                fallbackCopy(COURSE_URL, handleSuccess);
            });
        } else {
            fallbackCopy(COURSE_URL, handleSuccess);
        }
    }

    function fallbackCopy(text, callback) {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.top = '-9999px';
        textArea.style.left = '-9999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
            if (callback) callback();
        } catch (e) {
            showToast('הקישור הישיר: ' + text, '🔗');
        }
        document.body.removeChild(textArea);
    }

    function removeWelcomeModal() {
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const existing = document.getElementById('proglang-welcome-backdrop');
        if (existing) existing.remove();
    }

    function removeShareModal() {
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const existing = document.getElementById('proglang-share-backdrop');
        if (existing) existing.remove();
    }

    function createWelcomeModal() {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}

        injectStyles();
        removeWelcomeModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'proglang-welcome-backdrop';
        backdrop.className = 'proglang-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="proglang-modal-card welcome-size" role="dialog" aria-modal="true" aria-labelledby="proglang-welcome-title">
                <button type="button" class="proglang-close-btn" id="proglang-welcome-close-x" aria-label="סגור חלון">✕</button>

                <div class="proglang-header">
                    <div class="proglang-badge">
                        <span>λ</span>
                        <span>מדריך התמצאות ולמידה בקורס</span>
                    </div>
                    <h2 class="proglang-title" id="proglang-welcome-title">שפות תכנות (EOPL) (20905)</h2>
                    <p class="proglang-subtitle">מפת האתר העדכנית: פרקי הלימוד, סימולציות אינטראקטיביות, תרגול ומאגרי בחינות</p>
                </div>

                <div class="proglang-body">
                    <div class="proglang-guide-card">
                        <div class="proglang-guide-title">
                            <span>🧭</span>
                            <span>ברוכים הבאים! איך מפיקים את המקסימום מהאתר:</span>
                        </div>
                        <p class="proglang-guide-text">
                            כל אחד מ-5 הכלים והמרכזים מטה סגור ומסודר לנוחיותכם. לחצו על כל סעיף כדי לפתוח פירוט מלא ולקפוץ ישר לחלק הרלוונטי באתר:
                        </p>
                    </div>

                    <div class="proglang-acc-container">
                        <!-- פריט 1 (סגור בהתחלה) -->
                        <div class="proglang-acc-item" id="proglang-acc-1">
                            <button type="button" class="proglang-acc-header" onclick="window.__proglangToggleAcc(1)">
                                <div class="proglang-acc-header-left">
                                    <div class="proglang-acc-icon">📚</div>
                                    <div class="proglang-acc-header-text">
                                        <div class="proglang-acc-name">1. 4 כרכי הלימוד המרכזיים והקריאה ברצף</div>
                                        <div class="proglang-acc-snippet">4 כרכים לפי ממ"נים 11–16 (Scheme, התפתחות השפות, זיכרון וטיפוסים) + קריאה ברצף</div>
                                    </div>
                                </div>
                                <div class="proglang-acc-chevron">▼</div>
                            </button>
                            <div class="proglang-acc-content">
                                <div class="proglang-acc-desc">
                                    כיסוי מסודר של הקורס לפי <strong>4 כרכי הלימוד</strong> (ממ"נים 11–16):
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>כרך 1 (1.html — ממ"נים 11–12):</strong> יסודות וכלים — Scheme, רקורסיה, <code>define-datatype</code>, <code>cases</code> ו-ADT.</li>
                    <li><strong>כרך 2 (2.html — ממ"נים 13–14):</strong> התפתחות השפות — LET, PROC, LETREC ומבני סביבות (Environments).</li>
                    <li><strong>כרך 3 (3.html — ממ"ן 15):</strong> ניהול זיכרון ומצב — EXPLICIT-REFS, IMPLICIT-REFS, MUTABLE-PAIRS והעברת פרמטרים.</li>
                    <li><strong>כרך 4 (4.html — ממ"ן 16):</strong> נושאים מתקדמים וטיפוסים — שפות CHECKED ו-INFERRED ואלגוריתם הסקת טיפוסים.</li>
                    <li><strong>📖 קריאה ברצף (<a href="continuous.html" style="color: #059669; font-weight: 700; text-decoration: underline;">continuous.html</a>):</strong> איחוד כל 4 הכרכים בעמוד אחד לחיפוש מהיר ב-Ctrl+F.</li>
                </ul>
                                </div>
                                <div class="proglang-acc-tags">
                                    <span class="proglang-tag">4 כרכי לימוד</span>
                                    <span class="proglang-tag">ממ"נים 11–16</span>
                                    <span class="proglang-tag">קריאה ברצף Ctrl+F</span>
                                </div>
                                <a href="1.html" class="proglang-acc-action-btn">
                                    <span>כניסה לכרך 1: יסודות וכלים ב-Scheme</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 2 (סגור בהתחלה) -->
                        <div class="proglang-acc-item" id="proglang-acc-2">
                            <button type="button" class="proglang-acc-header" onclick="window.__proglangToggleAcc(2)">
                                <div class="proglang-acc-header-left">
                                    <div class="proglang-acc-icon">🧭</div>
                                    <div class="proglang-acc-header-text">
                                        <div class="proglang-acc-name">2. מערכת ההכנה לבחינה 2.0 ושיטות פתרון (Algorithms)</div>
                                        <div class="proglang-acc-snippet">מדריך הכנה לבחינה (5.html), מבנה שאלות Q1/Q2/Q3 ומדריך שיטות פעולה כלליות</div>
                                    </div>
                                </div>
                                <div class="proglang-acc-chevron">▼</div>
                            </button>
                            <div class="proglang-acc-content">
                                <div class="proglang-acc-desc">
                                    הכוונה פרקטית לדרך שבה ניגשים לשאלות הבחינה בקורס:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>🚀 פורטל הכנה לבחינה (<a href="5.html" style="color: #059669; font-weight: 700; text-decoration: underline;">5.html</a>):</strong> מדריך "מאיפה מתחילים", היכרות עם מבנה הבחינה והגישה לכל סוג שאלה (Q1, Q2, Q3).</li>
                    <li><strong>🧩 אלגוריתמים לפתרון (<a href="general_algorithms.html" style="color: #059669; font-weight: 700; text-decoration: underline;">general_algorithms.html</a>):</strong> שיטות פעולה מובנות צעד-אחר-צעד לכתיבת הרחבות במפרש, הוספת ביטויים, חוקי טיפוסים והעברת פרמטרים.</li>
                </ul>
                                </div>
                                <div class="proglang-acc-tags">
                                    <span class="proglang-tag">הכנה לבחינה 2.0</span>
                                    <span class="proglang-tag">מבנה Q1 / Q2 / Q3</span>
                                    <span class="proglang-tag">שיטות פעולה מובנות</span>
                                </div>
                                <a href="5.html" class="proglang-acc-action-btn">
                                    <span>לפורטל ההכנה לבחינה</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 3 (סגור בהתחלה) -->
                        <div class="proglang-acc-item" id="proglang-acc-3">
                            <button type="button" class="proglang-acc-header" onclick="window.__proglangToggleAcc(3)">
                                <div class="proglang-acc-header-left">
                                    <div class="proglang-acc-icon">🎯</div>
                                    <div class="proglang-acc-header-text">
                                        <div class="proglang-acc-name">3. פתרונות מבחנים משנים קודמות (2020–2026)</div>
                                        <div class="proglang-acc-snippet">מעל 34 שאלות מבחן פתורות שלב-אחר-שלב במעקבי קוד אינטראקטיביים (Q1/Q2/Q3)</div>
                                    </div>
                                </div>
                                <div class="proglang-acc-chevron">▼</div>
                            </button>
                            <div class="proglang-acc-content">
                                <div class="proglang-acc-desc">
                                    תרגול ישיר על שאלות אמיתיות מבחינות עבר של האוניברסיטה הפתוחה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📑 מאגר פתרונות 2020–2026:</strong> מעל 34 דפי שאלות בחינה פתורות (Q1, Q2, Q3) הזמינים ישירות מתוך <a href="5.html" style="color: #059669; font-weight: 700; text-decoration: underline;">דף ההכנה לבחינה (5.html)</a> — בחלוקה לפי מועדי בחינה וגם לפי מספר שאלה.</li>
                    <li><strong>🔍 פתרון צעד-אחר-צעד:</strong> הצגת שינויי הדקדוק, הסביבה והמפרש לכל שלב בפתרון, ובנוסף קישור לתיקיית החומרים ב-Mega מדף הבית.</li>
                </ul>
                                </div>
                                <div class="proglang-acc-tags">
                                    <span class="proglang-tag">34+ שאלות פתורות</span>
                                    <span class="proglang-tag">2020–2026</span>
                                    <span class="proglang-tag">מיון לפי שאלה ומועד</span>
                                </div>
                                <a href="5.html" class="proglang-acc-action-btn">
                                    <span>למאגר פתרונות המבחנים</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 4 (סגור בהתחלה) -->
                        <div class="proglang-acc-item" id="proglang-acc-4">
                            <button type="button" class="proglang-acc-header" onclick="window.__proglangToggleAcc(4)">
                                <div class="proglang-acc-header-left">
                                    <div class="proglang-acc-icon">🧰</div>
                                    <div class="proglang-acc-header-text">
                                        <div class="proglang-acc-name">4. מילון הפונקציות ומאגרי קטעי הקוד לבחינה (חומר פתוח)</div>
                                        <div class="proglang-acc-snippet">כלים לשליפה מהירה בבחינה עם חומר פתוח: מילון הפונקציות, קטעי EOPL וקטעי המדריך</div>
                                    </div>
                                </div>
                                <div class="proglang-acc-chevron">▼</div>
                            </button>
                            <div class="proglang-acc-content">
                                <div class="proglang-acc-desc">
                                    שלושה מאגרי עזר מרכזיים המותאמים לעבודה מהירה בזמן תרגול והבחינה:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📖 <a href="functions_dictionary.html" style="color: #059669; font-weight: 700; text-decoration: underline;">מילון הפונקציות המקיף (functions_dictionary.html)</a>:</strong> הסבר, חתימה ודוגמאות לפונקציות ולמבנים המרכזיים בקורס.</li>
                    <li><strong>💻 <a href="eopl_snippets_full.html" style="color: #059669; font-weight: 700; text-decoration: underline;">מאגר קטעי הקוד המלא מ-EOPL (eopl_snippets_full.html)</a>:</strong> גישה נוחה למימושי השפות והמפרשים מתוך הספר.</li>
                    <li><strong>📑 <a href="guide_snippets_full.html" style="color: #059669; font-weight: 700; text-decoration: underline;">מאגר קטעי קוד מהמדריך (guide_snippets_full.html)</a>:</strong> תבניות קוד מרכזיות וקטעים שימושיים מתוך מדריך הלמידה.</li>
                </ul>
                                </div>
                                <div class="proglang-acc-tags">
                                    <span class="proglang-tag">מילון פונקציות</span>
                                    <span class="proglang-tag">קטעי EOPL</span>
                                    <span class="proglang-tag">קטעי המדריך</span>
                                </div>
                                <a href="functions_dictionary.html" class="proglang-acc-action-btn">
                                    <span>למילון הפונקציות המקיף</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>

                        <!-- פריט 5 (סגור בהתחלה) -->
                        <div class="proglang-acc-item" id="proglang-acc-5">
                            <button type="button" class="proglang-acc-header" onclick="window.__proglangToggleAcc(5)">
                                <div class="proglang-acc-header-left">
                                    <div class="proglang-acc-icon">📝</div>
                                    <div class="proglang-acc-header-text">
                                        <div class="proglang-acc-name">5. סיכום EOPL המלא ועוזר AI מובנה</div>
                                        <div class="proglang-acc-snippet">סיכום מלא של 4 שערי הקורס בסגנון מחברת עם מרקרים + עוזר AI זמין בכל עמוד</div>
                                    </div>
                                </div>
                                <div class="proglang-acc-chevron">▼</div>
                            </button>
                            <div class="proglang-acc-content">
                                <div class="proglang-acc-desc">
                                    כלי החזרה והתמיכה המסכמים באתר:
                <ul style="margin: 6px 0; padding-right: 18px; line-height: 1.6; font-size: 12.5px; color: #1e293b;">
                    <li><strong>📝 <a href="eopl_complete_summary.html" style="color: #059669; font-weight: 700; text-decoration: underline;">סיכום EOPL המלא (eopl_complete_summary.html)</a>:</strong> ריכוז כל 4 שערי הקורס (יסודות Scheme, אבולוציית המפרשים, זיכרון והעברת פרמטרים, ומערכות טיפוסים) בעיצוב מחברת עם מרקרים.</li>
                    <li><strong>🤖 עוזר AI מובנה:</strong> פועל בכל עמודי הקורס ועונה על שאלות על קוד Scheme, הרחבת מפרשים והסקת טיפוסים.</li>
                </ul>
                                </div>
                                <div class="proglang-acc-tags">
                                    <span class="proglang-tag">סיכום EOPL מלא</span>
                                    <span class="proglang-tag">4 שערי הקורס</span>
                                    <span class="proglang-tag">עוזר AI מובנה</span>
                                </div>
                                <a href="eopl_complete_summary.html" class="proglang-acc-action-btn">
                                    <span>לסיכום EOPL המלא</span>
                                    <span>←</span>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="proglang-footer">
                    <div class="proglang-footer-notice">
                        💬 מכירים חברים שלומדים את הקורס? נשמח שתשתפו אותם בקישור הישיר לאתר.
                    </div>
                    <div class="proglang-btn-row">
                        <button type="button" class="proglang-btn-secondary" id="proglang-welcome-copy-btn">
                            📋 העתקת קישור לאתר
                        </button>
                        <button type="button" class="proglang-btn-primary" id="proglang-welcome-start-btn">
                            🚀 הבנתי, בואו נתחיל
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('proglang-welcome-close-x');
        const startBtn = document.getElementById('proglang-welcome-start-btn');
        const copyBtn = document.getElementById('proglang-welcome-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseWelcomeModal);
        if (startBtn) startBtn.addEventListener('click', window.closeCourseWelcomeModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseWelcomeModal();
        });

        activeWelcomeEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseWelcomeModal();
        };
        document.addEventListener('keydown', activeWelcomeEscHandler);
    }

    function createShareModal() {
        injectStyles();
        removeShareModal();

        const backdrop = document.createElement('div');
        backdrop.id = 'proglang-share-backdrop';
        backdrop.className = 'proglang-backdrop no-invert';

        backdrop.innerHTML = `
            <div class="proglang-modal-card share-size" role="dialog" aria-modal="true" aria-labelledby="proglang-share-title">
                <button type="button" class="proglang-close-btn" id="proglang-share-close-x" aria-label="סגור חלון">✕</button>

                <div class="proglang-header">
                    <div class="proglang-badge">
                        <span>💙</span>
                        <span>לומדים ונהנים? עוזרים גם לחברים!</span>
                    </div>
                    <h2 class="proglang-title" id="proglang-share-title">נהנים מהלימוד בשפות תכנות? שתפו והמליצו! 😊</h2>
                    <p class="proglang-subtitle">שיתוף קורס שפות תכנות (20905) ומאגר הקורסים החינמי</p>
                </div>

                <div class="proglang-body">
                    <div class="proglang-share-box">
                        <p class="proglang-share-text">מאגר הקורסים והסיכומים שלנו מתעדכן באופן שוטף לרווחת הסטודנטים. אם האתר עוזר לכם להבין Scheme, מפרשי EOPL, מנגנוני זיכרון ומערכות טיפוסים — נשמח שתשתפו את הקישור הישיר בקבוצות הקורס!</p>
                    </div>

                    <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 12px 14px; margin-bottom: 14px;">
                        <label for="proglang-share-link-input" style="display: block; font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
                            📋 קישור ישיר לאתר (נטו קישור):
                        </label>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <input id="proglang-share-link-input" type="text" readonly value="https://summary-of-programming-languages.pages.dev/"
                                style="flex: 1; padding: 9px 12px; border: 1.5px solid #94a3b8; border-radius: 8px; font-size: 12.5px; background: #f8fafc; color: #0f172a; direction: ltr; text-align: left; font-family: monospace; font-weight: 600; outline: none;">
                            <button type="button" class="proglang-btn-primary" id="proglang-share-copy-btn" style="padding: 9px 15px; font-size: 13px; white-space: nowrap;">
                                <span>📋</span>
                                <span>העתק קישור</span>
                            </button>
                        </div>
                    </div>

                    <div class="proglang-share-hub-card">
                        <div style="flex: 1; min-width: 210px;">
                            <h4 style="margin: 0; font-size: 14px; font-weight: 800; color: #166534;">
                                🌐 מחפשים קורסים נוספים במדעי המחשב ומתמטיקה?
                            </h4>
                            <p style="margin: 4px 0 0 0; font-size: 12.5px; color: #15803d; line-height: 1.45;">
                                כל 11 הקורסים בפורטל הראשי: מתמטיקה (אינפי 1–2, ליניארית 1–2), שפות תכנות, OOP, מודלים חישוביים, בינה מלאכותית, מערכות הפעלה, רשתות וסייבר!
                            </p>
                        </div>
                        <a href="https://all-the-courses.pages.dev/" target="_blank" rel="noopener noreferrer" class="proglang-hub-btn">
                            <span>למאגר הקורסים הראשי</span>
                            <span>←</span>
                        </a>
                    </div>
                </div>

                <div class="proglang-footer">
                    <div class="proglang-footer-notice">
                        הכל פתוח וחינמי לחלוטין לטובת כל הסטודנטים באוניברסיטה הפתוחה.
                    </div>
                    <div class="proglang-btn-row">
                        <button type="button" class="proglang-btn-secondary" id="proglang-share-dismiss-btn">
                            סגור חלון
                        </button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const closeBtnX = document.getElementById('proglang-share-close-x');
        const dismissBtn = document.getElementById('proglang-share-dismiss-btn');
        const copyBtn = document.getElementById('proglang-share-copy-btn');

        if (closeBtnX) closeBtnX.addEventListener('click', window.closeCourseShareModal);
        if (dismissBtn) dismissBtn.addEventListener('click', window.closeCourseShareModal);
        if (copyBtn) {
            copyBtn.addEventListener('click', function () {
                const input = document.getElementById('proglang-share-link-input');
                if (input) {
                    input.select();
                    if (input.setSelectionRange) input.setSelectionRange(0, 99999);
                }
                copyCourseLink(this);
            });
        }

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) window.closeCourseShareModal();
        });

        activeShareEscHandler = (e) => {
            if (e.key === 'Escape') window.closeCourseShareModal();
        };
        document.addEventListener('keydown', activeShareEscHandler);
    }

    window.__proglangToggleAcc = function (index) {
        const item = document.getElementById(`proglang-acc-${index}`);
        if (!item) return;
        const isOpen = item.classList.contains('open');

        document.querySelectorAll('.proglang-acc-item').forEach(el => {
            if (el !== item) el.classList.remove('open');
        });

        if (isOpen) {
            item.classList.remove('open');
        } else {
            item.classList.add('open');
        }
    };

    window.showCourseWelcomeModal = function () {
        createWelcomeModal();
    };

    window.closeCourseWelcomeModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true'); } catch (e) {}
        if (activeWelcomeEscHandler) {
            document.removeEventListener('keydown', activeWelcomeEscHandler);
            activeWelcomeEscHandler = null;
        }
        const backdrop = document.getElementById('proglang-welcome-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };

    window.showCourseShareModal = function () {
        createShareModal();
    };

    window.closeCourseShareModal = function () {
        try { localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, Date.now().toString()); } catch (e) {}
        if (activeShareEscHandler) {
            document.removeEventListener('keydown', activeShareEscHandler);
            activeShareEscHandler = null;
        }
        const backdrop = document.getElementById('proglang-share-backdrop');
        if (!backdrop) return;
        backdrop.style.opacity = '0';
        backdrop.style.transition = 'opacity 0.22s ease';
        setTimeout(() => {
            if (backdrop.parentNode) backdrop.remove();
        }, 220);
    };


    function evaluateTriggers() {
        try {
            if (!isMainPage()) return;
            if (!isStorageAvailable()) return;

            const now = Date.now();
            let firstVisitTs = parseInt(localStorage.getItem(STORAGE_KEYS.FIRST_VISIT) || '0', 10);
            if (!firstVisitTs || isNaN(firstVisitTs)) {
                firstVisitTs = now;
                localStorage.setItem(STORAGE_KEYS.FIRST_VISIT, firstVisitTs.toString());
            }

            const welcomeShown = localStorage.getItem(STORAGE_KEYS.WELCOME_SHOWN) === 'true';

            // תרחיש 1: כניסה ראשונה אי-פעם לעמוד הראשי של האתר בלבד
            if (!welcomeShown) {
                localStorage.setItem(STORAGE_KEYS.WELCOME_SHOWN, 'true');
                setTimeout(() => {
                    createWelcomeModal();
                }, 800);
                return;
            }

            // תרחיש 2: משתמש חוזר (לאחר 24 שעות ומחזורי כל 5 ימים) - בעמוד הראשי בלבד
            const timeSinceFirstVisit = now - firstVisitTs;
            const lastShareTs = parseInt(localStorage.getItem(STORAGE_KEYS.SHARE_LAST_SHOWN) || '0', 10);

            if (timeSinceFirstVisit >= ONE_DAY_MS) {
                const timeSinceLastShare = now - lastShareTs;
                if (!lastShareTs || isNaN(lastShareTs) || timeSinceLastShare >= FIVE_DAYS_MS) {
                    localStorage.setItem(STORAGE_KEYS.SHARE_LAST_SHOWN, now.toString());
                    setTimeout(() => {
                        createShareModal();
                    }, 1200);
                }
            }
        } catch (e) {
            console.error('[proglangModals] Error evaluating triggers:', e);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', evaluateTriggers);
    } else {
        evaluateTriggers();
    }
})();
