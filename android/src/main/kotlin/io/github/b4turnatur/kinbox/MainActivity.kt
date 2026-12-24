package io.github.b4turnatur.kinbox

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ContentValues
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ActivityNotFoundException
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.LayerDrawable
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.textclassifier.TextClassifier
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.UUID
import kotlin.concurrent.thread

// Die App zeigt Popup und Einstellungen der Browser-Erweiterung in einer WebView an (Dateien unter /kbapp/,
// ausgeliefert aus den Assets unter der Adresse des Servers – so gibt es keine Cross-Origin-Probleme).
// assets/app.js ersetzt die chrome.*-Schnittstellen; was Android selbst können muss, liegt hier in Bridge.
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var root: LinearLayout
    private lateinit var nav: NavBar
    private var page = ""                 // Pfad der Seite, die gerade lädt oder zu sehen ist
    private var popupQuery = "window=1"   // zuletzt geteilter/eingetippter Link – bleibt beim Wechsel zwischen den Bereichen
    private var wantProfile = false
    private var covered = false           // Player oder Clips füllen die Seite → Leiste weg
    private var typing = false            // Tastatur offen → Leiste weg
    private var insets: WindowInsets? = null
    private val key = UUID.randomUUID().toString()   // nur unsere eigenen Seiten kennen ihn (nicht z. B. der YouTube-Player)
    private var full: View? = null
    private var fullCb: WebChromeClient.CustomViewCallback? = null
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var pastePending = false

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        Box.init(this)
        web = WebView(this).apply { setBackgroundColor(Box.look.page) }   // kein weißes Aufblitzen vor der ersten Seite
        nav = NavBar(this) { go(it) }
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(web, LinearLayout.LayoutParams(-1, 0, 1f))
            addView(nav, LinearLayout.LayoutParams(-1, -2))
        }
        setContentView(root)
        window.isNavigationBarContrastEnforced = false   // sonst legt Android einen eigenen Streifen über den unteren Rand, der Hell/Dunkel nicht folgt
        look(Box.look)
        root.setOnApplyWindowInsetsListener { v, i ->
            insets = i
            if (Build.VERSION.SDK_INT >= 30) typing = i.isVisible(WindowInsets.Type.ime())
            layout()
            if (Build.VERSION.SDK_INT >= 35) WindowInsets.CONSUMED else v.onApplyWindowInsets(i)
        }
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            userAgentString += " KinboxApp"
        }
        web.addJavascriptInterface(Bridge(), "KinboxApp")
        web.webViewClient = Client()
        web.webChromeClient = Chrome()
        web.setDownloadListener { url, _, cd, mime, _ -> Box.download(url, fileName(cd) ?: URLUtil.guessFileName(url, cd, mime)) }
        if (Build.VERSION.SDK_INT >= 33)
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
        // Nach Prozess-Tod oder aus „Zuletzt verwendet“ kommt der alte Intent noch einmal – nicht erneut auswerten
        open(if (state == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) intent else Intent())
    }

    override fun onResume() {
        super.onResume()
        Box.poll()
        who()
        // nicht beim Teilen aus anderen Apps – da will man laden und keine Frage zum Update sehen
        if (intent.action == Intent.ACTION_MAIN) Update.check(this, manual = false)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        intent = i
        open(i)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("bis Android 12")
    override fun onBackPressed() = back()

    private fun back() = when {
        full != null -> (web.webChromeClient as Chrome).onHideCustomView()
        // Unterseite im Profil: erst zur Übersicht. goBack() überspringt Einträge, die ohne Antippen in der Seite entstanden sind.
        page == LIBRARY -> web.evaluateJavascript("!!window.kbNav?.back()") { if (it != "true") leave() }
        else -> leave()
    }

    private fun leave() = if (web.canGoBack()) web.goBack() else finish()

    // ---- Start: geteilter Link, Einladungslink, Zwischenablage oder einfach die App ----

    private fun open(i: Intent) {
        if (i.action == ACTION_PASTE) { pastePending = true; return load("popup.html?window=1") }
        // Startanimation nur beim normalen Öffnen – wer einen Link teilt, will laden
        if (i.action == Intent.ACTION_MAIN && Box.store().optBoolean("intro", true)) return load("popup.html?window=1$INTRO")
        open(when (i.action) {
            Intent.ACTION_SEND -> i.getStringExtra(Intent.EXTRA_TEXT)
            Intent.ACTION_VIEW -> i.dataString
            else -> null
        } ?: "", i.getStringExtra(Intent.EXTRA_SUBJECT) ?: "")
    }

    private fun open(text: String, title: String = "") {
        if (invite(text) != null) { load("popup.html?window=1"); connectAsk(text); return }
        val url = Regex("https?://\\S+").find(text)?.value
        load("popup.html?window=1" + if (url == null) "" else "&tab=1&url=${enc(url)}&title=${enc(title)}")
    }

    // Die Zwischenablage gibt Android erst frei, wenn die App den Fokus hat (Android 10+)
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && !pastePending) web.postDelayed({ if (!isDestroyed && page == POPUP) js("window.kbClip?.()") }, 400)   // Android ordnet Kopiertes erst ein
        if (!hasFocus || !pastePending) return
        pastePending = false
        val text = clip()
        if (Regex("(https?|kinbox)://").containsMatchIn(text)) open(text) else toast(getString(R.string.no_link))
    }

    private fun clipTime() = getSystemService(ClipboardManager::class.java).primaryClipDescription?.timestamp ?: 0L

    /** Liegt ein noch nicht vorgeschlagener Link in der Zwischenablage? Ab Android 12 ohne den Inhalt zu lesen */
    private fun clipLink(): Boolean {
        val d = getSystemService(ClipboardManager::class.java).primaryClipDescription ?: return false
        if (d.timestamp == Box.clipSeen) return false
        if (Build.VERSION.SDK_INT < 31) return Regex("https?://\\S+").containsMatchIn(clip())
        return d.classificationStatus == ClipDescription.CLASSIFICATION_COMPLETE && d.getConfidenceScore(TextClassifier.TYPE_URL) > 0.5f
    }

    private fun clip() = getSystemService(ClipboardManager::class.java).primaryClip?.getItemAt(0)?.coerceToText(this)?.toString() ?: ""

    private fun load(name: String) {
        val s = Box.server()
        show(if (s.isEmpty()) "$SETUP_ORIGIN/kbapp/setup.html" else "$s/kbapp/$name")
    }

    private fun show(url: String) {
        started(url)
        web.loadUrl(url)
    }

    // ---- Leiste unten ----------------------------------------------------------

    private fun go(tab: Tab) {
        val here = when (tab) {
            Tab.DOWNLOAD, Tab.QUEUE -> page == POPUP
            Tab.LIBRARY, Tab.PROFILE -> page == LIBRARY
        }
        wantProfile = tab == Tab.PROFILE && !here
        when (tab) {
            Tab.DOWNLOAD, Tab.QUEUE -> {
                val view = tab.name.lowercase()
                if (here) js("document.querySelector('.tab[data-view=$view]').click()")
                else load("popup.html?$popupQuery" + if (tab == Tab.QUEUE) "&view=queue" else "")
            }
            Tab.LIBRARY -> if (here) js("window.kbNav?.home()") else show(Box.library())
            Tab.PROFILE -> if (here) js("window.kbNav?.profile()") else {
                if (page == OPTIONS) js("window.kbMem?.set('prof', {})")   // schon im Profil: nochmal antippen führt zur Übersicht
                show(Box.library() + "#profil")
            }
        }
        nav.tab = tab
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    private fun started(url: String) {
        val u = Uri.parse(url)
        page = u.path ?: ""
        covered = url.endsWith(INTRO)
        if (page == POPUP) popupQuery = (u.encodedQuery ?: "window=1").removeSuffix("&view=queue").removeSuffix(INTRO)
        nav.tab = when (page) {
            OPTIONS -> Tab.PROFILE
            LIBRARY -> if (wantProfile || u.fragment == "profil") Tab.PROFILE else Tab.LIBRARY
            else -> if (url.endsWith("&view=queue")) Tab.QUEUE else Tab.DOWNLOAD
        }
        layout()
    }

    /** Seite steht: nav.js hineingeben, es meldet sich über Bridge.nav */
    private fun inject() {
        js("(${assets.open("nav.js").use { String(it.readBytes()) }})(\"$key\", $wantProfile)")
        wantProfile = false
        who()
    }

    private fun report(s: JSONObject) {
        Look.parse(s.optString("look"))?.let { Box.look = it; look(it) }
        s.optJSONObject("profile")?.let { if (page == LIBRARY && Box.adopt(it)) { nav.who = null; who() } }
        val was = nav.tab
        Tab.entries.find { it.name == s.optString("tab") }?.let { nav.tab = it }
        if (!s.isNull("online")) nav.online = s.optBoolean("online")
        if (!s.isNull("queue")) nav.queue = s.optInt("queue")
        if (!s.isNull("url")) s.optString("url").let { link ->   // eingetippter Link; ein geteilter behält seinen Titel
            if (link != (Uri.parse("?$popupQuery").getQueryParameter("url") ?: "")) popupQuery = "window=1" + if (link.isEmpty()) "" else "&url=${enc(link)}"
        }
        covered = s.optBoolean("full")
        layout()
        if (was == Tab.PROFILE && nav.tab != Tab.PROFILE) who()   // Bild oder Name evtl. geändert
    }

    /** Leiste zeigen oder verstecken und den Platz für Status-, Navigationsleiste und Tastatur verteilen */
    private fun layout() {
        val visible = !covered && !typing && Box.server().isNotEmpty() && page != SETUP
        nav.visibility = if (visible) View.VISIBLE else View.GONE
        if (Build.VERSION.SDK_INT < 35) return look(Box.look)
        val i = insets?.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime()) ?: return
        nav.setPadding(0, 0, 0, i.bottom)   // Farbe der Leiste bis zum unteren Rand
        root.setPadding(i.left, i.top, i.right, if (visible) 0 else i.bottom)
        look(Box.look)
    }

    private fun who() = Box.who(nav.who) { w, ok -> runOnUiThread { if (!isDestroyed) { if (w != null) nav.who = w; nav.online = ok } } }

    /** Server + Token aus Einladungslink (…/library?token=…) oder kinbox://setup?server=…&token=… */
    private fun invite(text: String): Pair<String, String>? {
        val u = Regex("(https?|kinbox)://\\S+").find(text)?.value?.let(Uri::parse) ?: return null
        val token = u.getQueryParameter("token")?.takeIf { it.isNotBlank() } ?: return null
        val server = when {
            u.scheme == "kinbox" -> u.getQueryParameter("server")?.let(Uri::parse)
                ?.takeIf { it.scheme in listOf("http", "https") && !it.host.isNullOrEmpty() }
                ?.let { "${it.scheme}://${it.encodedAuthority}${it.encodedPath ?: ""}" } ?: return null
            u.path?.trimEnd('/') == "/library" -> "${u.scheme}://${u.encodedAuthority}"
            else -> return null
        }
        return server.trimEnd('/') to token
    }

    private fun connectAsk(text: String) {
        val (server, token) = invite(text) ?: return toast(getString(R.string.not_invite))
        AlertDialog.Builder(this)
            .setTitle(R.string.connect_title)
            .setMessage(getString(R.string.connect_text, server))
            .setPositiveButton(R.string.connect_yes) { _, _ ->
                Box.saveStore(Box.store().put("serverUrl", server).put("token", token).toString())
                toast(getString(R.string.connected))
                load("popup.html?window=1")
                askNotify()
            }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun askNotify() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)   // nach zweimal „Nein“ fragt Android von selbst nicht mehr
    }

    /** Eigene Seiten: Einrichtungsseite sowie Heim- und Unterwegs-Adresse */
    private fun own(u: Uri) = listOf(SETUP_ORIGIN, Box.url("serverUrl"), Box.url("serverUrl2"))
        .any { it.isNotEmpty() && u.encodedAuthority == Uri.parse(it).encodedAuthority }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    // Status- und Navigationsleiste in den Farben der Seite (hell/dunkel, eigenes Farbschema). Beim Umschalten von
    // Hell/Dunkel folgt die Seite von selbst (prefers-color-scheme) und meldet die neuen Farben (nav.js).
    private fun look(l: Look) {
        nav.apply(l)
        // oben die Farbe der Seite, unter ihr die, mit der ein Verlauf endet (Rand der Navigationsleiste)
        root.background = LayerDrawable(arrayOf(ColorDrawable(l.page), ColorDrawable(l.end))).apply { setLayerInsetTop(1, maxOf(0, root.height - root.paddingBottom)) }
        val bottom = if (nav.visibility == View.VISIBLE) l.bar else l.end
        @Suppress("DEPRECATION")
        if (Build.VERSION.SDK_INT < 35) { window.statusBarColor = l.page; window.navigationBarColor = bottom }
        if (Build.VERSION.SDK_INT < 30) return
        val top = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
        val low = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        window.insetsController?.setSystemBarsAppearance((if (Color.luminance(l.page) > 0.5f) top else 0) or
            (if (Color.luminance(bottom) > 0.5f) low else 0), top or low)
    }

    // ---- Für app.js ------------------------------------------------------------

    inner class Bridge {
        @JavascriptInterface fun load(k: String): String = if (k == key) Box.store().toString() else "{}"
        @JavascriptInterface fun save(k: String, json: String) { if (k == key) Box.saveStore(json) }
        @JavascriptInterface fun download(k: String, url: String, name: String) { if (k == key) Box.download(url, name) }
        @JavascriptInterface fun track(k: String, id: String, save: Boolean) {
            if (k != key) return
            Box.track(id, save)
            if (Box.store().optBoolean("notify", true)) runOnUiThread { askNotify() }
        }
        @JavascriptInterface fun open(k: String, url: String) {
            if (k == key && Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(url))
                runOnUiThread { try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } catch (_: ActivityNotFoundException) { } }
        }
        @JavascriptInterface fun connect(k: String, text: String) { if (k == key) runOnUiThread { connectAsk(text) } }
        @JavascriptInterface fun nav(k: String, json: String) { if (k == key) runOnUiThread { if (!isDestroyed) report(JSONObject(json)) } }
        /** Startton lassen: Handy auf lautlos/Vibration oder es läuft schon Musik */
        @JavascriptInterface fun quiet(k: String): Boolean {
            if (k != key) return true
            val a = getSystemService(AudioManager::class.java)
            return a.ringerMode != AudioManager.RINGER_MODE_NORMAL || a.isMusicActive
        }
        @JavascriptInterface fun version(): String = Update.current(this@MainActivity)
        @JavascriptInterface fun update(k: String) { if (k == key) runOnUiThread { Update.check(this@MainActivity, manual = true) } }
        // Kopierter Link: hasLink fragt nur die Beschreibung ab (kein „hat eingefügt“-Hinweis von Android), clip liest ihn
        @JavascriptInterface fun hasLink(k: String): Boolean = k == key && clipLink()
        @JavascriptInterface fun clipSeen(k: String) { if (k == key) Box.clipSeen = clipTime() }
        @JavascriptInterface fun clip(k: String): String {
            if (k != key) return ""
            Box.clipSeen = clipTime()
            val text = clip()
            if (invite(text) == null) return text
            runOnUiThread { connectAsk(text) }
            return ""
        }
        @JavascriptInterface fun paste(k: String) { if (k == key) runOnUiThread { connectAsk(clip()) } }
    }

    inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
            val path = r.url.path ?: return null
            // nur unter unseren eigenen Adressen – sonst könnte eine fremde Seite (z. B. im iframe) den Schlüssel abgreifen
            if (!path.startsWith("/kbapp/") || ".." in path || !own(r.url)) return null
            val name = path.removePrefix("/kbapp/")
            val mime = MIME[name.substringAfterLast('.')] ?: "application/octet-stream"
            return try {
                var data = assets.open(name).use { it.readBytes() }
                if (mime == "text/html") data = String(data).replaceFirst("<head>",
                    "<head><script>window.KB_KEY=\"$key\"</script><script src=\"/kbapp/lib/intro.js\"></script><script src=\"/kbapp/app.js\"></script>").toByteArray()
                WebResourceResponse(mime, "utf-8", ByteArrayInputStream(data))
            } catch (_: Exception) {
                WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null)
            }
        }

        // In der App bleiben nur Kinbox-Seiten; alles andere öffnet der normale Browser.
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            if (!r.isForMainFrame) return false
            val u = r.url
            if (u.scheme == "kinbox") { connectAsk(u.toString()); return true }
            if (own(u)) return false
            try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: ActivityNotFoundException) { }
            return true
        }

        // Kein Netz / Server aus: statt Chromium-Fehlerseite zurück zur vorigen Seite (meist das Popup) und Hinweis.
        // Zurück erst, wenn die Fehlerseite steht (nach onPageFinished) – vorher springt goBack() mal zu weit, mal gar nicht.
        private var failed: String? = null

        override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
            if (!r.isForMainFrame || e.errorCode !in listOf(ERROR_HOST_LOOKUP, ERROR_CONNECT, ERROR_TIMEOUT)) return
            toast(getString(R.string.offline))
            failed = r.url.toString()
        }

        override fun onPageStarted(v: WebView, url: String, icon: Bitmap?) = started(url)

        override fun onPageFinished(v: WebView, url: String) {
            if (failed != null && url.substringBefore('#') == failed?.substringBefore('#')) {
                failed = null
                // Server weg und „Profil“ gewollt: wenigstens an die Einstellungen (Adresse, Token) muss man kommen
                val profile = wantProfile || Uri.parse(url).fragment == "profil"
                wantProfile = false
                who()
                v.post { if (profile) load("options.html") else if (v.canGoBack()) v.goBack() }
                return
            }
            if (own(Uri.parse(url))) inject()   // nav.js bekommt den Schlüssel – nur auf eigenen Seiten
        }
    }

    inner class Chrome : WebChromeClient() {
        // Vollbild-Video in der Mediathek
        override fun onShowCustomView(view: View, cb: CustomViewCallback) {
            full = view; fullCb = cb
            (window.decorView as FrameLayout).addView(view, FrameLayout.LayoutParams(-1, -1))
            if (Build.VERSION.SDK_INT >= 30) window.insetsController?.hide(WindowInsets.Type.systemBars())
        }

        override fun onHideCustomView() {
            (window.decorView as FrameLayout).removeView(full ?: return)
            full = null
            fullCb?.onCustomViewHidden()
            if (Build.VERSION.SDK_INT >= 30) window.insetsController?.show(WindowInsets.Type.systemBars())
        }

        // alert/confirm/prompt der Mediathek (Sammlungen, Löschen …): eigene Dialoge statt „Auf der Seite http://… steht:“
        override fun onJsAlert(v: WebView, url: String, msg: String, r: JsResult) = dialog(msg, r, ask = false)
        override fun onJsConfirm(v: WebView, url: String, msg: String, r: JsResult) = dialog(msg, r)
        override fun onJsPrompt(v: WebView, url: String, msg: String, def: String?, r: JsPromptResult) =
            dialog(msg, r, EditText(this@MainActivity).apply { setText(def); setSelection(text.length); isSingleLine = true })

        private fun dialog(msg: String, r: JsResult, input: EditText? = null, ask: Boolean = true): Boolean {
            if (isFinishing) return false
            val b = AlertDialog.Builder(this@MainActivity).setTitle("Kinbox").setMessage(msg)
                .setPositiveButton(android.R.string.ok) { _, _ -> if (r is JsPromptResult && input != null) r.confirm(input.text.toString()) else r.confirm() }
                .setOnCancelListener { r.cancel() }
            if (ask) b.setNegativeButton(R.string.cancel) { _, _ -> r.cancel() }
            val pad = (20 * resources.displayMetrics.density).toInt()
            if (input != null) b.setView(FrameLayout(this@MainActivity).apply { setPadding(pad, 0, pad, 0); addView(input) })
            b.show()
            return true
        }

        // Datei-Auswahl (Presets importieren, Cookie-Datei hochladen)
        override fun onShowFileChooser(w: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            fileCb?.onReceiveValue(null)
            fileCb = cb
            return try { startActivityForResult(p.createIntent(), FILE_REQUEST); true } catch (_: ActivityNotFoundException) { fileCb = null; false }
        }
    }

    @Deprecated("startActivityForResult reicht hier")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        if (req == FILE_REQUEST) { fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null }
    }

    companion object {
        const val SETUP_ORIGIN = "http://kinbox.invalid"   // nur für die Einrichtungsseite, solange kein Server bekannt ist
        const val ACTION_PASTE = "io.github.b4turnatur.kinbox.PASTE"   // App-Verknüpfung „Link aus Zwischenablage“
        const val FILE_REQUEST = 2
        const val POPUP = "/kbapp/popup.html"
        const val OPTIONS = "/kbapp/options.html"
        const val SETUP = "/kbapp/setup.html"
        const val LIBRARY = "/library"
        const val INTRO = "&intro=1"
        val MIME = mapOf("html" to "text/html", "js" to "text/javascript", "css" to "text/css", "svg" to "image/svg+xml",
            "png" to "image/png", "json" to "application/json")
        fun enc(s: String): String = URLEncoder.encode(s, "UTF-8")

        // URLUtil.guessFileName versteht kein „filename*=UTF-8''…“ (so schickt es Kinbox für Umlaute & Co.)
        fun fileName(cd: String?): String? {
            Regex("filename\\*=UTF-8''([^;]+)", RegexOption.IGNORE_CASE).find(cd ?: return null)
                ?.let { return URLDecoder.decode(it.groupValues[1].replace("+", "%2B"), "UTF-8") }
            return Regex("filename=\"([^\"]+)\"").find(cd)?.groupValues?.get(1)
        }
    }
}

// Einstellungen, Downloads aufs Handy und das Verfolgen von Aufträgen – einmal pro Prozess, nicht pro Fenster:
// Teilen aus einer anderen App öffnet eine zweite MainActivity, die sonst doppelt geladen und benachrichtigt hätte.
object Box {
    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    private val main = Handler(Looper.getMainLooper())
    private var lastToast = 0L

    fun init(c: Context) {
        if (::app.isInitialized) return
        app = c.applicationContext
        prefs = app.getSharedPreferences("kinbox", Context.MODE_PRIVATE)
    }

    // ---- Gespeicherte Einstellungen (entspricht chrome.storage der Erweiterung) ----

    fun store() = JSONObject(prefs.getString("store", null) ?: "{}")
    fun saveStore(json: String) = prefs.edit().putString("store", json).apply()

    fun url(key: String): String {
        val s = store().optString(key).trim().trimEnd('/')
        return if (s.isEmpty() || s.startsWith("http")) s else "http://$s"
    }

    // Heim-Adresse oder (falls die nicht antwortet) Unterwegs-Adresse; umgeschaltet in pollOnce(), JS macht das selbst (common.js)
    @Volatile private var away = false
    fun server(): String = url("serverUrl2").takeIf { away && it.isNotEmpty() } ?: url("serverUrl")

    private fun token() = store().optString("token")

    /** Anfrage an den Server; antwortet die eine Adresse nicht, mit der anderen noch einmal (Netz gewechselt) */
    fun <T> reach(f: () -> T): T = try { f() } catch (e: Exception) {
        if (url("serverUrl2").isEmpty()) throw e
        away = !away
        f()
    }

    /** Mediathek meldet das angemeldete Profil: Token („Profil wechseln“, neuer Token) und Aussehen gelten dann für die
     *  ganze App. true = anderer Token */
    fun adopt(p: JSONObject): Boolean {
        val s = store()
        val token = p.optString("token").ifEmpty { return false }
        val other = token != s.optString("token")
        if (other || p.optString("style") != s.optString("style") || p.optString("accent") != s.optString("accent") || p.optString("accentB") != s.optString("accentB"))
            saveStore(s.put("token", token).put("style", p.optString("style")).put("accent", p.optString("accent")).put("accentB", p.optString("accentB")).toString())
        return other
    }

    fun library() = "${server()}/library?token=${enc(token())}"

    /** Zuletzt gesehene Farben, damit Leiste und Ränder beim Start nicht kurz falsch aufblitzen */
    var look: Look
        get() = Look.parse(prefs.getString("look", null) ?: "") ?: Look.DEFAULT
        set(v) = prefs.edit().putString("look", v.toString()).apply()

    /** Eigenes Profil (Bild, Emoji, Farbe) und ob der Server antwortet; ein unverändertes Bild wird nicht neu geladen */
    fun who(old: Who?, done: (Who?, Boolean) -> Unit) {
        if (server().isEmpty()) return
        thread {
            val w = runCatching {
                reach {
                    val c = connect("/api/me")
                    if (c.responseCode != 200) throw java.io.IOException("HTTP ${c.responseCode}")
                    val u = JSONObject(c.inputStream.bufferedReader().use { it.readText() }).getJSONObject("user")
                    val id = u.getString("id")
                    val pic = u.optString("pic")
                    val image = when {
                        pic.isEmpty() -> null
                        old?.id == id && old.pic == pic && old.image != null -> old.image
                        else -> runCatching { connect("/api/avatar/$id?v=${enc(pic)}").inputStream.use { BitmapFactory.decodeStream(it) } }.getOrNull()
                    }
                    Who(id, pic, u.optString("avatar"), runCatching { Color.parseColor(u.optString("color")) }.getOrDefault(Color.GRAY), image)
                }
            }
            done(w.getOrNull(), w.isSuccess)
        }
    }

    fun connect(path: String, timeout: Int = 8000) = (URL(server() + path).openConnection() as HttpURLConnection).apply {
        connectTimeout = 4000; readTimeout = timeout
        setRequestProperty("X-Token", token())
    }

    /** Zeitpunkt des zuletzt verwendeten oder abgelehnten Links aus der Zwischenablage */
    var clipSeen: Long
        get() = prefs.getLong("clipSeen", 0)
        set(v) = prefs.edit().putLong("clipSeen", v).apply()

    /** Update-Hinweis: nach „Später“ erst wieder ab diesem Zeitpunkt von selbst fragen */
    var updateLater: Long
        get() = prefs.getLong("updateLater", 0)
        set(v) = prefs.edit().putLong("updateLater", v).apply()

    // ---- Downloads aufs Handy, Benachrichtigungen ------------------------------

    // Die App lädt selbst (nicht mehr über Androids DownloadManager): Samsungs DownloadManager blieb mit
    // Kinbox endlos bei „wird heruntergeladen“ hängen (Galaxy S26 Ultra), ohne Fehler und ohne dass man sah,
    // warum. Jetzt: eine Datei nach der anderen, gespeichert unter Downloads/Kinbox (MediaStore, ohne
    // Berechtigung), bei Funkloch bis zu 12 Versuche mit Fortsetzen (Range + If-Match), Fehler im Klartext.
    private val queue = ArrayDeque<Pair<String, String>>()
    private var worker: Thread? = null
    @Volatile private var loading = 0
    fun busy() = polling || loading > 0

    fun download(url: String, name: String) {
        if (!url.startsWith("http")) { main.post { toast(app.getString(R.string.no_download)) }; return }
        synchronized(this) {
            loading++
            queue.addLast(url to safeName(name))
            if (worker == null) worker = thread { work() }
        }
        startWatch()
        // „Alle aufs Gerät“ lädt viele Dateien nacheinander – nicht für jede einen Hinweis stapeln
        main.post { if (SystemClock.elapsedRealtime() - lastToast > 5000) { lastToast = SystemClock.elapsedRealtime(); toast(app.getString(R.string.saving)) } }
    }

    private fun work() {
        while (true) {
            val (url, name) = synchronized(this) { queue.removeFirstOrNull() ?: run { worker = null; null } } ?: break
            try { fetch(url, name) } catch (e: Exception) { notifyFile(name, null, e.message ?: e.javaClass.simpleName) }
            synchronized(this) { loading-- }
        }
        stopIfIdle()
    }

    private fun fetch(url: String, name: String) {
        val cr = app.contentResolver
        // Typ aus der Endung – ältere Server schicken „octet-stream“, dann bot Android Wallet & Co. zum Öffnen an
        val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"
        val item = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Kinbox")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }) ?: throw java.io.IOException(app.getString(R.string.no_download))
        var done = 0L
        var etag: String? = null
        var tries = 0
        var err: String? = null
        while (true) {
            try {
                val c = URL(url).openConnection() as HttpURLConnection
                c.connectTimeout = 15000; c.readTimeout = 60000
                if (done > 0 && etag != null) { c.setRequestProperty("Range", "bytes=$done-"); c.setRequestProperty("If-Match", etag) }
                val code = c.responseCode
                if (code != 200 && code != 206) {
                    err = "HTTP $code" + (c.errorStream?.bufferedReader()?.use { it.readText() }
                        ?.let { Regex("\"error\"\\s*:\\s*\"([^\"]+)\"").find(it)?.groupValues?.get(1) }?.let { " – $it" } ?: "")
                    if (code in 400..499) break else throw java.io.IOException(err)
                }
                if (code == 200) done = 0   // ganze Datei (z. B. älterer Server ohne Fortsetzen) → von vorn
                etag = c.getHeaderField("ETag")
                val total = c.contentLengthLong.let { if (it < 0) -1 else done + it }
                cr.openFileDescriptor(item, "rw")!!.use { pfd ->
                    FileOutputStream(pfd.fileDescriptor).use { out ->
                        if (code == 200) out.channel.truncate(0)
                        out.channel.position(done)
                        c.inputStream.use { inp ->
                            val buf = ByteArray(256 * 1024)
                            var shown = 0L
                            while (true) {
                                val n = inp.read(buf)
                                if (n < 0) break
                                out.write(buf, 0, n)
                                done += n
                                if (SystemClock.elapsedRealtime() - shown > 700) { shown = SystemClock.elapsedRealtime(); progress(name, done, total, false) }
                            }
                        }
                    }
                }
                if (total > 0 && done < total) throw java.io.IOException("unvollständig ($done/$total)")
                err = null
                break
            } catch (e: java.io.IOException) {
                err = e.message ?: e.javaClass.simpleName
                if (++tries >= 12) break
                progress(name, done, -1, true)
                Thread.sleep(minOf(5000L * tries, 30000L))
            }
        }
        if (err == null) {
            cr.update(item, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            notifyFile(name, item, null, mime)
        } else {
            cr.delete(item, null, null)
            notifyFile(name, null, err)
        }
    }

    private fun channel(id: String, name: Int, imp: Int) =
        app.getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(id, app.getString(name), imp))

    private fun progress(name: String, done: Long, total: Long, retry: Boolean) {
        channel("dl", R.string.channel_dl, NotificationManager.IMPORTANCE_LOW)
        val pct = if (total > 0) (done * 100 / total).toInt() else 0
        app.getSystemService(NotificationManager::class.java).notify(name.hashCode(), Notification.Builder(app, "dl")
            .setSmallIcon(android.R.drawable.stat_sys_download).setContentTitle(name)
            .setContentText(if (retry) app.getString(R.string.retrying) else if (total > 0) "$pct % · ${done / 1048576} / ${total / 1048576} MB" else "${done / 1048576} MB")
            .setProgress(100, pct, total <= 0 && !retry).setOngoing(true).setOnlyAlertOnce(true).build())
    }

    /** Fertig (Tippen öffnet die Datei) oder Fehler mit Grund – ersetzt die Fortschrittsanzeige */
    private fun notifyFile(name: String, item: Uri?, err: String?, mime: String = "") {
        channel("done", R.string.channel, NotificationManager.IMPORTANCE_DEFAULT)
        val open = if (item != null) Intent(Intent.ACTION_VIEW).setDataAndType(item, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                   else Intent(app, MainActivity::class.java)
        app.getSystemService(NotificationManager::class.java).notify(name.hashCode(), Notification.Builder(app, "done")
            .setSmallIcon(if (err == null) android.R.drawable.stat_sys_download_done else android.R.drawable.stat_notify_error)
            .setContentTitle(app.getString(if (err == null) R.string.saved else R.string.save_failed))
            .setContentText(if (err == null) name else "$name – $err")
            .setStyle(Notification.BigTextStyle().bigText(if (err == null) name else "$name\n$err"))
            .setContentIntent(PendingIntent.getActivity(app, name.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true).build())
    }

    /** Dateiname fürs Handy: ohne Zeichen, die Android/Dateisysteme stören („#“ schnitt beim alten Weg den Rest ab,
     *  „Katze #shorts.mp4“ → „Katze “ ohne Endung), höchstens ~150 Byte (Grenze 255, Emoji-Titel sprengten sie). */
    fun safeName(name: String): String {
        val clean = name.replace(Regex("[\\\\/:*?\"<>|#%\\p{Cntrl}]"), "_").trim().trimStart('.')
        val dot = clean.lastIndexOf('.').takeIf { it > 0 && clean.length - it <= 6 } ?: clean.length
        var base = clean.substring(0, dot).trimEnd()
        val ext = clean.substring(dot)
        while (base.isNotEmpty() && (base + ext).toByteArray().size > 150)
            base = base.dropLast(if (base.length >= 2 && base[base.length - 1].isLowSurrogate()) 2 else 1)
        return base.trimEnd().ifEmpty { "Kinbox" } + ext
    }

    private fun toast(s: String) = Toast.makeText(app, s, Toast.LENGTH_LONG).show()

    fun notify(title: String, text: String) {
        val nm = app.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("done", app.getString(R.string.channel), NotificationManager.IMPORTANCE_DEFAULT))
        val tap = PendingIntent.getActivity(app, 0, Intent(app, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        nm.notify((title + text).hashCode(), Notification.Builder(app, "done")
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(title).setContentText(text).setContentIntent(tap).setAutoCancel(true).build())
    }

    // Aufträge verfolgen, bis sie fertig sind: dann Benachrichtigung und ggf. aufs Handy laden.
    // Solange das läuft, hält der Dienst Watch die App wach – ohne ihn friert Android (ab 14) die App wenige
    // Sekunden nach dem Wechsel zurück zu YouTube & Co. ein, und der Download kam erst beim nächsten Öffnen.
    // Nur für Aufträge, die gerade laden/warten – „nachts laden“ holt die App beim nächsten Öffnen ab.
    private fun tracked() = JSONObject(prefs.getString("tracked", null) ?: "{}")
    @Volatile var polling = false; private set
    var watch: Watch? = null

    @Synchronized fun track(id: String, save: Boolean) {
        prefs.edit().putString("tracked", tracked().put(id, save).toString()).apply()
        poll()
    }

    @Synchronized fun poll() {
        if (polling || !::app.isInitialized || tracked().length() == 0) return
        polling = true
        startWatch()
        thread {
            var fails = 0
            try {
                while (fails < 40) {   // Server ~5 min nicht erreichbar → aufgeben; beim nächsten Öffnen der App geht es weiter
                    var active = true
                    fails = try { active = pollOnce(); 0 } catch (_: Exception) { fails + 1 }
                    synchronized(this) { if (tracked().length() == 0) return@thread }
                    if (!active) return@thread   // nur noch Nacht-Aufträge
                    Thread.sleep(if (fails == 0) 3000 else 8000)
                }
            } finally {
                synchronized(this) { polling = false }
                stopIfIdle()
            }
        }
    }

    // Watch hält die App wach, solange gewartet oder geladen wird. Starten geht nur, solange die App sichtbar ist
    // (Download-Knopf, onResume) – Auto-Downloads im Hintergrund kommen aus poll(), da läuft Watch schon.
    private fun startWatch() = main.post {
        if (watch == null) try { app.startForegroundService(Intent(app, Watch::class.java)) } catch (_: Exception) { }
    }

    private fun stopIfIdle() = main.post { if (!busy()) watch?.stopSelf() }

    /** true = es gibt noch verfolgte Aufträge, die gerade laden oder warten */
    private fun pollOnce(): Boolean {
        val before = synchronized(this) { tracked().keys().asSequence().toSet() }   // was während der Abfrage dazukommt, bleibt
        val jobs = reach { jobs() }
        val notifyOn = store().optBoolean("notify", true)
        var active = false
        synchronized(this) {
            val t = tracked()
            val seen = HashSet<String>()
            for (i in 0 until jobs.length()) {
                val j = jobs.getJSONObject(i)
                val id = j.optString("id")
                seen += id
                if (!t.has(id)) continue
                val title = j.optString("title")
                when (j.optString("status")) {
                    "finished" -> {
                        if (t.optBoolean(id)) {
                            val files = j.optJSONArray("files") ?: JSONArray()
                            for (f in 0 until files.length()) if (files.getJSONObject(f).optBoolean("exists"))
                                download("${server()}/api/jobs/$id/files/$f?token=${enc(token())}", files.getJSONObject(f).optString("name"))
                        }
                        if (notifyOn) main.post { notify(app.getString(R.string.done), title) }
                    }
                    "error" -> if (notifyOn) main.post { notify(app.getString(R.string.failed), title) }
                    "cancelled" -> {}
                    "scheduled" -> continue
                    else -> { active = true; continue }
                }
                t.remove(id)
            }
            // Auftrag woanders gelöscht/aufgeräumt (oder anderer Server/Token) → nicht ewig weiter abfragen
            (before - seen).forEach { t.remove(it) }
            // erst während dieser Abfrage dazugekommen → noch nicht gesehen, aber natürlich aktiv
            if (t.keys().asSequence().any { it !in before }) active = true
            prefs.edit().putString("tracked", t.toString()).apply()
        }
        return active
    }

    private fun jobs(): JSONArray {
        val c = connect("/api/jobs")
        if (c.responseCode != 200) throw java.io.IOException("HTTP ${c.responseCode}")
        return JSONArray(c.inputStream.bufferedReader().use { it.readText() })
    }

    private fun enc(s: String) = MainActivity.enc(s)
}

/** Hält die App wach, solange Box auf fertige Aufträge wartet (sichtbar als leise Benachrichtigung). */
class Watch : Service() {
    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("watch", getString(R.string.channel_watch), NotificationManager.IMPORTANCE_LOW))
        val tap = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "watch")
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(getString(R.string.watching)).setContentText(getString(R.string.watching_text))
            .setContentIntent(tap).setOngoing(true).build()
        // startForeground immer zuerst – sonst beendet Android die App, selbst wenn es gleich wieder vorbei ist
        try { startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) } catch (_: Exception) { stopSelf(); return START_NOT_STICKY }
        Box.watch = this
        if (!Box.busy()) stopSelf()   // Warten/Laden war schon vorbei, bevor der Dienst lief
        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int, type: Int) = stopSelf()   // Android 15+: höchstens 6 h am Tag

    override fun onDestroy() {
        if (Box.watch === this) Box.watch = null
        super.onDestroy()
    }
}
