package cx.lpm.mobile.wear

import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.core.watch.WatchPick
import kotlinx.serialization.Serializable

@Serializable
data object NeedsYouKey : NavKey

@Serializable
data object WorkingKey : NavKey

@Serializable
data class AnswerKey(val item: WatchItem) : NavKey

@Serializable
data class WrittenKey(val item: WatchItem, val button: WatchButton) : NavKey

@Serializable
data object TalkKey : NavKey

@Serializable
data class TalkPickKey(val pick: WatchPick) : NavKey
