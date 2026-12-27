<div align="center">

<img src="docs/images/logo.png" width="96" alt="Kinbox logo">

# Kinbox

### The family media box

Save videos and music from YouTube, TikTok and 1,000+ other sites to your own PC or NAS with one click.<br>Then watch them anywhere at home, like on a streaming service that belongs to you.

[![Release](https://img.shields.io/github/v/release/B4turnatur/Kinbox?style=flat-square&color=3d6af2&label=Version)](https://github.com/B4turnatur/Kinbox/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/B4turnatur/Kinbox/total?style=flat-square&color=3d6af2)](https://github.com/B4turnatur/Kinbox/releases)
[![License](https://img.shields.io/github/license/B4turnatur/Kinbox?style=flat-square&color=3d6af2&label=License)](LICENSE)

**[⬇ Download Kinbox](https://github.com/B4turnatur/Kinbox/releases/latest)** &nbsp;·&nbsp; [Get started](#get-started) &nbsp;·&nbsp; [All features](#all-features) &nbsp;·&nbsp; [Help](#troubleshooting)

**English** · [Deutsch](README.de.md)

<br>

<a href="https://cdn.jsdelivr.net/gh/B4turnatur/Kinbox@061bcde6456a0a97c931d0aa05bd7874f2b8fc2b/kinbox-en.mp4"><img src="https://raw.githubusercontent.com/B4turnatur/Kinbox/media/teaser-en.webp" width="100%" alt="Kinbox in 40 seconds – click for the full video"></a>

<sub>▶ Click the picture for the full video (40 s)</sub>

</div>

## Save it right where you see it

<p align="center"><img src="docs/images/button-en.webp" width="100%" alt="The Kinbox button with its menu below a YouTube video"></p>

A **Kinbox button** sits directly on YouTube, TikTok, Instagram, X and Reddit. One click downloads in your usual quality, the arrow next to it opens the menu: Video, Music or Small (for WhatsApp), only a clip, straight into a collection. Everywhere else, right-click the page or paste a link.

## Every option, when you want it

<p align="center"><img src="docs/images/extension-en.webp" width="100%" alt="The extension window: download, queue and library"></p>

- **Video** up to 8K and 60 fps, **music** as MP3, FLAC and more with cover and clean tags, **GIF**, or shrunk to fit WhatsApp and Discord
- **Trim** to the part you want, pick **chapters**, whole **playlists**, **subtitles**, and cut out sponsors with SponsorBlock
- **Subscribe** to a channel and new videos arrive by themselves
- Failed downloads retry on their own, and errors are explained in plain words

## A library you enjoy opening

<p align="center"><img src="docs/images/hero-en.webp" width="100%" alt="Kinbox start page on a PC and a clip on a phone"></p>

The start page shows what you were watching, what's new, clips, music and your collections.

<p align="center"><img src="docs/images/library-en.webp" width="100%" alt="The library sorted by month with the timeline opened on the right"></p>

Lists are divided by month, and in long lists a **timeline** on the right edge takes you to any month. Search finds titles, channels and hashtags. **Automatic collections** fill themselves from keywords.

## A player with everything in it

<p align="center"><img src="docs/images/player-en.webp" width="100%" alt="The player with subtitles and ambient light"></p>

Start on your phone and continue on the PC **at the same spot**. Subtitles in two languages at once, your own subtitle style, speed, night mode, A–B repeat, sleep timer, preview pictures on the timeline, mini player, picture-in-picture. **Edit** finished files right there: trim, convert, turn into a GIF. Deleting takes one click, with six seconds to undo.

## In your pocket

<p align="center"><img src="docs/images/phones-en.webp" width="100%" alt="Kinbox on the phone: start page, clips, download and library"></p>

With the **Android app**, tap *Share → Kinbox* in YouTube, TikTok or the browser and choose the same options as on the PC. Vertical videos play full screen as **clips** you swipe through. On an iPhone, use the library in the browser and share through the Shortcuts app.

## A profile for everyone

<p align="center"><img src="docs/images/profiles-en.webp" width="100%" alt="Who's watching? The profile picker"></p>

Each person has their own folder, library, queue, picture and optional PIN. Share single files with the family, set storage limits, and invite someone with a link. **Automatic clean-up** removes old files if you want it to; what you pin stays.

## Looks the way you like it

<p align="center"><img src="docs/images/design-en.webp" width="100%" alt="The five styles: Classic, Clean, Paper, Terminal and Gradient"></p>

Five styles, any colour you like, and three layouts for the PC: **Sidebar**, **Cinema** and **Legacy**. Your choice belongs to your profile and applies to the website, the extension and the app.

<p align="center"><img src="docs/images/layouts-en.webp" width="100%" alt="The three layouts: Sidebar, Cinema and Legacy"></p>

## Stays at home

Kinbox runs on your own hardware: no cloud, no account, no ads, no tracking. It is free and open source. Use it on just one PC or in your whole home network.

---

## Get started

**You need two things:** the Kinbox server (once, on a PC or NAS) and the browser extension. The Android app is optional.

| Where should Kinbox run? | What to do |
|---|---|
| **Windows PC** (easiest) | Download `Kinbox.exe`, double-click, choose, done |
| **NAS** (Synology, Unraid, Portainer …) | Start the Docker image |
| **Linux / macOS** | Two lines in the terminal |

### 1. Install the server

<p align="center"><img src="docs/images/setup-en.webp" width="100%" alt="The three steps of the Kinbox setup window"></p>

1. Download **`Kinbox.exe`** from the [latest release](https://github.com/B4turnatur/Kinbox/releases/latest).
2. Put `Kinbox.exe` in its own folder, e.g. `C:\Kinbox`, and double-click it. Windows may warn "Windows protected your PC". Click **More info → Run anyway**. The exe isn't signed.
3. A setup window opens. Choose **Just this PC** or **Server for your home network** and click **Set up**. Kinbox downloads yt-dlp, gallery-dl, ffmpeg and deno (about 160 MB) into `tools\`. For the home network, allow access when the Windows firewall asks.
4. The window shows the **address** and **token** for the extension (with copy buttons). Kinbox starts automatically when you sign in. Double-clicking `Kinbox.exe` again opens the library.

To update yt-dlp, click "Update yt-dlp" in the extension settings.

To update **Kinbox itself**: open the library as admin → Profile → **Server settings** → "Update now". Kinbox downloads the latest release and restarts on its own (works for `Kinbox.exe` and for the Python install; wait until running downloads have finished). The browser extension on the same PC updates along with it.

<details>
<summary><b>NAS / Docker (Portainer, Synology, Unraid …)</b></summary>
<br>

No Windows PC needed – Kinbox runs as a container with ffmpeg and deno included (amd64 + arm64).
In Portainer: **Stacks → Add stack**, paste [`docker-compose.yml`](docker-compose.yml), adjust the two folders on the left, **Deploy**.

```yaml
services:
  kinbox:
    image: ghcr.io/b4turnatur/kinbox:latest
    restart: unless-stopped
    ports: ["8765:8765"]
    volumes:
      - ./kinbox-data:/data            # settings, profiles, library
      - ./kinbox-downloads:/downloads  # your videos
```

The admin token is in the container log (Portainer → Containers → kinbox → Logs) and in `kinbox-data/settings.json`.
The library at `http://<NAS-IP>:8765/library` works as usual – both update buttons (yt-dlp and Kinbox) too; Kinbox restarts the container by itself. Pulling a newer image (Portainer: *Recreate → Re-pull image*) also updates.

**Away from home:** use a VPN such as [Tailscale](https://tailscale.com) – never forward the port. In the extension and Android app, enter the Tailscale address as *Away address*; Kinbox switches automatically when the home address doesn't respond.

</details>

<details>
<summary><b>Linux / macOS</b></summary>
<br>

```bash
pip install "yt-dlp[default]" gallery-dl flask waitress   # plus ffmpeg and deno from your package manager
python3 server/server.py
```

</details>

<details>
<summary><b>Windows with Python instead of the exe</b></summary>
<br>

1. Copy the `server` folder anywhere, e.g. `C:\Kinbox`.
2. **Right-click `install.bat` → "Run as administrator".**
   It installs Python (if needed), yt-dlp, gallery-dl, Flask, Waitress, ffmpeg and deno.
   If Python was just installed, run `install.bat` a second time.
3. Choose how you want to use Kinbox:
   - **1 = Only this PC (standalone)** – for people with just one computer. Kinbox runs invisibly in the background, starts when you sign in, and can't be reached from the network. No admin rights needed. The installer shows the **token**. In the extension, use the address `http://127.0.0.1:8765`. A "Kinbox" desktop shortcut opens the library.
   - **2 = Server for the home network** – for phones and other PCs. Opens port 8765 in the firewall (private networks only) and can set up autostart at boot (also without sign-in). Then start `start.bat`. The window shows the **token** and the download folder. Find the PC's IP address with `ipconfig` → "IPv4 Address", e.g. `192.168.178.20`.
4. Sign out and back in once, so Windows finds ffmpeg/deno.

You can switch later by running `install.bat` again. Set up autostart afterwards: right-click `autostart.bat` → "Run as administrator". The token is also in `settings.json`.

> The installer scripts are in German. They only show a few short status messages.

</details>

### 2. Install the browser extension

**On the PC that runs `Kinbox.exe` – set it up once, after that it updates itself:** open Library → Profile → **App & connection** and follow the three steps. Kinbox keeps the extension in the folder `Erweiterung` next to `Kinbox.exe` up to date, and the extension restarts itself after an update. Developer mode must stay on in Chrome.

**On other PCs:**

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. **"Load unpacked"** → select the `extension` folder (or the unzipped `Kinbox-Extension.zip`). Then choose this folder once in the extension's settings under **Update**: from then on a new version takes one click on “Update”, and the extension fetches the files from GitHub itself. If Chrome offers to allow access on every visit, it will happen entirely by itself. This also works when Kinbox runs on a NAS. **Brave** has folder selection turned off by default: set `brave://flags/#file-system-access-api` to “Enabled” first and restart Brave.
4. The settings page opens. Enter the address (`http://192.168.178.20:8765`) and the token, then click **Save & test**.
5. Tip: pin the extension via the puzzle icon.

Shortcuts: **Alt+Shift+D** popup · **Alt+Shift+Q** download the current page · **Alt+Shift+M** as MP3 (change them at `chrome://extensions/shortcuts`).

### 3. Android app (optional)

1. Download **`Kinbox.apk`** from the [latest release](https://github.com/B4turnatur/Kinbox/releases/latest) on your phone and open it. Android asks once whether to allow installing from this source – tap **Allow**.
2. Connect it: long-press your **invite link** (e.g. in WhatsApp) → **Share → Kinbox**. Or open the library on your phone → profile → **Set up Android app → Connect with the app**.
3. From now on: in YouTube, TikTok, Instagram or the browser tap **Share → Kinbox**. You get the same options as in the extension – quality, audio, trimming with a preview player, chapters, presets, queue – and "To phone" saves the file to `Downloads/Kinbox`.

Only works on the home Wi-Fi. You can switch straight back to YouTube & Co.: while a download is running, Kinbox keeps a quiet notification ("Waiting for your download …") and saves the file to the phone as soon as it is ready. The app saves the file itself (with a progress bar in the notification); if Wi-Fi drops for a moment, it resumes where it stopped, and if saving really fails, the notification says why. Long-press the app icon → **From clipboard** to open a copied link in Kinbox.

<details>
<summary><b>More about the app</b></summary>
<br>

**Download page:** paste a link, pick **Video**, **Music**, **Small** (for WhatsApp), **GIF** or **Picture** at the top and the matching pill below (e.g. "Best", "1080p", "Podcast"), download. **＋ Save** keeps your own selection as another pill. The **pencil** next to the title lets you name the file beforehand. Everything else – trimming, subtitles, cutting out sponsors, folders, format … – is under **More options**. If you copied a link before, the app offers to use it. Your choice is kept as long as the app or browser stays open.

**Bar at the bottom:** Download · Queue (with the number of active jobs) · Library · Profile. Everything you can set lives under **Profile**: edit profile, design, clean-up, subscriptions, family, server settings and "App & connection" (server address, token, notifications, saved selections, start animation and start sound, app update). The dot on your picture shows whether your Kinbox server is reachable (green) or not (red). The bar hides while you type, in the player and in Clips.

**Design** (style and colour) belongs to your profile and applies to the app, the library and the browser extension. **Start animation:** tap to skip it; turn it off under Profile → App & connection – in the app and in the browser, each for this device.

**Updates (since 3.26.0):** once your Kinbox server has been updated, the app offers the matching new version when you open it – tap **Update** and confirm in Android (the first time, switch on "Allow from this source"). To check yourself: app settings → at the very bottom → **Check for update**. If you have an older app, install 3.26.0 manually once as described above.

</details>

## All features

yt-dlp supports 1,000+ sites, and the extension window and right-click menu work on all of them.

<details>
<summary><b>Downloading</b></summary>
<br>

- **Video:** best quality up to 8K, MP4/MKV/WebM/MOV, H.264/H.265/VP9/AV1, prefer 60 fps (resolution always comes first – 60 fps and codec only decide between equal resolutions), size estimate per quality
- **Audio:** MP3, M4A, Opus, FLAC, WAV, 96–320 kbps, loudness normalization, **music mode** (clean artist/title tags, square cover)
- **Trim** with sliders or "⏱ now" (takes the position of the video playing in your tab), **chapters**, **playlists** (`1-5,8,10-`), **subtitles**, **SponsorBlock**
- **Download only a part**: open **Trim** in the extension window and enter start and end (e.g. 0:40 to 0:52), drag the slider or use “now” to take the position the video is at; on YouTube also via “Clip” in the Kinbox button's menu. The part gets its own file name and never overwrites the full video
- **Convert** to GIF or shrink to 8 MB (Discord), 15 MB (WhatsApp), 25 MB (email) …
- **Video + MP3 in one go** (pill "Video + MP3") – e.g. the MP4 for OBS and the MP3 for Voicemod
- **Photo posts:** Instagram pictures and carousels, TikTok photo slideshows (with their music), X, Reddit & co. – just press Download, Kinbox switches to [gallery-dl](https://github.com/mikf/gallery-dl) by itself. A post with several pictures gets its own folder and shows up in the library as one album – "All to this device" saves every picture at once. Instagram usually needs cookies (see below). The preview already says "Photo post · 5 images" instead of an error, TikTok slideshows are recognised even behind a `/video/` link, and in Audio mode you get just the music
- **TikTok sounds & profile pictures:** a link to a **TikTok sound** (song page, shared short links too) is saved as an audio file with just the music; a link to a **profile** (Instagram/TikTok) offers "Download only the profile picture" in the popup and the app – in the library choose "Image / profile picture" under *＋ Link*
- **Profile pictures & TikTok sounds:** open an Instagram or TikTok profile, pick "Image" – Kinbox saves the profile picture. In audio mode, "TikTok: music only" saves just the song instead of the original sound with voice
- **Folder layouts:** flat, by channel, **Plex/Jellyfin** (channel › season year › episode) or music (artist › title)
- **Download at night** (scheduled window), duplicate warning (downloading a single video again – e.g. in better quality – replaces the old file), matching pills for every kind plus your own saved selections
- **Fixes itself:** a failed download is retried automatically (twice by default, after 5 and 20 seconds); if a site changed, Kinbox updates yt-dlp first (at most every 12 hours). Errors come with a plain explanation (private, deleted, country-blocked …). A playlist with one deleted video still finishes – with a note. A download interrupted by a shutdown continues once at the next start

</details>

<details>
<summary><b>Extension, buttons and app</b></summary>
<br>

- **One-click buttons** on YouTube, TikTok, Instagram, X and Reddit, right-click menu, keyboard shortcuts, notifications with "Save to this PC". The floating button can be moved to any corner of the video or hidden per site (button menu ▾ or *Settings → Behavior*)
- **Extension window** with four pages: Download, Queue, a small **Library** (search and play recent downloads) and **Profile** (switch with PIN, design, buttons on websites); put a download straight **into a collection**; **subscribe** to a channel or playlist with one switch; the buttons on YouTube, TikTok & co. share the same look and know the collection too; layout, style and colour come from your profile on the server
- **Sign-ins without fiddling:** Instagram & co. show many posts only when you're signed in. Flip one switch in the extension (Profile → Sign-ins, or the button right on a failed download) and Kinbox uses your sign-in from this browser and keeps it up to date. For Instagram, TikTok, X, Reddit and Facebook; stored on your own server only, per profile, off by default
- **Android app:** Share → Kinbox from YouTube, TikTok & co., with every option of the extension (including trimming) – iPhone via the Shortcuts app

</details>

<details>
<summary><b>Library</b></summary>
<br>

- **Home screen:** a large stage with the video you last started or the newest one (plays briefly on mute) plus rows to browse – continue watching, new for you, clips, from the family, favourites, your collections, music. **Surprise me** starts a random video
- **Clips:** portrait videos (up to 10 minutes) full screen, swipe to the next. Tap = pause, double tap = favourite, ↑/↓ on a PC; optional autoplay
- **Timeline:** in long lists on a PC, move the mouse to the right edge – a bar with months and years slides out; click or drag to jump there (sorted by name: letters)
- **Month dividers:** when sorted by date, every month gets its own heading with a line (“December”, “November” …; earlier years with the year)
- **Web library** (works great on phones, installable as a PWA): search, filter, play, download to the device, 📌 keep
- **Organize:** ⭐ favourites and your own **collections** (e.g. "Kids songs") – per person, also with files the family shared; files stay where they are. **Rename** (optionally the file too). **Select** → add many files at once to a collection or favourites, share, keep, download or delete them
- **Automatic collections:** give a collection keywords (wand button, e.g. `gta, gta5, los santos`) and matching videos land in it by themselves – Kinbox checks title, channel, hashtags, description and folder, so "GTA" doesn't have to be in the title. Videos you remove by hand stay out. Search finds hashtags too. For videos downloaded before 3.22: admin → ⚙ → Server → "Hashtags of older videos" → *Fetch now* (asks YouTube/TikTok slowly, one by one)
- **Card preview:** move the mouse across a card to scrub through the video. **Ambient light:** the area behind the player picks up the colours of the picture (can be turned off under ⚙ in the player)
- **Delete with one click:** the "Delete" button in the player, no questions asked – for six seconds "Undo" brings the file back
- **Edit later in the library:** open a file → ✂ *Edit* → trim (with "Now" from the player), save as audio / change format, convert to MP4, GIF, shrink, remove sound, rotate, normalize volume. The result appears as a new file; the original stays unless you turn off "Keep the original".

</details>

<details>
<summary><b>Player</b></summary>
<br>

- **Player:** **resume on any device** – start on your phone, continue on the PC at the same spot (per person). Jump between **chapters** (also marked on the timeline, with the chapter name in the bar and the preview), **subtitles** (embedded in the video or a `.srt`/`.vtt` next to it – switch on "Subtitles" when downloading), picture-in-picture, lock-screen and headphone controls. Shows the file's real resolution (e.g. "1080p") above the title. **Zoom** with the mouse wheel (or two fingers on a phone), drag to move the zoomed picture
- **Its own player:** the library no longer shows the browser's bare controls but its own bar in your chosen design – play/pause, timeline with buffer display, volume slider, fullscreen; it fades out while a video plays. Volume and mute are remembered per device (keys: Space, M, ↑/↓, F). Hovering or dragging on the timeline shows a preview frame of that moment, like on YouTube – Kinbox creates the preview strip once per video when you first open it (a few seconds, then cached)
- **Player settings (⚙ in the bar):**
  - **Subtitles:** pick a language or turn them off (**CC** button / key C), a **second language** shown smaller above the first (great for learning languages), **delay** ± to fix out-of-sync subtitles (keys G/H). No subtitles yet? **"More languages from the internet"** fetches them from the original video (from the creator or auto-generated, any language YouTube offers) and saves them next to the file – for everyone who may watch it
  - **Subtitle style** (per profile): font (standard, easy to read, serif, typewriter, playful, narrow), size 50–300 % (keys +/−), bold, text color, background, edge (outline, shadow, raised), top or bottom and distance from the edge – with a live preview. Kinbox draws the subtitles itself: they grow with the picture in fullscreen and **stay readable when you zoom** instead of being cut off; they move up while the control bar is shown
  - **Speed** 0.25–3× (keys S, < >), **picture** brightness/contrast/saturation, **sound** boost up to 300 % and **night mode** (quiet parts louder, loud parts quieter), **loop**, **A–B repeat** (key B, marked on the timeline), **sleep timer** (15–90 min or end of video, fades out gently), **save still image** as PNG, **keyboard shortcuts** (key ?)
  - Also: click the time to show the remaining time, double-tap left/right on a phone to skip 10 s (tap more often for more), mouse wheel over the volume slider
- **Mini player:** the ⌄ button in the player (key O) keeps video or music running in the corner while you browse
- **Autoplay next:** the player has an "Autoplay next" button (key A) – when a video ends, the next one in the list starts. Remembered per device
- Keys: Space/K pause · ←/→ 5 s · J/L 10 s · , . frame by frame · 0–9 jump · ↑/↓ volume · **M** mute · **S** speed · **C** subtitles · **G**/**H** subtitle delay · **R** loop · **B** A–B · **I** picture-in-picture · **F** fullscreen · **Z** reset zoom · **N**/**P** next/previous · **?** help

</details>

<details>
<summary><b>Profiles, design and clean-up</b></summary>
<br>

- **Family profiles:** "Who's watching?" with your own profile pictures and optional PIN, a folder, library, queue and clean-up rules for each person, sharing with the family, storage quotas, invite links, multiple admins
- **Automatic clean-up** per person: after downloading to a device, after X days, or above a size limit
- **Your layout**: on a computer the website comes in three layouts (Profile → Design): **Sidebar** (default, menu and collections on the left), **Cinema** (edge-to-edge picture with a floating menu) and **Legacy** (as in versions up to 4.1); phones and the app keep their layout
- **Your look**: five styles (Classic, Clean = pure black for OLED, Paper, Terminal, Gradient with one or two colours), eight accent colors plus **your own** from a colour wheel or hex code, clean line icons – in the extension under *Settings → Appearance*, in the library per profile under *your profile → Design*

</details>

<details>
<summary><b>Family & profiles in detail</b></summary>
<br>

**Add a person (admin):** library → Profile → **Family** → name, picture, optional PIN and quota → **＋ Add** → **✉ Invite**. The invitation contains a link that signs the person in directly, plus the address and token for the extension.

**Your own profile picture:** library → your profile (top right) → **Upload your own picture**. Kinbox crops and shrinks it automatically; drag, zoom or rotate it if you want a different part, then **Apply** → **Save**. JPG, PNG, WebP and everything else the browser can show. Admins can also set pictures for others under **Family → Image**.

- *Mine* = your own files · *Family* = files others shared · *All profiles* = admins only, behind the filter icon in the search bar
- Each person gets their own subfolder (`Downloads/Kinbox/<name>`); the admin keeps the main folder
- **New token** invalidates a person's old links and access (app, extension), e.g. after losing a phone. Kinbox asks first and then shows the new token to enter on the other devices
- **Privacy:** admins can see everyone's files under *All*. Let your family know.

</details>

<details>
<summary><b>Subscriptions in detail</b></summary>
<br>

Library → Profile → **Subscriptions**: paste a link to a YouTube channel or playlist (or a TikTok profile – anything yt-dlp sees as a playlist), pick video or audio and how often to check. Kinbox looks for new videos in the background and downloads them into your library (subfolder = subscription name). "Only videos from now on" skips everything that is already there. Storage quotas and the night window apply; errors show up next to the subscription.

</details>

## Server settings

Most of this is in the library under Profile → **Server settings**. Everything else is in a file.

<details>
<summary><b>All entries in server/settings.json, and how to set up cookies</b></summary>
<br>

This file is created on first start. Restart the server after editing it.

| Key | Meaning |
|---|---|
| `port` | default 8765 |
| `token` | admin profile key (all profiles live in `users.json`) |
| `download_dir` | target folder, e.g. `"D:\\Media\\Downloads"` |
| `max_parallel` | simultaneous downloads |
| `cookies_file` | path to a `cookies.txt` for age-restricted/members-only videos, Instagram, or YouTube's bot check |
| `ffmpeg_location` | folder containing ffmpeg if it isn't on the PATH |
| `extra_args` | extra yt-dlp arguments for every download |
| `site_args` | extra arguments for specific sites (includes a TikTok fix) |
| `night` | night window, e.g. `{"start": "01:00", "end": "07:00"}` |
| `cookies_all_profiles` | `true` (default): the cookies are used for every profile's downloads; `false`: admin only. YouTube history, Watch later and Liked are always blocked for other profiles |
| `rate_limit_mb` | speed limit for every download in MB/s (`0` = full speed). Set it in the library under Profile → Server settings. A lower limit chosen in the popup still applies, a higher one is capped |
| `min_free_gb` | if less than this many GB are free on the download drive, Kinbox accepts no new downloads (default `1`, `0` = off). The Server tab shows the free space |
| `auto_retry` | how often a failed download is repeated automatically (default `2`, `0` = off, max. 5) |
| `auto_update_ytdlp` | `true` (default): update yt-dlp automatically when an error looks like the site has changed |
| `allowed_hosts` | extra host names the library may be opened under (e.g. a DynDNS name). IP addresses, `localhost`, `*.local`, `*.ts.net` and names without a dot always work; other names are learned automatically once used with a valid token |

**Sign-ins the easy way:** for Instagram, TikTok, X, Reddit and Facebook just switch the site on in the extension under **Profile → Sign-ins**. The extension passes your browser's sign-in to your Kinbox server and updates it whenever it changes; signing out in the browser or switching it off deletes it there. It only applies to your own profile's downloads (phone included) and takes precedence over the shared `cookies.txt`. YouTube is left out on purpose: using your account for downloads can get it blocked.

**Cookies by hand:** log in in your browser, export a `cookies.txt` with an extension like "Get cookies.txt LOCALLY" and pick it in the library under Profile → Server settings → **Upload cookies.txt** – that's it. You can upload several sites (e.g. Instagram and YouTube) one after another; they get merged. Alternatively put the file on the server yourself and set `cookies_file`. Kinbox then uses them automatically for every download (phone shortcuts included). You may also point it at the folder containing `cookies.txt`.

</details>

## Troubleshooting

- **"Server not reachable":** is `start.bat` running? Is the IP right? Did you run `install.bat` as admin (firewall)? Open `http://IP:8765` in a browser. On Windows the network must be set to **private**.
- **YouTube downloads suddenly fail:** Settings → "Update yt-dlp".
- **Windows Defender reports `Kinbox.exe` as a trojan (e.g. `Bearfoos!ml`):** a false positive of the AI heuristic – unsigned tools that download programs and start with Windows look suspicious to it. Versions before 3.5.1 triggered it more often (hidden PowerShell); please update. You can report the file to Microsoft as a false positive: [microsoft.com/wdsi/filesubmission](https://www.microsoft.com/wdsi/filesubmission). The source code is all in `server/server.py`.
- **"Sign in to confirm you're not a bot" / Instagram "login required":** for Instagram & co. switch on the site in the extension under Profile → Sign-ins; for YouTube set up cookies (see above).
- **No "Kinbox" button on TikTok etc.:** reload the page and check *Settings → Buttons and notifications → Show on*. The right-click menu and the popup always work.
- **The floating button covers something:** button menu ▾ → "Move" or "Hide".
- **A video won't play in the library:** the browser can't play that format (e.g. MKV/H.265). Download it to the device instead, or choose MP4.
- **Error details:** queue → "⋯" on the job → "Details".

## Security & legal

Kinbox is meant for your home network. **Do not** forward port 8765 on your router. To use it on the go, use a VPN such as Tailscale or WireGuard.
Only download content you're allowed to download, and respect the sites' terms of service and copyright law.

## Development

No build step. `server/server.py` is a single-file Flask app. `server/static/library.html` is the web library. `extension/` is a plain Manifest V3 extension.
`android/` is the Android app (Kotlin, `./gradlew assembleDebug`): a WebView that shows the extension's popup and settings (`android/src/main/assets/app.js` replaces the `chrome.*` APIs), so both always have the same features.
Translations live in `extension/lib/i18n.js`. `server/static/i18n.js` must be an identical copy. Run `node tests/test_i18n.mjs` to check both.

Contributing guide (German): [CONTRIBUTING.md](CONTRIBUTING.md) · current state and next steps: [PROGRESS.md](PROGRESS.md)

## License

[MIT](LICENSE). Kinbox uses [yt-dlp](https://github.com/yt-dlp/yt-dlp), [gallery-dl](https://github.com/mikf/gallery-dl), [ffmpeg](https://ffmpeg.org) and [deno](https://deno.com). They are installed separately and come with their own licenses. The "Kinbox" name is set in [Unbounded](https://github.com/googlefonts/unbounded) (SIL Open Font License 1.1).

The films in the pictures and the video are open movies by the [Blender Foundation / Blender Studio](https://studio.blender.org/films/), used as sample content (cropped and shortened): *Spring*, *Sprite Fright*, *Coffee Run*, *HERO* ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)); *Big Buck Bunny*, *Sintel*, *Tears of Steel*, *Caminandes 1: Llama Drama*, *Caminandes 3: Llamigos* ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)). They are not part of Kinbox, and Blender does not endorse it.
