package cx.lpm.mobile.wear.complication

import android.app.PendingIntent
import android.content.Intent
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationDataTimeline
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingTimelineComplicationDataSourceService
import androidx.wear.watchface.complications.datasource.TimeInterval
import androidx.wear.watchface.complications.datasource.TimelineEntry
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchKind
import cx.lpm.mobile.wear.MainActivity
import cx.lpm.mobile.wear.data.GlanceStore
import cx.lpm.mobile.wear.ui.GlanceWords
import dagger.hilt.android.AndroidEntryPoint
import java.time.Instant
import javax.inject.Inject

/**
 * How many need you on the watch face (iOS watch widget's circle, corner and inline):
 * the count with "need you", or the count and the first of them in a long slot, from
 * the last list the watch saved. A tap opens the list.
 */
@AndroidEntryPoint
class NeedsYouComplicationService : SuspendingTimelineComplicationDataSourceService() {
    @Inject
    lateinit var store: GlanceStore

    override suspend fun onComplicationRequest(
        request: ComplicationRequest
    ): ComplicationDataTimeline? {
        val glance = store.glance.value
        val now = System.currentTimeMillis()
        val stale = data(request.complicationType, glance, stale = glance != null) ?: return null
        if (glance == null ||
            glance.isStale(now)
        ) {
            return ComplicationDataTimeline(stale, emptyList())
        }
        val fresh = data(request.complicationType, glance, stale = false) ?: return null
        val until = TimeInterval(Instant.ofEpochMilli(now), Instant.ofEpochMilli(glance.staleAt))
        return ComplicationDataTimeline(stale, listOf(TimelineEntry(until, fresh)))
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? {
        val now = System.currentTimeMillis()
        val sample = WatchItem(
            id = "preview",
            kind = WatchKind.Permission,
            title = "api",
            from = "Claude",
            headline = "Run npm test?",
            date = now,
            buttons = emptyList()
        )
        return data(type, WatchGlance(listOf(sample, sample.copy(id = "2")), now), stale = false)
    }

    private fun data(
        type: ComplicationType,
        glance: WatchGlance?,
        stale: Boolean
    ): ComplicationData? {
        val words = GlanceWords(this, glance)
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                plain(words.count.toString()),
                plain(words.needYou)
            ).setTitle(plain(words.countLabel)).setTapAction(open).build()

            ComplicationType.LONG_TEXT -> {
                val below = words.firstTitle?.let { if (stale) words.updated else it }
                LongTextComplicationData.Builder(
                    plain(below ?: words.inline),
                    plain(words.inline)
                ).apply { if (below != null) setTitle(plain(words.heading)) }
                    .setTapAction(open)
                    .build()
            }

            else -> null
        }
    }

    private fun plain(text: String) = PlainComplicationText.Builder(text).build()
}
