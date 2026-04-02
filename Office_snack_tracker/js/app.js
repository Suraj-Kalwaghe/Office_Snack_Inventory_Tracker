/* ========================================
   APP CONTROLLER — main entry point
   ======================================== */

// ---------- Toast System ----------
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = { success: '✅', warning: '⚠️', error: '❌' };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.success}</span>
    <span>${message}</span>
  `;

    container.appendChild(toast);

    // Auto remove
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(40px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// ---------- Tab Navigation ----------
function initNavigation() {
    const tabs = document.querySelectorAll('.nav-tab');
    const views = document.querySelectorAll('.view');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.view;

            // Update tabs
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            // Update views
            views.forEach(v => {
                v.classList.remove('active');
                if (v.id === 'view-' + target) {
                    v.classList.add('active');
                }
            });

            // Stop scanner when leaving scanner view
            if (target !== 'scanner') {
                Scanner.stopScanner();
            }
        });
    });
}

// ---------- Modal Controls ----------
function initModal() {
    const modal = document.getElementById('low-stock-modal');
    const closeBtn = document.getElementById('modal-close');
    const dismissBtn = document.getElementById('modal-dismiss');
    const backdrop = modal?.querySelector('.modal-backdrop');

    const close = () => { if (modal) modal.style.display = 'none'; };

    closeBtn?.addEventListener('click', close);
    dismissBtn?.addEventListener('click', close);
    backdrop?.addEventListener('click', close);
}

// ---------- Notification Permission ----------
function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        // Ask after a short delay so it's not jarring
        setTimeout(() => {
            Notification.requestPermission();
        }, 3000);
    }
}

// ---------- App Init ----------
document.addEventListener('DOMContentLoaded', () => {
    // Init data
    SnackData.initialize();

    // Init modules
    Scanner.init();
    Dashboard.init();
    Admin.init();

    // Init navigation
    initNavigation();
    initModal();

    // Request notifications
    requestNotificationPermission();

    console.log('🍿 Snack Tracker initialized!');
});
