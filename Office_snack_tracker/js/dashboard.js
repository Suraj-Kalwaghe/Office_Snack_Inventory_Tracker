/* ========================================
   DASHBOARD MODULE — inventory overview
   ======================================== */

const Dashboard = (() => {
    const grid = document.getElementById('inventory-grid');
    const statTotal = document.getElementById('stat-total');
    const statLow = document.getElementById('stat-low');
    const statCritical = document.getElementById('stat-critical');
    const statGood = document.getElementById('stat-good');
    const alertBadge = document.getElementById('alert-badge');
    const searchInput = document.getElementById('dashboard-search');
    const filterChips = document.querySelectorAll('.chip[data-filter]');

    let currentFilter = 'all';
    let searchQuery = '';

    // ---------- Init ----------
    function init() {
        render();

        // Listen for data changes
        window.addEventListener('snackdata-changed', render);

        // Search
        searchInput?.addEventListener('input', (e) => {
            searchQuery = e.target.value.toLowerCase();
            renderGrid();
        });

        // Filter chips
        filterChips.forEach(chip => {
            chip.addEventListener('click', () => {
                filterChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                currentFilter = chip.dataset.filter;
                renderGrid();
            });
        });
    }

    // ---------- Render ----------
    function render() {
        updateStats();
        renderGrid();
        checkAlerts();
    }

    function updateStats() {
        const stats = SnackData.getStats();
        statTotal.textContent = stats.total;
        statLow.textContent = stats.low;
        statCritical.textContent = stats.critical;
        statGood.textContent = stats.good;

        // Update badge on tab
        const alertCount = stats.low + stats.critical;
        if (alertCount > 0) {
            alertBadge.style.display = 'inline';
            alertBadge.textContent = alertCount;
        } else {
            alertBadge.style.display = 'none';
        }
    }

    function renderGrid() {
        if (!grid) return;

        let snacks = SnackData.getAll();

        // Apply filter
        if (currentFilter !== 'all') {
            snacks = snacks.filter(s => SnackData.getStatus(s) === currentFilter);
        }

        // Apply search
        if (searchQuery) {
            snacks = snacks.filter(s =>
                s.name.toLowerCase().includes(searchQuery) ||
                s.category.toLowerCase().includes(searchQuery) ||
                s.barcode.toLowerCase().includes(searchQuery)
            );
        }

        // Sort: critical first, then low, then good
        const order = { critical: 0, low: 1, good: 2 };
        snacks.sort((a, b) => order[SnackData.getStatus(a)] - order[SnackData.getStatus(b)]);

        grid.innerHTML = snacks.length === 0
            ? '<p style="color: var(--text-muted); text-align: center; grid-column: 1/-1; padding: 2rem;">No snacks match your search.</p>'
            : snacks.map(snack => renderCard(snack)).join('');
    }

    function renderCard(snack) {
        const status = SnackData.getStatus(snack);
        const pct = SnackData.getStockPercent(snack);

        return `
      <div class="snack-card status-${status}">
        <div class="snack-card-header">
          <div class="snack-emoji">${snack.emoji}</div>
          <div>
            <div class="snack-name">${snack.name}</div>
            <div class="snack-category">${snack.category}</div>
          </div>
        </div>
        <div class="snack-stock">
          <div class="stock-bar-bg">
            <div class="stock-bar-fill ${status}" style="width: ${pct}%"></div>
          </div>
          <div class="stock-numbers">
            <span class="stock-current">${snack.quantity}</span>
            <span class="stock-max">/ ${snack.maxQuantity}</span>
          </div>
        </div>
        <span class="snack-status-badge badge-${status}">
          ${status === 'good' ? '● In Stock' : status === 'low' ? '● Low Stock' : '● Critical'}
        </span>
      </div>
    `;
    }

    // ---------- Alerts ----------
    function checkAlerts() {
        const critical = SnackData.getCriticalItems();
        if (critical.length > 0) {
            showLowStockModal(critical);
            sendBrowserNotification(critical);
        }
    }

    function showLowStockModal(items) {
        // Only show once per session per set of items
        const key = items.map(i => i.id).sort().join(',');
        if (showLowStockModal._lastKey === key) return;
        showLowStockModal._lastKey = key;

        const modal = document.getElementById('low-stock-modal');
        const list = document.getElementById('low-stock-list');
        if (!modal || !list) return;

        list.innerHTML = items.map(s => `
      <li>
        <span>${s.emoji} ${s.name}</span>
        <span style="color: var(--status-danger); font-weight: 700;">${s.quantity} left</span>
      </li>
    `).join('');

        modal.style.display = 'flex';
    }

    function sendBrowserNotification(items) {
        if (!('Notification' in window)) return;
        if (Notification.permission !== 'granted') return;

        // Throttle: max once per 5 minutes
        const now = Date.now();
        if (sendBrowserNotification._lastTime && now - sendBrowserNotification._lastTime < 300000) return;
        sendBrowserNotification._lastTime = now;

        const names = items.map(i => i.name).join(', ');
        new Notification('🍿 Snack Tracker — Low Stock!', {
            body: `Running low: ${names}`,
            icon: '🍿',
            tag: 'snacktracker-low-stock'
        });
    }

    return { init, render };
})();
