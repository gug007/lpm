package cx.lpm.mobile.wear.tile

import android.content.ComponentName
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.material3.CardColors
import androidx.wear.protolayout.material3.MaterialScope
import androidx.wear.protolayout.material3.Typography
import androidx.wear.protolayout.material3.primaryLayout
import androidx.wear.protolayout.material3.text
import androidx.wear.protolayout.material3.textEdgeButton
import androidx.wear.protolayout.material3.titleCard
import androidx.wear.protolayout.modifiers.clickable
import androidx.wear.protolayout.types.LayoutColor
import androidx.wear.protolayout.types.argb
import androidx.wear.protolayout.types.layoutString
import androidx.wear.tiles.Material3TileService
import androidx.wear.tiles.RequestBuilders.TileRequest
import androidx.wear.tiles.TileBuilders.Tile
import androidx.wear.tiles.tile
import androidx.wear.tiles.timeInterval
import androidx.wear.tiles.timeline
import androidx.wear.tiles.timelineEntry
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.wear.MainActivity
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.data.GlanceStore
import cx.lpm.mobile.wear.ui.GlanceWords
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlin.time.Duration.Companion.milliseconds

/**
 * "2 need you" and the first of them, as the iOS watch widget's rectangle shows them,
 * from the last list the watch saved; a tap opens the list. Once the list is 15 minutes
 * old it dims and says when it came, until the phone sends a newer one.
 */
class NeedsYouTileService : Material3TileService() {
    // Not @AndroidEntryPoint: Kotlin calls Material3TileService's default-argument
    // constructor, which Hilt's generated superclass lacks, so its fields stay unset
    // and the service crashes on create.
    private val store by lazy {
        EntryPointAccessors.fromApplication<NeedsYouTileEntryPoint>(applicationContext)
            .glanceStore()
    }

    override suspend fun MaterialScope.tileResponse(requestParams: TileRequest): Tile {
        val glance = store.glance.value
        val now = System.currentTimeMillis()
        if (glance == null || glance.isStale(now)) {
            return tile(timeline(timelineEntry(layout(glance, stale = glance != null))))
        }
        val fresh = timelineEntry(
            layout(glance, stale = false),
            timeInterval(now.milliseconds, glance.staleAt.milliseconds)
        )
        return tile(timeline(fresh, timelineEntry(layout(glance, stale = true))))
    }

    private fun MaterialScope.layout(glance: WatchGlance?, stale: Boolean): LayoutElement {
        val words = GlanceWords(this@NeedsYouTileService, glance)
        val open = clickable(
            ActionBuilders.LaunchAction.Builder()
                .setAndroidActivity(
                    ActionBuilders.AndroidActivity.Builder()
                        .setPackageName(packageName)
                        .setClassName(MainActivity::class.java.name)
                        .build()
                )
                .build()
        )
        val tint = tint(words.blocking, stale)
        return primaryLayout(
            titleSlot = { text(words.heading.layoutString, color = tint) },
            mainSlot = {
                val first = words.firstTitle
                if (first == null) {
                    text(words.needYou.layoutString, typography = Typography.TITLE_MEDIUM)
                } else {
                    val below = if (stale) words.updated else words.firstHeadline
                    titleCard(
                        onClick = open,
                        title = { text(first.layoutString, maxLines = 1) },
                        content = below?.let { { text(it.layoutString, maxLines = 2) } },
                        colors = CardColors(
                            backgroundColor = colorScheme.surfaceContainer,
                            titleColor = colorScheme.onSurface,
                            contentColor = colorScheme.onSurfaceVariant
                        )
                    )
                }
            },
            bottomSlot = {
                textEdgeButton(onClick = open) { text(getString(R.string.wear_open).layoutString) }
            },
            onClick = open
        )
    }

    private fun tint(blocking: Boolean, stale: Boolean): LayoutColor {
        val color = if (blocking) ORANGE else GREEN
        return (if (stale) color and 0x00FFFFFF or DIM else color).argb
    }

    private companion object {
        const val ORANGE = 0xFFFF9230.toInt()
        const val GREEN = 0xFF30D158.toInt()

        /** An old list's tint at 45 percent, as the iOS widget dims it. */
        const val DIM = 0x73000000
    }
}

@EntryPoint
@InstallIn(SingletonComponent::class)
interface NeedsYouTileEntryPoint {
    fun glanceStore(): GlanceStore
}
