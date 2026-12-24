package io.github.b4turnatur.kinbox

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.SystemClock
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

// Die App aktualisiert sich über den eigenen Kinbox-Server (/api/android): fragen → laden → Androids Installer.
// Android installiert nur, wenn die APK mit demselben Schlüssel signiert ist wie die installierte App. Eine APK mit
// anderem Paketnamen wäre dagegen eine neue, fremde App – das wird hier vor dem Installieren ausgeschlossen.
object Update {
    private const val HOUR = 3_600_000L
    @Volatile private var busy = false
    private var last = 0L

    fun current(c: Context): String = c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: "0"

    /** Von selbst höchstens alle 6 Stunden (nach „Später“ einen Tag Ruhe), über die Einstellungen sofort */
    fun check(a: Activity, manual: Boolean) {
        val now = SystemClock.elapsedRealtime()
        if (busy || Box.server().isEmpty()) return
        if (!manual && (last != 0L && now - last < 6 * HOUR || System.currentTimeMillis() < Box.updateLater)) return
        busy = true
        last = now
        thread {
            val found = runCatching { Box.reach { ask(current(a)) } }
            busy = false
            a.runOnUiThread {
                if (a.isFinishing || a.isDestroyed) return@runOnUiThread
                val version = found.getOrNull()
                when {
                    version != null -> offer(a, version)
                    !manual -> {}
                    found.isSuccess -> toast(a, a.getString(R.string.update_none))
                    else -> toast(a, a.getString(R.string.offline))
                }
            }
        }
    }

    /** Neue Version oder null; ältere Server kennen die Adresse noch nicht (404) */
    private fun ask(have: String): String? {
        val c = Box.connect("/api/android?v=${MainActivity.enc(have)}", 15000)
        return when (c.responseCode) {
            200 -> JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                .let { if (it.optBoolean("available")) it.getString("version") else null }
            404 -> null
            else -> throw IOException("HTTP ${c.responseCode}")
        }
    }

    private fun offer(a: Activity, version: String) {
        AlertDialog.Builder(a)
            .setTitle(R.string.update_title)
            .setMessage(a.getString(R.string.update_text, version, current(a)))
            .setPositiveButton(R.string.update_yes) { _, _ -> start(a.applicationContext) }
            .setNegativeButton(R.string.update_later) { _, _ -> Box.updateLater = System.currentTimeMillis() + 24 * HOUR }
            .show()
    }

    private fun start(c: Context) {
        if (busy) return
        busy = true
        toast(c, c.getString(R.string.update_loading))
        thread {
            val file = File(c.cacheDir, "update.apk")
            try {
                Box.reach { fetch(file) }
                install(c, file)
            } catch (e: Exception) {
                failed(c, e.message ?: e.javaClass.simpleName)
            } finally {
                file.delete()
                busy = false
            }
        }
    }

    private fun fetch(file: File) {
        val c = Box.connect("/api/android/Kinbox.apk", 90000)   // der Server holt sie beim ersten Mal selbst erst von GitHub
        if (c.responseCode != 200) throw IOException("HTTP ${c.responseCode}")
        val total = c.contentLengthLong
        c.inputStream.use { i -> file.outputStream().use { i.copyTo(it) } }
        if (total >= 0 && file.length() != total) throw IOException("${file.length()}/$total")
    }

    private fun install(c: Context, file: File) {
        val new = c.packageManager.getPackageArchiveInfo(file.path, 0)
        val own = c.packageManager.getPackageInfo(c.packageName, 0)
        if (new == null || new.packageName != c.packageName || new.longVersionCode <= own.longVersionCode)
            throw IOException(c.getString(R.string.update_wrong))
        val pi = c.packageManager.packageInstaller
        val id = pi.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            .apply { setAppPackageName(c.packageName); setSize(file.length()) })
        try {
            pi.openSession(id).use { s ->
                s.openWrite("kinbox", 0, file.length()).use { out -> file.inputStream().use { it.copyTo(out) }; s.fsync(out) }
                // Android trägt das Ergebnis in den Intent ein → muss veränderlich sein (Ziel ist fest unser Receiver)
                val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
                s.commit(PendingIntent.getBroadcast(c, id, Intent(c, UpdateReceiver::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or mutable).intentSender)
            }
        } catch (e: Exception) {
            runCatching { pi.abandonSession(id) }
            throw e
        }
    }

    fun failed(c: Context, why: String) = c.mainExecutor.execute { toast(c, c.getString(R.string.update_failed, why)) }

    private fun toast(c: Context, s: String) = Toast.makeText(c, s, Toast.LENGTH_LONG).show()
}

/** Rückmeldung von Androids Installer und „App wurde ersetzt“ */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_MY_PACKAGE_REPLACED) {   // Android hat die App beim Ersetzen beendet
            Box.init(c)
            return Box.notify(c.getString(R.string.update_done), c.getString(R.string.update_done_text, Update.current(c)))
        }
        when (val status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val ask = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                // CLEAR_TASK: sonst holt Android nach einem abgebrochenen Versuch nur dessen alte Einstellungsseite nach vorn
                c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
            }
            PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED -> {}   // fertig bzw. selbst abgebrochen
            PackageInstaller.STATUS_FAILURE_CONFLICT -> Update.failed(c, c.getString(R.string.update_wrong))   // andere Signatur
            else -> Update.failed(c, i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "$status")
        }
    }
}
