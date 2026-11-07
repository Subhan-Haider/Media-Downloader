<div align="center">
  <img src="public/logo.png" alt="Ultimate Media Downloader Logo" width="200" />
</div>

# Ultimate Media Downloader

A modern, high-performance web application that allows you to easily download media from **YouTube**, **Instagram**, and **TikTok**. Built with Next.js, React, and `yt-dlp`, this application features a beautiful UI, a background download queue, and a persistent media library.

## ✨ Features

- **Multi-Platform Support:** Download videos, audio, and images from YouTube, Instagram (Posts & Reels), and TikTok.
- **Background Queue System:** Don't wait for large files! Add videos to the queue and let the server download them in the background. You can track progress in real-time.
- **Media Library:** All your downloaded files are saved to the server and organized in a beautiful Library gallery for easy viewing, playing, and redownloading.
- **Best Quality Auto-Merging:** Automatically grabs the absolute highest quality video available (up to 4K) and merges it with the best audio track using `ffmpeg`.
- **Beautiful Modern UI:** Glassmorphism-inspired aesthetic with dark mode and smooth micro-animations.

---

## 🚀 Getting Started & Setup Guide

### 1. Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed on your machine.
You must also have **Python (3.7+)** installed on your system to use the advanced Instagram image scraper.

### 2. Installation
Clone this repository to your local machine:
```bash
git clone https://github.com/Subhan-Haider/Media-Downloader.git
cd Media-Downloader
```

Then, install the required Node and Python dependencies:
```bash
npm install
pip install instaloader curl-cffi
```

### 3. Running the App
Start the high-performance Rust backend:
```bash
npm run rust:start # or npm run rust:dev
```

In another terminal, start the Next.js frontend:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser to start downloading!

---

## 🦀 Rust High-Performance Engine
The backend has been ported to Rust using **Axum**, **Tokio**, and **Reqwest** for lightning-fast speeds:
- **Multi-Threaded Segmented Range Downloads:** Splits large files into parallel byte-range streams, saturating your network bandwidth.
- **Zero-Copy Media Streaming:** Supports full `206 Partial Content` (range requests) for instant video seeking with minimal CPU/RAM usage.
- **Asynchronous Background Queue Worker:** Non-blocking Tokio worker queue with concurrent processing and real-time progress updates.
- **Automated Next.js Integration:** Next.js automatically proxies `/api/*` requests to the Rust server via `beforeFiles` rewrites.

---

## 🛠 Troubleshooting

### Python `pip install` Error (`externally-managed-environment`)
Modern Linux distributions block system-wide `pip install` commands by default. You have a few options to fix this:

**Option A: Use a Virtual Environment (Recommended)**
This keeps your Python dependencies isolated for this specific project.
```bash
python3 -m venv venv
source venv/bin/activate
pip install instaloader curl-cffi
```
or

```bash
git pull
rm -rf node_modules venv .next
npm install
npm run build
python3 -m venv venv
source venv/bin/activate
pip install instaloader curl-cffi
pm2 restart media-downloader
```
*(Note: You will need to run `source venv/bin/activate` every time you open a new terminal to work on this project before running your python scripts.)*

**Option B: Use `pipx`**
If `instaloader` is meant to be used as a standalone command-line tool, `pipx` is a great way to install it system-wide without breaking the environment.
```bash
sudo apt install pipx
pipx install instaloader
```

### Next.js Warning (`multiple lockfiles`)
You might see a Turbopack warning: `Next.js inferred your workspace root, but it may not be correct.` 

This happens if Next.js finds a stray `package-lock.json` file in your home directory (e.g., `~/package-lock.json`), in addition to the one inside your project.

**How to fix it:**
If you didn't intentionally set up a Node project in your root home directory, you can simply delete the stray lockfile:
```bash
rm ~/package-lock.json
```
After deleting it, restart your Next.js dev server, and the warning should be gone!

---

## 🍪 YouTube Cookies (Age-Restricted & Private Videos)

Some YouTube videos require you to be signed in to download them (e.g. age-restricted content). You can fix this by providing your browser's YouTube cookies to the app.

### How to Get Your Cookies

1. Open **Chrome** and make sure you are **signed into YouTube**
2. Install the [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc) browser extension
3. Navigate to [youtube.com](https://youtube.com)
4. Click the extension icon → **Export** → save as `youtube_cookies.txt`

### Where to Save the File on Your Server

Place the file at:
```
~/Media-Downloader/data/youtube_cookies.txt
```

Using the terminal:
```bash
cd ~/Media-Downloader/data
nano youtube_cookies.txt
# Paste your cookie content, then Ctrl+O → Enter to save, Ctrl+X to exit
```

### Using the Admin Dashboard (Easiest Way)

You can also upload cookies directly from the web UI — no SSH needed:
1. Go to your **Admin Dashboard → Settings**
2. Find the **YouTube Cookies** section
3. Paste the contents of your `youtube_cookies.txt` file and save

> **Note:** Cookies expire after about 1 year. If age-restricted downloads stop working, just export fresh cookies from your browser and re-upload them.

---



If you want to run this application permanently on a Linux server (like an Ubuntu VPS) or run it on a different port, follow these steps:

### Full Server Installation & Update Script (Copy & Paste)
Run this entire block in your server's terminal from inside the `Media-Downloader` directory to pull the latest code, install dependencies, build the app, and restart it in the background:

```bash
# 1. Pull the latest code
git stash
git pull

# 2. Clean install
rm -rf node_modules .next
npm install

# 3. Delete venv BEFORE building (prevents Turbopack symlink panic on Linux)
deactivate 2>/dev/null; rm -rf venv

# 4. Build the Next.js production app
npm run build

# 5. Recreate the Python virtual environment AFTER build
python3 -m venv venv
source venv/bin/activate
pip install instaloader curl-cffi

# 6. Install PM2 globally (if you haven't already)
sudo npm install -g pm2

# 7. Build both Rust backend & Next.js frontend
npm run server:build

# 8. Start both services with PM2
pm2 start ecosystem.config.js

# 9. Save PM2 processes so they restart automatically on server boot
pm2 save
pm2 startup
```

### Running in Production on Your Server
The production configuration uses `ecosystem.config.js` to run the **Rust download engine** (port 4000) and the **Next.js frontend** (port 3000) side-by-side with automatic crash recovery:

1. **Build for Production:**
   ```bash
   npm run server:build # Compiles Rust release binary & Next.js production build
   ```

2. **Start with PM2:**
   ```bash
   pm2 start ecosystem.config.js
   pm2 save
   ```

3. **Or Run Directly Without PM2:**
   ```bash
   npm run server:start
   ```

4. **Updating the Server:**
   ```bash
   git pull origin main
   npm run server:build
   pm2 restart ecosystem.config.js
   ```

### Changing the Port
By default, Next.js runs on port `3000`. If you want to change the port (e.g., to port `8080`), you can pass the port flag when starting the app:

**For Development:**
```bash
npm run dev -- -p 8080
```

**For Production / PM2:**
```bash
# Start directly
npm run start -- -p 8080

# Or start with PM2
pm2 start npm --name "media-downloader" -- run start -- -p 8080
```

### 🎨 Rebranding Tool (Customizer)
Want to change the app name, description, or GitHub links to your own? We've included a standalone Windows graphical tool that automatically finds and replaces branding strings across the entire project safely!

<a href="https://apps.microsoft.com/detail/9P3HKF1XTMW2?hl=en&gl=CA&ocid=pdpshare">
  <img src="https://get.microsoft.com/images/en-us%20dark.svg" width="200" alt="Get it from Microsoft"/>
</a>

1. Locate `RebrandTool.exe` inside the `rebrand-tool/` folder.
2. Double-click the `.exe` file to open the modern UI.
3. Enter your old values (pre-filled with defaults) and your new values.
4. Select optional Image Assets to replace the logo and favicon (automatically converts images to `.png`!)
5. Click **Start Rebranding**.

---

## 📂 Project Structure

- `src/app/page.tsx` - The main downloader interface.
- `src/app/queue/page.tsx` - The background download queue monitor.
- `src/app/library/page.tsx` - Your personal gallery of downloaded media.
- `src/app/api/queue/route.ts` - The backend engine handling yt-dlp, format selection, and ffmpeg merging.
- `data/` - Secure storage for the `db.json` database and the `/library/` where all downloaded media is saved.

## 🛠️ Technology Stack
- **Frontend:** Next.js (App Router), React 19, Lucide React Icons
- **Backend:** Node.js, Next.js API Routes, Local JSON Database
- **Extraction & Merging:** `youtube-dl-exec` (yt-dlp interface), `ffmpeg-static`, `instaloader` (Python)

---

## 🧠 How It Works (The Tri-Layer Extraction Engine)

The backend uses a smart routing system to ensure your media is downloaded flawlessly. When you submit a URL, it goes through a multi-stage fallback process:

```mermaid
flowchart TD
    A[User Submits URL] --> B{Is it a Video/Audio?}
    B -- Yes --> C[yt-dlp Engine]
    C --> D{Success?}
    D -- Yes --> E[Merge with ffmpeg & Save]
    D -- No --> F[Throw specific error]
    
    B -- No (It's an Image/Carousel) --> G[Instaloader Python Scraper]
    G --> H{Rate Limited?}
    H -- No --> I[Download High-Res Image]
    H -- Yes --> J[Public Embed HTML Scraper]
    J --> K{Image Found in DOM?}
    K -- Yes --> I
    K -- No --> L[Throw private account error]
```

---

## ⚖️ Disclaimer

**Educational Purposes Only.** This application is designed as a personal utility for downloading publicly available, non-copyrighted content or content you hold the rights to. 
- You are solely responsible for ensuring that you do not violate the terms of service of YouTube, Instagram, or TikTok.
- Do not use this tool to download copyrighted material without the explicit permission of the creator.
- The developers of this tool are not responsible for any misuse, account bans, or copyright infringements caused by the user.

---

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! 
Feel free to check out the [issues page](https://github.com/Subhan-Haider/Media-Downloader/issues) if you want to contribute.
