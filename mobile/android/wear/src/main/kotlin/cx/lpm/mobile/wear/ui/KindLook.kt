package cx.lpm.mobile.wear.ui

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.ui.graphics.Color
import cx.lpm.mobile.core.watch.WatchKind
import cx.lpm.mobile.wear.R

/** How the watch marks what an item waits on: the same name, symbol and color everywhere. */
@get:StringRes
val WatchKind.label: Int
    get() = when (this) {
        WatchKind.Permission -> R.string.wear_kind_permission
        WatchKind.Question -> R.string.wear_kind_question
        WatchKind.Finished -> R.string.wear_kind_finished
    }

@get:DrawableRes
val WatchKind.icon: Int
    get() = when (this) {
        WatchKind.Permission -> R.drawable.ic_back_hand_fill
        WatchKind.Question -> R.drawable.ic_help
        WatchKind.Finished -> R.drawable.ic_check_circle
    }

val WatchKind.color: Color
    get() = when (this) {
        WatchKind.Permission -> WearColors.orange
        WatchKind.Question -> WearColors.question
        WatchKind.Finished -> WearColors.green
    }

/** A plan step's symbol, sent by its SF Symbol name as iOS's plan sheet draws it. */
@DrawableRes
fun stepIcon(symbol: String): Int = when (symbol) {
    "clock" -> R.drawable.ic_schedule
    "plus.square.on.square" -> R.drawable.ic_library_add
    "sparkle" -> R.drawable.ic_auto_awesome_fill
    "terminal" -> R.drawable.ic_terminal
    "paperplane" -> R.drawable.ic_send
    "play" -> R.drawable.ic_play_arrow_fill
    "stop" -> R.drawable.ic_stop_fill
    "arrow.clockwise" -> R.drawable.ic_refresh
    "questionmark.bubble" -> R.drawable.ic_contact_support
    else -> R.drawable.ic_bolt
}
