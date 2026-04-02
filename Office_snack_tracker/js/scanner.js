/* ========================================
   SCANNER MODULE — webcam barcode scanning
   Always-on continuous scanning, auto-starts on page load.
   ======================================== */

const Scanner = (() => {
    let html5QrCode = null;
    let isScanning = false;
    let scanCooldown = false;
    const COOLDOWN_MS = 1500; // 1.5s between scans to prevent double-scans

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
        // Hide start button — scanner auto-starts
        if (btnStart) btnStart.style.display = 'none';
        if (btnStop) btnStop.style.display = 'none';

        btnManual?.addEventListener('click', handleManualScan);
        manualInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleManualScan();
        });

        // Auto-start scanner immediately
        startScanner();
    }

    // ---------- Status message in viewfinder ----------
    function showScannerStatus(msg, isError) {
        let el = document.getElementById('scanner-status-msg');
        if (!el) {
            el = document.createElement('div');
            el.id = 'scanner-status-msg';
            el.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:#fff;text-align:center;padding:1rem;font-size:0.85rem;z-index:5;max-width:90%;';
            const viewfinder = document.getElementById('scanner-viewfinder');
            if (viewfinder) {
                viewfinder.style.position = 'relative';
                viewfinder.appendChild(el);
            }
        }
        el.style.color = isError ? '#ef4444' : '#94a3b8';
        el.textContent = msg;
    }

    function hideScannerStatus() {
        const el = document.getElementById('scanner-status-msg');
        if (el) el.remove();
    }

    // ---------- Start / Stop ----------
    async function startScanner() {
        if (isScanning) return;

        showScannerStatus('Starting camera...');

        try {
            // Check if getUserMedia is available
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                const msg = window.location.protocol === 'file:'
                    ? 'Camera requires a web server. Run: python3 -m http.server 8080, then open http://localhost:8080'
                    : window.location.hostname !== 'localhost' && window.location.protocol !== 'https:'
                        ? 'Camera requires HTTPS or localhost. Open http://localhost:8080 instead of ' + window.location.host
                        : 'Camera API not available in this browser.';
                showScannerStatus(msg, true);
                return;
            }

            // Explicitly enable all common barcode formats
            const formatsToSupport = [
                Html5QrcodeSupportedFormats.UPC_A,
                Html5QrcodeSupportedFormats.UPC_E,
                Html5QrcodeSupportedFormats.EAN_13,
                Html5QrcodeSupportedFormats.EAN_8,
                Html5QrcodeSupportedFormats.CODE_128,
                Html5QrcodeSupportedFormats.CODE_39,
                Html5QrcodeSupportedFormats.QR_CODE,
            ];

            html5QrCode = new Html5Qrcode('qr-reader', {
                formatsToSupport,
                verbose: false,
                // Use native BarcodeDetector API if available (MUCH faster)
                useBarCodeDetectorIfSupported: true
            });

            const cameraConfig = { facingMode: "environment" };

            await html5QrCode.start(
                cameraConfig,
                {
                    fps: 30,           // scan as fast as possible
                    qrbox: undefined,  // scan the ENTIRE viewfinder (no small box)
                    disableFlip: false,
                },
                (decodedText, decodedResult) => {
                    console.log('📦 Barcode detected:', decodedText, decodedResult?.result?.format?.formatName);
                    onScanSuccess(decodedText);
                },
                () => { } // ignore scan failures
            );

            isScanning = true;
            hideScannerStatus();

        } catch (err) {
            console.error('Scanner start error:', err);

            // Try fallback: camera by device ID
            try {
                showScannerStatus('Trying alternative camera...');
                const devices = await Html5Qrcode.getCameras();
                if (devices && devices.length > 0) {
                    const formatsToSupport = [
                        Html5QrcodeSupportedFormats.UPC_A,
                        Html5QrcodeSupportedFormats.UPC_E,
                        Html5QrcodeSupportedFormats.EAN_13,
                        Html5QrcodeSupportedFormats.EAN_8,
                        Html5QrcodeSupportedFormats.CODE_128,
                        Html5QrcodeSupportedFormats.CODE_39,
                        Html5QrcodeSupportedFormats.QR_CODE,
                    ];
                    html5QrCode = new Html5Qrcode('qr-reader', {
                        formatsToSupport,
                        verbose: false,
                        useBarCodeDetectorIfSupported: true
                    });
                    await html5QrCode.start(
                        devices[0].id,
                        { fps: 30, disableFlip: false },
                        (decodedText, decodedResult) => {
                            console.log('📦 Barcode detected:', decodedText, decodedResult?.result?.format?.formatName);
                            onScanSuccess(decodedText);
                        },
                        () => { }
                    );
                    isScanning = true;
                    hideScannerStatus();
                    return;
                }
            } catch (fallbackErr) {
                console.error('Fallback camera error:', fallbackErr);
            }

            // Show detailed error
            const errStr = String(err.message || err);
            let userMsg = 'Camera error: ' + errStr;
            if (errStr.includes('NotAllowed') || errStr.includes('Permission')) {
                userMsg = 'Camera permission denied. Click the camera icon in the address bar → Allow → then refresh.';
            } else if (errStr.includes('NotFound') || errStr.includes('DevicesNotFound')) {
                userMsg = 'No camera found. Connect a webcam and refresh.';
            } else if (errStr.includes('NotReadable') || errStr.includes('TrackStartError')) {
                userMsg = 'Camera in use by another app. Close it and refresh.';
            }
            showScannerStatus(userMsg, true);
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

        // Auto hide after 4s
        clearTimeout(showScanResult._timeout);
        showScanResult._timeout = setTimeout(() => {
            scanResult.style.display = 'none';
        }, 4000);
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
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + 0.15);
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
