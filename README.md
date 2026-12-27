<div align="center">
  <img src="public/lootops.png" width="52" alt="LootOps Cloud">
  <h1>MediaLoad</h1>
  <p>A self-hosted downloader for video, audio, and images.</p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#mobile-preview">Mobile preview</a> ·
    <a href="AUTHENTICATION.md">Authentication</a> ·
    <a href="#deployment">Deployment</a>
  </p>
</div>

![MediaLoad desktop downloader with format tabs, URL field, and quality selector](docs/screenshots/desktop.jpg)

## From link to library

1. **Paste a link.** MediaLoad checks the URL and available metadata to select Video, Audio, or Image. Choose a tab yourself to override detection.
2. **Choose quality.** Keep Best quality or select a resolution offered by the source. Use **Add link** to queue several files together.
3. **Follow progress in Queue.** Downloads run on the server. Open **Library** to play a completed file or save it to your device.

MediaLoad uses yt-dlp and FFmpeg for media extraction and processing. Supported sources include YouTube, Instagram, and TikTok. Available formats depend on the source and its access restrictions. Only download content you have permission to save.

## Quick start

Install **Node.js 20.9 or later**, **npm**, and **Python 3 with pip**. Run the following from a terminal.

```sh
git clone https://github.com/Subhan-Haider/Media-Downloader.git
cd Media-Downloader
python -m venv .venv
```

Activate the virtual environment before installing dependencies. On macOS or Linux, use `python3` above if needed.

| Terminal | Activation command |
| --- | --- |
| Windows PowerShell | `.\.venv\Scripts\Activate.ps1` |
| macOS or Linux | `source .venv/bin/activate` |

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The npm install hook attempts to install the Python packages in [requirements.txt](requirements.txt). If it reports a failure, run `python -m pip install -r requirements.txt` inside the activated environment.

## Mobile preview

<p align="center">
  <img src="docs/screenshots/mobile.jpg" width="38%" alt="Mobile download form with stacked quality and download controls">
  &nbsp;&nbsp;
  <img src="docs/screenshots/login.jpg" width="38%" alt="LootOps sign-in form on a phone">
</p>

## Access and storage

- **Sign-in** uses existing LootOps accounts. MediaLoad has no registration page. See [Authentication](AUTHENTICATION.md) for role mapping, server configuration, and session handling.
- **Admin** lets administrators retry failed downloads, review download history, manage access keys, browse LootOps users, and scan the library. Creating an access key restricts downloads to key holders and administrators.
- **Private download** lets administrators keep a file out of the public library. **Settings** controls Discord notifications.
- **Storage** lives under `data/`. Back up this directory before moving or updating the server. It contains the media library, database, and download history. Keep it out of version control and check the library’s automatic deletion interval before relying on long-term storage.

## Deployment

Use a Node.js host with persistent writable storage and support for background processes. Keep the Python environment active when starting the server. Configure HTTPS for production sign-in.

```sh
npm run build
npm test
npm start
```

The authentication tests start a temporary local server with simulated LootOps responses. Run the build first. To use a different port, replace the last command with `npm start -- -p 8080`.

<details>
<summary>Running with PM2</summary>

If PM2 is installed, start the production build from the project root.

```sh
pm2 start npm --name media-downloader -- run start
pm2 save
```

After rebuilding, run `pm2 restart media-downloader`.

</details>

## Contributing

Run `npm run build` and `npm test` before submitting changes. For download issues, include the source platform, selected format, and error message in a [bug report](https://github.com/Subhan-Haider/Media-Downloader/issues). Remove private links, tokens, and cookies first.
