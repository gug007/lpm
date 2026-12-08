package cx.lpm.mobile.core.web

import android.content.Context
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DiagramColors
import cx.lpm.mobile.core.designsystem.component.DiagramDrawer
import cx.lpm.mobile.core.designsystem.component.DiagramDrawing
import java.util.Base64
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Draws diagrams with the desktop's own drawing code, on a page nobody sees
 * (web/diagram/): one at a time, each once, as a picture. Call from the main thread;
 * the page closes in [scope] once it's had nothing to draw for a while.
 */
class WebDiagramDrawer(context: Context, private val scope: CoroutineScope) : DiagramDrawer {
    private val context = context.applicationContext
    private val kept = object : LruCache<Pair<String, DiagramColors>, DiagramDrawing>(KEPT_BYTES) {
        override fun sizeOf(key: Pair<String, DiagramColors>, value: DiagramDrawing): Int =
            key.first.length * Char.SIZE_BYTES +
                (value.picture?.asAndroidBitmap()?.allocationByteCount ?: 0)
    }
    private val turn = Mutex()
    private var page: DiagramPage? = null
    private var closing: Job? = null

    override fun drawn(code: String, colors: DiagramColors): DiagramDrawing? = kept[code to colors]

    override suspend fun draw(code: String, colors: DiagramColors): DiagramDrawing = turn.withLock {
        drawn(code, colors)?.let { return it }
        closing?.cancel()
        val page = page ?: DiagramPage(context).also { page = it }
        val answer = try {
            withTimeoutOrNull(PATIENCE) { page.draw(code, colors) }
        } finally {
            closing = scope.launch {
                delay(IDLE)
                close()
            }
        }
        // The page failed rather than the code: it's tried again another time.
        if (answer == null) {
            close()
            return DiagramDrawing()
        }
        decode(answer).also { kept.put(code to colors, it) }
    }

    private fun close() {
        page?.destroy()
        page = null
    }

    private suspend fun decode(answer: PageMessage): DiagramDrawing {
        val png = answer.string("png") ?: return DiagramDrawing()
        val picture = withContext(Dispatchers.Default) {
            val bytes = Base64.getDecoder().decode(png)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        }
        return DiagramDrawing(
            picture = picture?.asImageBitmap(),
            width = (answer.double("width") ?: 0.0).dp,
            height = (answer.double("height") ?: 0.0).dp
        )
    }

    private companion object {
        /** Room for the largest picture the page makes (4096 pixels a side), and a few more. */
        const val KEPT_BYTES = 96 * 1024 * 1024
        val IDLE = 30.seconds
        val PATIENCE = 15.seconds
    }
}
