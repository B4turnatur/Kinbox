package io.github.b4turnatur.kinbox

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView

enum class Tab(val label: Int, val icon: Int) {
    DOWNLOAD(R.string.nav_download, R.drawable.nav_download),
    QUEUE(R.string.nav_queue, R.drawable.nav_queue),
    LIBRARY(R.string.nav_library, R.drawable.nav_library),
    SETTINGS(R.string.nav_settings, R.drawable.nav_settings),
    PROFILE(R.string.nav_profile, R.drawable.nav_profile),
}

/** Wer ist verbunden? pic = eigenes Profilbild, sonst Emoji auf Farbe */
class Who(val id: String, val pic: String, val emoji: String, val color: Int, val image: Bitmap?)

/** Farben der gerade gezeigten Seite (nav.js) – so passt die Leiste zu Stil, Akzentfarbe und Hell/Dunkel */
class Look(val page: Int, val bar: Int, val line: Int, val accent: Int, val on: Int, val muted: Int, val ok: Int, val err: Int) {
    override fun toString() = listOf(page, bar, line, accent, on, muted, ok, err).joinToString(",")

    companion object {
        fun parse(s: String) = s.split(",").mapNotNull { it.trim().toIntOrNull() }.takeIf { it.size == 8 }
            ?.let { Look(it[0], it[1], it[2], it[3], it[4], it[5], it[6], it[7]) }
        val DEFAULT = Look(0xff121216.toInt(), 0xff1b1b21.toInt(), 0xff2e2e38.toInt(), 0xff3d6af2.toInt(), 0xff8da4f9.toInt(),
            0xff9a9aa8.toInt(), 0xff3ecf8e.toInt(), 0xffff6b6b.toInt())
    }
}

// Leiste unten: Download · Warteschlange · Mediathek · Einstellungen · Profil. Gehört zur App und nicht zur Seite,
// damit sie beim Seitenwechsel stehen bleibt und auch unter offenen Fenstern der Mediathek (Profil) sichtbar ist.
class NavBar(c: Context, private val onTap: (Tab) -> Unit) : LinearLayout(c) {
    private val dp = resources.displayMetrics.density
    private val line = Paint()
    private var look = Look.DEFAULT
    private val items = Tab.entries.map { tab ->
        Item(c, tab).also { v ->
            addView(v, LayoutParams(0, LayoutParams.MATCH_PARENT, 1f))
            v.setOnClickListener { onTap(tab) }
        }
    }

    var tab: Tab = Tab.DOWNLOAD
        set(v) { field = v; paint() }
    var queue = 0
        set(v) { if (field != v) { field = v; paint() } }
    var who: Who? = null
        set(v) { field = v; paint() }
    var online: Boolean? = null
        set(v) { field = v; paint() }

    init {
        setWillNotDraw(false)
        paint()
    }

    fun apply(l: Look) { look = l; paint() }

    private fun paint() {
        setBackgroundColor(look.bar)
        line.color = look.line
        items.forEach { it.paint() }
        invalidate()
    }

    override fun onDraw(c: Canvas) = c.drawRect(0f, 0f, width.toFloat(), dp, line)

    override fun onMeasure(w: Int, h: Int) =
        super.onMeasure(w, MeasureSpec.makeMeasureSpec((HEIGHT * dp).toInt() + paddingBottom, MeasureSpec.EXACTLY))

    // Alle Namen gleich groß, aber so, dass der längste („Warteschlange“) auch auf schmalen Handys ganz hineinpasst
    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        val full = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 11f, resources.displayMetrics).coerceAtMost(14 * dp)
        val p = Paint().apply { typeface = BOLD; textSize = full }
        val need = items.maxOf { p.measureText(it.label.text.toString()) }
        val room = w / items.size - 4 * dp
        val size = if (need > room) full * room / need else full
        post { items.forEach { it.label.setTextSize(TypedValue.COMPLEX_UNIT_PX, size) } }
    }

    private inner class Item(c: Context, val tab: Tab) : LinearLayout(c) {
        val icon = Icon(c, tab)
        val label = TextView(c).apply {
            setText(tab.label); gravity = Gravity.CENTER; isSingleLine = true; ellipsize = TextUtils.TruncateAt.END; includeFontPadding = false
        }

        init {
            orientation = VERTICAL
            gravity = Gravity.CENTER
            isClickable = true
            isFocusable = true
            val ripple = TypedValue().also { c.theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, it, true) }
            setBackgroundResource(ripple.resourceId)
            addView(icon, LayoutParams((44 * dp).toInt(), (30 * dp).toInt()))
            addView(label, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT).apply { topMargin = (2 * dp).toInt() })
        }

        fun paint() {
            val active = tab == this@NavBar.tab
            isSelected = active
            label.setTextColor(if (active) look.on else look.muted)
            label.typeface = if (active) BOLD else NORMAL
            contentDescription = label.text.toString() + when {
                tab == Tab.QUEUE && queue > 0 -> ", $queue"
                tab == Tab.PROFILE && online != null -> ", " + context.getString(if (online == true) R.string.nav_online else R.string.nav_offline)
                else -> ""
            }
            icon.invalidate()
        }
    }

    private inner class Icon(c: Context, val tab: Tab) : View(c) {
        private val d: Drawable = c.getDrawable(tab.icon)!!.mutate()
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }

        override fun onDraw(c: Canvas) {
            val active = tab == this@NavBar.tab
            val x = width / 2f
            val y = height / 2f
            val w = who
            if (tab == Tab.PROFILE && w != null) face(c, w, x, y, active) else {
                val r = (12 * dp).toInt()
                d.setBounds(x.toInt() - r, y.toInt() - r, x.toInt() + r, y.toInt() + r)
                d.setTint(if (active) look.on else look.muted)
                d.draw(c)
            }
            if (tab == Tab.QUEUE && queue > 0) badge(c, x + 11 * dp, y - 8 * dp)
            if (tab == Tab.PROFILE && online != null) {
                p.color = look.bar; c.drawCircle(x + 10 * dp, y + 9 * dp, 6 * dp, p)
                p.color = if (online == true) look.ok else look.err; c.drawCircle(x + 10 * dp, y + 9 * dp, 4 * dp, p)
            }
        }

        private fun face(c: Canvas, w: Who, x: Float, y: Float, active: Boolean) {
            val r = 13 * dp
            if (w.image != null) {
                val s = 2 * r / minOf(w.image.width, w.image.height)
                p.shader = BitmapShader(w.image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply {
                    setLocalMatrix(Matrix().apply { setScale(s, s); postTranslate(x - w.image.width * s / 2, y - w.image.height * s / 2) })
                }
                p.isFilterBitmap = true
                c.drawCircle(x, y, r, p)
                p.shader = null
            } else {
                p.color = w.color
                c.drawCircle(x, y, r, p)
                text.color = Color.WHITE; text.textSize = 15 * dp
                c.drawText(w.emoji, x, y - (text.ascent() + text.descent()) / 2, text)
            }
            if (!active) return
            p.style = Paint.Style.STROKE; p.strokeWidth = 2 * dp; p.color = look.on
            c.drawCircle(x, y, r + dp, p)
            p.style = Paint.Style.FILL
        }

        private fun badge(c: Canvas, x: Float, y: Float) {
            val s = if (queue > 99) "99+" else "$queue"
            text.textSize = 10 * dp; text.typeface = BOLD
            val half = maxOf(8 * dp, text.measureText(s) / 2 + 4 * dp)
            p.color = look.accent
            c.drawRoundRect(x - half, y - 8 * dp, x + half, y + 8 * dp, 8 * dp, 8 * dp, p)
            text.color = if (Color.luminance(look.accent) > 0.45f) Color.BLACK else Color.WHITE
            c.drawText(s, x, y - (text.ascent() + text.descent()) / 2, text)
        }
    }

    private companion object {
        const val HEIGHT = 60
        val BOLD: Typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        val NORMAL: Typeface = Typeface.create("sans-serif", Typeface.NORMAL)
    }
}
