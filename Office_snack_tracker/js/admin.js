/* ========================================
   ADMIN MODULE — manage snacks & restock
   ======================================== */

const Admin = (() => {
    const form = document.getElementById('form-add-snack');
    const restockGrid = document.getElementById('restock-grid');
    const activityLog = document.getElementById('activity-log');
    const btnClearLog = document.getElementById('btn-clear-log');
    const btnResetAll = document.getElementById('btn-reset-all');

    // ---------- Init ----------
    function init() {
        render();

        form?.addEventListener('submit', handleAddSnack);
        btnClearLog?.addEventListener('click', () => {
            SnackData.clearLog();
        });
        btnResetAll?.addEventListener('click', handleReset);

        window.addEventListener('snackdata-changed', render);
        window.addEventListener('snacklog-changed', renderLog);
    }

    // ---------- Render ----------
    function render() {
        renderRestockGrid();
        renderLog();
    }

    function renderRestockGrid() {
        if (!restockGrid) return;

        const snacks = SnackData.getAll();

        // Sort: lowest stock first
        const sorted = [...snacks].sort((a, b) => {
            const pA = SnackData.getStockPercent(a);
            const pB = SnackData.getStockPercent(b);
            return pA - pB;
        });

        restockGrid.innerHTML = sorted.map(snack => {
            const status = SnackData.getStatus(snack);
            return `
        <div class="restock-row">
          <div class="snack-emoji">${snack.emoji}</div>
          <div class="restock-info">
            <div class="snack-name">${snack.name}</div>
            <div class="stock-numbers">
              <span class="stock-current" style="color: var(--status-${status === 'good' ? 'good' : status === 'low' ? 'warn' : 'danger'})">${snack.quantity}</span>
              <span class="stock-max">/ ${snack.maxQuantity}</span>
            </div>
          </div>
          <div class="restock-controls">
            <input type="number" min="1" value="5" id="restock-qty-${snack.id}" data-id="${snack.id}">
            <button class="btn btn-primary btn-sm" onclick="Admin.restockItem('${snack.id}')">Restock</button>
            <button class="btn btn-danger btn-sm" onclick="Admin.deleteItem('${snack.id}')" title="Delete">🗑</button>
          </div>
        </div>
      `;
        }).join('');
    }

    function renderLog() {
        if (!activityLog) return;

        const log = SnackData.getLog();

        if (log.length === 0) {
            activityLog.innerHTML = '<li class="empty-state">No activity yet.</li>';
            return;
        }

        activityLog.innerHTML = log.slice(0, 50).map(entry => {
            const time = new Date(entry.time);
            const timeStr = time.toLocaleString(undefined, {
                month: 'short', day: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
            return `
        <li>
          <span>${entry.message}</span>
          <span class="log-time">${timeStr}</span>
        </li>
      `;
        }).join('');
    }

    // ---------- Handlers ----------
    function handleAddSnack(e) {
        e.preventDefault();

        const name = document.getElementById('snack-name')?.value.trim();
        const barcode = document.getElementById('snack-barcode')?.value.trim() || 'CUSTOM' + Date.now();
        const category = document.getElementById('snack-category')?.value;
        const emoji = document.getElementById('snack-emoji')?.value.trim() || '📦';
        const quantity = parseInt(document.getElementById('snack-quantity')?.value) || 0;
        const maxQuantity = parseInt(document.getElementById('snack-max')?.value) || 30;
        const lowThreshold = parseInt(document.getElementById('snack-threshold')?.value) || 5;

        if (!name) {
            showToast('Please enter a snack name', 'error');
            return;
        }

        SnackData.addSnack({
            name, barcode, category, emoji,
            quantity, maxQuantity, lowThreshold
        });

        showToast(`Added "${name}" to inventory!`, 'success');
        form.reset();
        // Reset defaults
        document.getElementById('snack-quantity').value = 20;
        document.getElementById('snack-max').value = 30;
        document.getElementById('snack-threshold').value = 5;
    }

    function restockItem(id) {
        const input = document.getElementById('restock-qty-' + id);
        const amount = parseInt(input?.value) || 0;
        if (amount <= 0) {
            showToast('Enter a valid restock amount', 'error');
            return;
        }

        const snack = SnackData.restock(id, amount);
        if (snack) {
            showToast(`Restocked ${snack.name} — now at ${snack.quantity}`, 'success');
        }
    }

    function deleteItem(id) {
        const snack = SnackData.getById(id);
        if (!snack) return;

        if (confirm(`Delete "${snack.name}" from inventory?`)) {
            SnackData.deleteSnack(id);
            showToast(`Deleted "${snack.name}"`, 'warning');
        }
    }

    function handleReset() {
        if (confirm('This will DELETE ALL snack data and logs. Are you sure?')) {
            if (confirm('Really? This cannot be undone.')) {
                SnackData.resetAll();
                showToast('All data has been reset', 'warning');
            }
        }
    }

    return { init, render, restockItem, deleteItem };
})();
