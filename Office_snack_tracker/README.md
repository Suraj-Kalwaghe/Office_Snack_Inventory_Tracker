# 🍿 Snack Tracker

Office snack bar inventory tracker with webcam barcode scanning.

## Features

- **📸 Barcode Scanner** — Scan snacks via webcam or enter barcodes manually
- **📊 HR Dashboard** — Real-time inventory overview with color-coded stock levels
- **⚙️ Admin Panel** — Add snacks, restock items, view activity log
- **🔔 Low Stock Alerts** — Browser notifications when items run critically low

## Quick Start

```bash
# Serve locally (any static server works)
python3 -m http.server 8080

# Then open http://localhost:8080
```

## Tech Stack

- Vanilla HTML / CSS / JavaScript
- [html5-qrcode](https://github.com/mebjas/html5-qrcode) for barcode scanning (CDN)
- localStorage for data persistence
- No backend required

## Usage

1. **Scanner tab** — Click "Start Scanner", hold a snack barcode in front of the webcam
2. **Dashboard tab** — View all inventory levels, search/filter by status
3. **Admin tab** — Add new snacks, restock items, manage inventory
