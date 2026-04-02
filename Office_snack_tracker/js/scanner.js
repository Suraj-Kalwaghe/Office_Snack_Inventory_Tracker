/* ========================================
   SCANNER MODULE — webcam barcode scanning
   Uses native BarcodeDetector API (Chrome 83+)
   with html5-qrcode as fallback.
   Always-on, auto-starts on page load.
   ======================================== */

const Scanner = (() => {
    let isScanning = false;
    let scanCooldown = false;
    let videoStream = null;
    let animFrameId = null;
    let html5QrCode = null;        // fallback only
    let usingNativeDetector = false;
    const COOLDOWN_MS = 1500;

    // ---------- Elements ----------
    const scanResult = document.getElementById('scan-result');
    const scanResultName = document.getElementById('scan-result-name');
    const scanResultDetail = document.getElementById('scan-result-detail');
    const scanResultIcon = scanResult?.querySelector('.scan-result-icon');
    const recentList = document.getElementById('recent-scans-list');
    const manualInput = document.getElementById('manual-barcode');
    const btnManual = document.getElementById('btn-manual-scan');
    const qrReaderEl = document.getElementById('qr-reader');

    // ---------- Init ----------
    function init() {
        btnManual?.addEventListener('click', handleManualScan);
        manualInput?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') handleManualScan();
        });

        // Auto-start
        startScanner();
    }

    // ---------- Status Overlay ----------
    function showScannerStatus(msg, isError) {
        let el = document.getElementById('scanner-status-msg');
        if (!el) {
            el = document.createElement('div');
            el.id = 'scanner-status-msg';
            el.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);' +
                'color:#fff;text-align:center;padding:1rem;font-size:0.85rem;z-index:10;max-width:90%;' +
                'background:rgba(0,0,0,0.6);border-radius:8px;';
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

    // ==========================================
    //  NATIVE BARCODE DETECTOR (fast path)
    // ==========================================
    async function startNativeScanner() {
        showScannerStatus('Starting camera...');

        // Create video element inside qr-reader div
        const video = document.createElement('video');
        video.id = 'scanner-video';
        video.setAttribute('autoplay', '');
        video.setAttribute('playsinline', '');
        video.setAttribute('muted', '');
        video.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:12px;';
        qrReaderEl.innerHTML = '';
        qrReaderEl.appendChild(video);

        // Get camera
        try {
            videoStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: 'environment',
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                }
            });
        } catch (err) {
            // Try without facingMode constraint
            try {
                videoStream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 } }
                });
            } catch (err2) {
                throw err2;
            }
        }

        video.srcObject = videoStream;
        await video.play();

        // Create barcode detector
        const detector = new BarcodeDetector({
            formats: ['upc_a', 'upc_e', 'ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code']
        });

        isScanning = true;
        usingNativeDetector = true;
        hideScannerStatus();

        // Continuous scan loop
        async function scanFrame() {
            if (!isScanning) return;

            try {
                const barcodes = await detector.detect(video);
                if (barcodes.length > 0 && !scanCooldown) {
                    const code = barcodes[0].rawValue;
                    console.log('📦 Native scan:', code, barcodes[0].format);
                    onScanSuccess(code);
                }
            } catch (e) {
                // Frame not ready yet, ignore
            }

            animFrameId = requestAnimationFrame(scanFrame);
        }

        // Start scanning loop
        animFrameId = requestAnimationFrame(scanFrame);
    }

    // ==========================================
    //  html5-qrcode FALLBACK (if native not available)
    // ==========================================
    async function startFallbackScanner() {
        showScannerStatus('Starting camera (compatibility mode)...');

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
        });

        const cameraConfig = { facingMode: "environment" };

        try {
            await html5QrCode.start(
                cameraConfig,
                { fps: 20, qrbox: { width: 280, height: 180 } },
                (decodedText, decodedResult) => {
                    console.log('📦 Fallback scan:', decodedText, decodedResult?.result?.format?.formatName);
                    onScanSuccess(decodedText);
                },
                () => { }
            );
        } catch (err) {
            // Try by camera ID
            const devices = await Html5Qrcode.getCameras();
            if (devices && devices.length > 0) {
                await html5QrCode.start(
                    devices[0].id,
                    { fps: 20, qrbox: { width: 280, height: 180 } },
                    (decodedText) => {
                        console.log('📦 Fallback scan:', decodedText);
                        onScanSuccess(decodedText);
                    },
                    () => { }
                );
            } else {
                throw err;
            }
        }

        isScanning = true;
        usingNativeDetector = false;
        hideScannerStatus();
    }

    // ==========================================
    //  START / STOP
    // ==========================================
    async function startScanner() {
        if (isScanning) return;

        showScannerStatus('Requesting camera access...');

        try {
            // Check if getUserMedia is available
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                const msg = window.location.protocol === 'file:'
                    ? 'Camera requires a web server. Run: python3 -m http.server 8080'
                    : 'Camera requires HTTPS or localhost.';
                showScannerStatus(msg, true);
                return;
            }

            // Prefer native BarcodeDetector (much faster)
            if ('BarcodeDetector' in window) {
                console.log('✅ Using native BarcodeDetector API');
                await startNativeScanner();
            } else {
                console.log('⚠️ Native BarcodeDetector not available, using fallback');
                await startFallbackScanner();
            }

        } catch (err) {
            console.error('Scanner error:', err);
            const errStr = String(err.message || err);
            let userMsg = 'Camera error: ' + errStr;
            if (errStr.includes('NotAllowed') || errStr.includes('Permission')) {
                userMsg = 'Camera permission denied. Click the 🔒 icon in the address bar → Allow camera → Refresh.';
            } else if (errStr.includes('NotFound') || errStr.includes('DevicesNotFound')) {
                userMsg = 'No camera found. Connect a webcam and refresh.';
            } else if (errStr.includes('NotReadable') || errStr.includes('TrackStartError')) {
                userMsg = 'Camera in use by another app. Close it and refresh.';
            }
            showScannerStatus(userMsg, true);
        }
    }

    async function stopScanner() {
        isScanning = false;

        // Stop native scanner
        if (animFrameId) {
            cancelAnimationFrame(animFrameId);
            animFrameId = null;
        }
        if (videoStream) {
            videoStream.getTracks().forEach(t => t.stop());
            videoStream = null;
        }

        // Stop fallback scanner
        if (html5QrCode) {
            try {
                await html5QrCode.stop();
                html5QrCode.clear();
            } catch (e) { }
            html5QrCode = null;
        }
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
            playBeep();
            flashViewfinder();
            showScanResult(
                result.snack.emoji + ' ' + result.snack.name,
                `Remaining: ${result.snack.quantity} / ${result.snack.maxQuantity}`,
                false
            );
            addRecentScan(result.snack);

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

        clearTimeout(showScanResult._timeout);
        showScanResult._timeout = setTimeout(() => {
            scanResult.style.display = 'none';
        }, 4000);
    }

    function flashViewfinder() {
        const vf = document.getElementById('scanner-viewfinder');
        if (!vf) return;
        vf.style.boxShadow = '0 0 30px rgba(34, 197, 94, 0.6)';
        vf.style.borderColor = 'rgba(34, 197, 94, 0.5)';
        setTimeout(() => {
            vf.style.boxShadow = '';
            vf.style.borderColor = '';
        }, 500);
    }

    function addRecentScan(snack) {
        const empty = recentList?.querySelector('.empty-state');
        if (empty) empty.remove();

        const li = document.createElement('li');
        li.innerHTML = `
      <span>${snack.emoji} ${snack.name}</span>
      <span class="scan-time">${new Date().toLocaleTimeString()}</span>
    `;
        recentList?.prepend(li);

        while (recentList?.children.length > 20) {
            recentList.removeChild(recentList.lastChild);
        }
    }

    // ---------- Audio Feedback ----------
    function playBeep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.15);
        } catch (e) { }
    }

    // ---------- Cleanup ----------
    function destroy() {
        stopScanner();
    }

    return { init, destroy, startScanner, stopScanner };
})();
