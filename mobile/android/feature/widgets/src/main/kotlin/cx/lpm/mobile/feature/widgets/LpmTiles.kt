package cx.lpm.mobile.feature.widgets

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.PushMacNotice
import cx.lpm.mobile.core.data.widget.AgentWidgetStore
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AgentWidgetMac
import cx.lpm.mobile.core.model.agentWidgetItems
import cx.lpm.mobile.core.push.PushNotifier
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

/**
 * Quick Settings tiles, Android's Control Center controls (iOS `LpmControls`): each
 * opens the app at its place, the way a notification tap does, once the phone is
 * unlocked.
 */
abstract class LpmTile : TileService() {
    abstract fun place(): Intent

    override fun onClick() {
        if (isLocked) unlockAndRun { launch() } else launch()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun launch() {
        val intent = place()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pending = PendingIntent.getActivity(
                this,
                0,
                intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            startActivityAndCollapse(pending)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }
}

/** Talk: the app, with the Talk sheet up once the Mac can make plans. */
class TalkTileService : LpmTile() {
    override fun place(): Intent = appOpenIntent(this, "talk") {
        putExtra(NotificationOpenTarget.TARGET, NotificationOpenTarget.TALK)
    }
}

/** Keep awake: the Mac's own page, where Keep awake is. */
class KeepAwakeTileService : LpmTile() {
    override fun place(): Intent = appOpenIntent(this, "keepawake") {
        putExtra(NotificationOpenTarget.TARGET, PushMacNotice.KEEP_AWAKE)
    }
}

/** How many agents need you; it opens the one that has waited longest. */
@AndroidEntryPoint
class AgentsTileService : LpmTile() {
    @Inject
    lateinit var store: AgentWidgetStore

    override fun onStartListening() {
        super.onStartListening()
        val tile = qsTile ?: return
        val counts = AgentCounts.of(store.macs.value)
        tile.state = if (counts.needsYou > 0) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.icon = Icon.createWithResource(
            this,
            if (counts.needsYou >
                0
            ) {
                DesignR.drawable.ic_notifications_fill
            } else {
                DesignR.drawable.ic_notifications
            }
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.subtitle = counts.line(resources)
        tile.updateTile()
    }

    override fun place(): Intent {
        val item =
            agentWidgetItems(store.macs.value).firstOrNull { it.row.state == AgentState.NeedsYou }
                ?: return appOpenIntent(this, "agents") {}
        val terminal = item.row.terminalId
        return appOpenIntent(this, "agents") {
            putExtra(NotificationOpenTarget.SERVER_ID, item.macId)
            putExtra(NotificationOpenTarget.PROJECT, item.row.project)
            if (terminal != null) {
                putExtra(NotificationOpenTarget.TARGET, "terminal")
                putExtra(NotificationOpenTarget.TERMINAL_ID, terminal)
            }
        }
    }
}

/** How many agents need you and how many are working (iOS `AgentCounts`). */
data class AgentCounts(val needsYou: Int, val working: Int) {
    /** "1 needs you", "2 need you", "3 working", or "Nothing needs you". */
    fun line(res: android.content.res.Resources): String = when {
        needsYou > 0 -> res.getQuantityString(R.plurals.tile_agents_need_you, needsYou, needsYou)
        working > 0 -> res.getQuantityString(R.plurals.tile_agents_working, working, working)
        else -> res.getString(R.string.tile_agents_nothing)
    }

    companion object {
        fun of(macs: List<AgentWidgetMac>): AgentCounts {
            val rows = macs.flatMap { it.rows }
            return AgentCounts(
                needsYou = rows.count { it.state == AgentState.NeedsYou },
                working = rows.count { it.state == AgentState.Working }
            )
        }
    }
}

/** The app, opened the way a notification tap opens it, at a place of its own. */
private fun appOpenIntent(context: Context, place: String, extras: Intent.() -> Unit): Intent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    intent.action = PushNotifier.ACTION_OPEN
    intent.addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or
            Intent.FLAG_ACTIVITY_SINGLE_TOP
    )
    // Each tile's own address, so their pending intents are told apart.
    intent.data = Uri.Builder().scheme("lpmlink").authority("tile").appendPath(place).build()
    intent.extras()
    return intent
}
