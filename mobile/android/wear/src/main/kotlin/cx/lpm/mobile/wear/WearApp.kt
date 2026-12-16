package cx.lpm.mobile.wear

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.navigation3.rememberSwipeDismissableSceneStrategy
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.wear.answer.AnswerRoute
import cx.lpm.mobile.wear.needsyou.NeedsYouRoute
import cx.lpm.mobile.wear.talk.TalkPickScreen
import cx.lpm.mobile.wear.talk.TalkRoute
import cx.lpm.mobile.wear.working.WorkingRoute
import cx.lpm.mobile.wear.written.WrittenAnswerRoute

/**
 * lpm Link on the watch: the Needs you list, the agents at work, an item's answer,
 * written answers, and Talk, each swiped away to go back (iOS `LpmWatchApp`).
 */
@Composable
fun WearApp(modifier: Modifier = Modifier) {
    val backStack = rememberNavBackStack(NeedsYouKey)
    var picked by remember { mutableStateOf<WatchOption?>(null) }

    fun back() {
        if (backStack.size > 1) backStack.removeAt(backStack.lastIndex)
    }

    fun toList() {
        while (backStack.size > 1) backStack.removeAt(backStack.lastIndex)
    }

    MaterialTheme {
        AppScaffold(modifier) {
            NavDisplay(
                backStack = backStack,
                onBack = ::back,
                sceneStrategies = listOf(rememberSwipeDismissableSceneStrategy<NavKey>()),
                entryDecorators = listOf(
                    rememberSaveableStateHolderNavEntryDecorator(),
                    rememberViewModelStoreNavEntryDecorator()
                ),
                entryProvider = entryProvider {
                    entry<NeedsYouKey> {
                        NeedsYouRoute(
                            onOpen = { backStack.add(AnswerKey(it)) },
                            onWorking = { backStack.add(WorkingKey) },
                            onTalk = { backStack.add(TalkKey) }
                        )
                    }
                    entry<WorkingKey> { WorkingRoute() }
                    entry<AnswerKey> { key ->
                        AnswerRoute(
                            item = key.item,
                            onWrite = { backStack.add(WrittenKey(key.item, it)) },
                            onDone = ::toList
                        )
                    }
                    entry<WrittenKey> { key ->
                        WrittenAnswerRoute(key.item, key.button, onDone = ::toList)
                    }
                    entry<TalkKey> {
                        TalkRoute(
                            picked = picked,
                            onPick = { backStack.add(TalkPickKey(it)) },
                            onClearPick = { picked = null },
                            onDone = ::toList
                        )
                    }
                    entry<TalkPickKey> { key ->
                        TalkPickScreen(key.pick, onPick = {
                            picked = it
                            back()
                        })
                    }
                }
            )
        }
    }
}
