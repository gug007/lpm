package cx.lpm.mobile.wear.data

import android.content.ComponentName
import android.content.Context
import androidx.core.content.edit
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import cx.lpm.mobile.core.watch.WatchGlance
import cx.lpm.mobile.core.watch.WatchWire
import cx.lpm.mobile.wear.complication.NeedsYouComplicationService
import cx.lpm.mobile.wear.tile.NeedsYouTileService
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The last list the watch had from the phone, and when (iOS `WatchGlance.save`): what a
 * launch out of the phone's reach opens on, and what the tile and complication show.
 * They redraw when the list is news.
 */
@Singleton
class GlanceStore @Inject constructor(@param:ApplicationContext private val context: Context) {
    private val prefs = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
    private val mutable = MutableStateFlow(load())
    val glance: StateFlow<WatchGlance?> = mutable.asStateFlow()

    fun keep(glance: WatchGlance) {
        val news = WatchGlance.isNews(mutable.value, glance.items, glance.updated)
        mutable.value = glance
        prefs.edit { putString(KEY, WatchWire.encode(glance).decodeToString()) }
        if (news) redrawSurfaces()
    }

    private fun load(): WatchGlance? =
        prefs.getString(KEY, null)?.let { WatchWire.glance(it.encodeToByteArray()) }

    private fun redrawSurfaces() {
        TileService.getUpdater(context).requestUpdate(NeedsYouTileService::class.java)
        ComplicationDataSourceUpdateRequester.create(
            context,
            ComponentName(context, NeedsYouComplicationService::class.java)
        ).requestUpdateAll()
    }

    private companion object {
        const val FILE = "glance"
        const val KEY = "watchGlance"
    }
}
