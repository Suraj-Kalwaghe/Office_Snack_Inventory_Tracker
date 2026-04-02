/* ========================================
   DATA LAYER — localStorage persistence
   ======================================== */

const SnackData = (() => {
    const STORAGE_KEY = 'snacktracker_inventory';
    const LOG_KEY = 'snacktracker_log';
    const INIT_KEY = 'snacktracker_initialized';

    // ---------- Default Snacks ----------
    const DEFAULT_SNACKS = [
        { id: 's1', name: 'Doritos Cool Ranch', barcode: '028400064545', category: 'chips', emoji: '🔵', quantity: 24, maxQuantity: 30, lowThreshold: 5 },
        { id: 's2', name: 'Lay\'s Classic', barcode: '028400055680', category: 'chips', emoji: '🥔', quantity: 18, maxQuantity: 30, lowThreshold: 5 },
        { id: 's3', name: 'Coca-Cola', barcode: '049000042559', category: 'drinks', emoji: '🥤', quantity: 12, maxQuantity: 24, lowThreshold: 4 },
        { id: 's4', name: 'Pepsi', barcode: '012000001253', category: 'drinks', emoji: '🥤', quantity: 15, maxQuantity: 24, lowThreshold: 4 },
        { id: 's5', name: 'Hello Panda Chocolate', barcode: '072320700397', category: 'Cookies', emoji: '🍪', quantity: 8, maxQuantity: 24, lowThreshold: 5 },
        { id: 's6', name: 'Snickers Bar', barcode: '040000424451', category: 'bars', emoji: '🍫', quantity: 20, maxQuantity: 30, lowThreshold: 5 },
        { id: 's7', name: 'KIND Nut Bar', barcode: '602652171642', category: 'bars', emoji: '🥜', quantity: 3, maxQuantity: 20, lowThreshold: 4 },
        { id: 's8', name: 'Goldfish Crackers', barcode: '014100085478', category: 'chips', emoji: '🐟', quantity: 10, maxQuantity: 20, lowThreshold: 4 },
        { id: 's9', name: 'Trail Mix', barcode: '070784502113', category: 'nuts', emoji: '🥜', quantity: 6, maxQuantity: 15, lowThreshold: 3 },
        { id: 's10', name: 'Bananas', barcode: 'FRUIT001', category: 'fruit', emoji: '🍌', quantity: 8, maxQuantity: 12, lowThreshold: 3 },
        { id: 's11', name: 'Apples', barcode: 'FRUIT002', category: 'fruit', emoji: '🍎', quantity: 5, maxQuantity: 12, lowThreshold: 3 },
        { id: 's12', name: 'Granola Bar', barcode: '016000275263', category: 'bars', emoji: '🌾', quantity: 2, maxQuantity: 20, lowThreshold: 5 },
        { id: 's13', name: 'Pringles Original', barcode: '038000845529', category: 'chips', emoji: '🥫', quantity: 14, maxQuantity: 20, lowThreshold: 4 },
        { id: 's14', name: 'Sparkling Water', barcode: '071537250039', category: 'drinks', emoji: '✨', quantity: 20, maxQuantity: 24, lowThreshold: 5 },
        { id: 's15', name: 'M&M\'s Peanut', barcode: '040000495796', category: 'candy', emoji: '🟤', quantity: 1, maxQuantity: 20, lowThreshold: 4 },
    ];

    // ---------- Initialization ----------
    function initialize() {
        if (!localStorage.getItem(INIT_KEY)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SNACKS));
            localStorage.setItem(LOG_KEY, JSON.stringify([]));
            localStorage.setItem(INIT_KEY, 'true');
        }
    }

    // ---------- CRUD ----------
    function getAll() {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    }

    function save(snacks) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(snacks));
        window.dispatchEvent(new CustomEvent('snackdata-changed'));
    }

    function getById(id) {
        return getAll().find(s => s.id === id) || null;
    }

    function getByBarcode(barcode) {
        return getAll().find(s => s.barcode === barcode) || null;
    }

    function addSnack(snack) {
        const snacks = getAll();
        snack.id = 's' + Date.now();
        snacks.push(snack);
        save(snacks);
        addLog(`Added "${snack.name}" (qty: ${snack.quantity})`);
        return snack;
    }

    function updateSnack(id, updates) {
        const snacks = getAll();
        const idx = snacks.findIndex(s => s.id === id);
        if (idx === -1) return null;
        Object.assign(snacks[idx], updates);
        save(snacks);
        return snacks[idx];
    }

    function deleteSnack(id) {
        let snacks = getAll();
        const target = snacks.find(s => s.id === id);
        snacks = snacks.filter(s => s.id !== id);
        save(snacks);
        if (target) addLog(`Deleted "${target.name}"`);
    }

    // ---------- Scan / Restock ----------
    function findByBarcodeFuzzy(snacks, barcode) {
        // Exact match first
        let match = snacks.find(s => s.barcode === barcode);
        if (match) return match;

        // Try stripping leading zero (EAN-13 → UPC-A)
        if (barcode.startsWith('0') && barcode.length === 13) {
            match = snacks.find(s => s.barcode === barcode.substring(1));
            if (match) return match;
        }

        // Try adding leading zero (UPC-A → EAN-13)
        if (!barcode.startsWith('0') && barcode.length === 12) {
            match = snacks.find(s => s.barcode === '0' + barcode);
            if (match) return match;
        }

        // Try matching without leading zeros on both sides
        const stripped = barcode.replace(/^0+/, '');
        match = snacks.find(s => s.barcode.replace(/^0+/, '') === stripped);
        return match || null;
    }

    function consumeOne(barcode) {
        const snacks = getAll();
        const snack = findByBarcodeFuzzy(snacks, barcode);
        if (!snack) return { success: false, error: 'not_found' };
        if (snack.quantity <= 0) return { success: false, error: 'out_of_stock', snack };

        snack.quantity -= 1;
        save(snacks);
        addLog(`Scanned "${snack.name}" — ${snack.quantity} left`);

        return {
            success: true,
            snack,
            isLow: snack.quantity <= snack.lowThreshold,
            isCritical: snack.quantity <= Math.floor(snack.lowThreshold / 2),
            isEmpty: snack.quantity === 0
        };
    }

    function restock(id, amount) {
        const snacks = getAll();
        const snack = snacks.find(s => s.id === id);
        if (!snack) return null;

        const added = Math.min(amount, snack.maxQuantity - snack.quantity);
        snack.quantity += added;
        save(snacks);
        addLog(`Restocked "${snack.name}" +${added} (now ${snack.quantity})`);
        return snack;
    }

    // ---------- Status Helpers ----------
    function getStatus(snack) {
        const pct = snack.maxQuantity > 0 ? snack.quantity / snack.maxQuantity : 0;
        if (snack.quantity <= 0) return 'critical';
        if (snack.quantity <= Math.floor(snack.lowThreshold / 2)) return 'critical';
        if (snack.quantity <= snack.lowThreshold) return 'low';
        return 'good';
    }

    function getStockPercent(snack) {
        return snack.maxQuantity > 0 ? Math.round((snack.quantity / snack.maxQuantity) * 100) : 0;
    }

    function getLowStockItems() {
        return getAll().filter(s => getStatus(s) !== 'good');
    }

    function getCriticalItems() {
        return getAll().filter(s => getStatus(s) === 'critical');
    }

    function getStats() {
        const all = getAll();
        let good = 0, low = 0, critical = 0;
        all.forEach(s => {
            const st = getStatus(s);
            if (st === 'good') good++;
            else if (st === 'low') low++;
            else critical++;
        });
        return { total: all.length, good, low, critical };
    }

    // ---------- Activity Log ----------
    function getLog() {
        const raw = localStorage.getItem(LOG_KEY);
        return raw ? JSON.parse(raw) : [];
    }

    function addLog(message) {
        const log = getLog();
        log.unshift({ message, time: new Date().toISOString() });
        // keep last 100 entries
        if (log.length > 100) log.length = 100;
        localStorage.setItem(LOG_KEY, JSON.stringify(log));
        window.dispatchEvent(new CustomEvent('snacklog-changed'));
    }

    function clearLog() {
        localStorage.setItem(LOG_KEY, JSON.stringify([]));
        window.dispatchEvent(new CustomEvent('snacklog-changed'));
    }

    // ---------- Reset ----------
    function resetAll() {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LOG_KEY);
        localStorage.removeItem(INIT_KEY);
        initialize();
        window.dispatchEvent(new CustomEvent('snackdata-changed'));
        window.dispatchEvent(new CustomEvent('snacklog-changed'));
    }

    // ---------- Category Labels ----------
    const CATEGORIES = {
        chips: '🥔 Chips & Crisps',
        drinks: '🥤 Drinks',
        bars: '🍫 Bars & Chocolate',
        nuts: '🥜 Nuts & Trail Mix',
        fruit: '🍎 Fruit & Healthy',
        candy: '🍬 Candy',
        other: '📦 Other',
    };

    function getCategoryLabel(cat) {
        return CATEGORIES[cat] || CATEGORIES.other;
    }

    return {
        initialize,
        getAll,
        getById,
        getByBarcode,
        addSnack,
        updateSnack,
        deleteSnack,
        consumeOne,
        restock,
        getStatus,
        getStockPercent,
        getLowStockItems,
        getCriticalItems,
        getStats,
        getLog,
        addLog,
        clearLog,
        resetAll,
        getCategoryLabel,
        CATEGORIES
    };
})();
