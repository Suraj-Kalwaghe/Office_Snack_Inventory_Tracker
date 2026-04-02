/* ========================================
   SCANNER MODULE — webcam barcode scanning
   ======================================== */

const Scanner = (() => {
    let html5QrCode = null;
    let isScanning = false;
    let scanCooldown = false;
    const COOLDOWN_MS = 2000;

    // ---------- Elements ----------
    const btnStart = document.getElementById('btn-start-scanner');
    const btnStop = document.getElementById('btn-stop-scanner');
    const scanResult = document.getElementById('scan-result');
    const scanResultName = document.getElementById('scan-result-name');
    const scanResultDetail = document.getElementById('scan-result-detail');
    const scanResultIcon = scanResult?.querySelector('.scan-result-icon');
    const recentList = document.getElementById('recent-scans-list');
    const manualInput = document.getElementById('manual-barcode');
    const btnManual = document.getElementById('btn-manual-scan');

    // ---------- Init ----------
    function init() {
        btnStart?.addEventListener('click', startScanner);
        btnStop?.addEventListener('click', stopScanner);
        btnManual?.addEventListener('click', handleManualScan);
        manualInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleManualScan();
        });
    }

    // ---------- Start / Stop ----------
    async function startScanner() {
        if (isScanning) return;

        try {
            html5QrCode = new Html5Qrcode('qr-reader');

            const devices = await Html5Qrcode.getCameras();
            if (!devices || devices.length === 0) {
                showToast('No camera found. Please connect a webcam.', 'error');
                return;
            }

            // Prefer back camera on mobile, any camera on desktop
            const cameraId = devices.length > 1 ? devices[devices.length - 1].id : devices[0].id;

            await html5QrCode.start(
                cameraId,
                {
                    fps: 10,
                    qrbox: { width: 250, height: 150 },
                    aspectRatio: 4 / 3,
                },
                onScanSuccess,
                () => { } // ignore scan failures (no match yet)
            );

            isScanning = true;
            btnStart.style.display = 'none';
            btnStop.style.display = 'inline-flex';
        } catch (err) {
            console.error('Scanner start error:', err);
            showToast('Camera error: ' + (err.message || err), 'error');
        }
    }

    async function stopScanner() {
        if (!isScanning || !html5QrCode) return;

        try {
            await html5QrCode.stop();
            html5QrCode.clear();
        } catch (err) {
            console.warn('Scanner stop error:', err);
        }

        isScanning = false;
        btnStart.style.display = 'inline-flex';
        btnStop.style.display = 'none';
    }

    // ---------- Scan Handler ----------
    function onScanSuccess(decodedText) {
        if (scanCooldown) return;
        scanCooldown = true;
        setTimeout(() => { scanCooldown = false; }, COOLDOWN_MS);

        processBarcode(decodedText);
    }

    function handleManualScan() {
        const barcode = manualInput?.value.trim();
        if (!barcode) return;
        processBarcode(barcode);
        manualInput.value = '';
    }

    function processBarcode(barcode) {
        const result = SnackData.consumeOne(barcode);

        if (result.success) {
            // Success feedback
            playBeep();
            showScanResult(
                result.snack.emoji + ' ' + result.snack.name,
                `Remaining: ${result.snack.quantity} / ${result.snack.maxQuantity}`,
                false
            );
            addRecentScan(result.snack);

            // Low stock warnings
            if (result.isEmpty) {
                showToast(`🚨 ${result.snack.name} is OUT OF STOCK!`, 'error');
            } else if (result.isCritical) {
                showToast(`⚠️ ${result.snack.name} is critically low! (${result.snack.quantity} left)`, 'warning');
            } else if (result.isLow) {
                showToast(`📉 ${result.snack.name} is running low (${result.snack.quantity} left)`, 'warning');
            }

        } else if (result.error === 'out_of_stock') {
            showScanResult(
                result.snack.emoji + ' ' + result.snack.name,
                'OUT OF STOCK!',
                true
            );
            showToast(`${result.snack.name} is completely out of stock!`, 'error');

        } else {
            showScanResult(
                'Unknown barcode: ' + barcode,
                'This item isn\'t in the system. Add it via the Admin panel.',
                true
            );
            showToast('Unknown barcode — item not found', 'error');
        }
    }

    // ---------- UI Helpers ----------
    function showScanResult(name, detail, isError) {
        scanResult.style.display = 'flex';
        scanResult.className = 'scan-result' + (isError ? ' error' : '');
        scanResultIcon.textContent = isError ? '❌' : '✅';
        scanResultName.textContent = name;
        scanResultDetail.textContent = detail;

        // Auto hide after 5s
        clearTimeout(showScanResult._timeout);
        showScanResult._timeout = setTimeout(() => {
            scanResult.style.display = 'none';
        }, 5000);
    }

    function addRecentScan(snack) {
        // Remove empty state
        const empty = recentList?.querySelector('.empty-state');
        if (empty) empty.remove();

        const li = document.createElement('li');
        li.innerHTML = `
      <span>${snack.emoji} ${snack.name}</span>
      <span class="scan-time">${new Date().toLocaleTimeString()}</span>
    `;
        recentList?.prepend(li);

        // Keep max 20
        while (recentList?.children.length > 20) {
            recentList.removeChild(recentList.lastChild);
        }
    }

    // ---------- Audio Feedback ----------
    function playBeep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = ctx.createOscillator();
            const gain = ctx.createGain();

            oscillator.connect(gain);
            gain.connect(ctx.destination);

            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(880, ctx.currentTime);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + 0.2);
        } catch (e) {
            // Audio not supported — silent fallback
        }
    }

    // ---------- Cleanup ----------
    function destroy() {
        stopScanner();
    }

    return { init, destroy, startScanner, stopScanner };
})();
