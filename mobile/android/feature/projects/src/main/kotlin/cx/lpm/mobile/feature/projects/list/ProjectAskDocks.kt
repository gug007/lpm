package cx.lpm.mobile.feature.projects.list

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import kotlinx.coroutines.launch

/** What a docked question does: the same as from its own row. */
@Immutable
class AskDockActions(
    val follow: suspend (ProjectAsk) -> Unit = {},
    val pick: (AgentDialogRead, AgentDialogOption, adding: AskWords?) -> Unit = { _, _, _ -> },
    val write: (AgentDialogRead, AgentDialogOption, text: String, approve: Boolean) -> Unit =
        { _, _, _, _ -> },
    val form: (AgentDialogRead, AgentFormAction) -> Unit = { _, _ -> },
    val open: (ProjectAsk) -> Unit = {},
    /** Folds the docks to one line, or opens them again, for good. */
    val fold: (Boolean) -> Unit = {}
)

/** A docked question does what its own row in the list would. */
internal fun askDockActions(
    rows: ProjectRowActions,
    machines: MachineActions,
    fold: (Boolean) -> Unit
) = AskDockActions(
    follow = { rows.followDialog(it.project, it.terminal, it.agent.id) },
    pick = rows.pickDialog,
    write = rows.writeDialog,
    form = rows.formDialog,
    open = { ask ->
        if (ask.machine == null) {
            rows.openTerminal(ask.project, ask.terminal)
        } else {
            machines.openTerminal(ask.machine, ask.project.name, ask.terminal)
        }
    },
    fold = fold
)

/** What was past the ends as the keyboard came up, among the asks there were. */
private data class Held(val out: AsksOutOfView, val known: Set<String>)

/**
 * The questions past the ends of the projects list, each docked at its end to answer
 * from there until its own row is back in view: the desktop sidebar's ask docks
 * (SidebarAskDock.tsx). They cover the rows there and take no room from the list. The
 * last [covered] pixels of the list are under the bottom bar.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ProjectAskDocks(
    asks: List<ProjectAsk>,
    folded: Boolean,
    rows: AgentEdgeRows,
    scroll: ScrollState,
    actions: AskDockActions,
    modifier: Modifier = Modifier,
    covered: Int = 0
) {
    if (asks.isEmpty()) return
    val listed by rememberUpdatedState(asks)
    val out by remember(rows, scroll, covered) {
        derivedStateOf {
            rows.asksOutOfView(listed, scroll.value, scroll.viewportSize - covered)
        }
    }
    var current by remember { mutableStateOf<String?>(null) }
    val keyboard = WindowInsets.isImeVisible
    val held = remember(keyboard) {
        if (keyboard) Held(out, asks.mapTo(mutableSetOf()) { it.id }) else null
    }
    val docks = askDocks(
        asks,
        held?.let { out.holding(it.out, it.known) } ?: out,
        current,
        folded
    )
    val scope = rememberCoroutineScope()
    val density = LocalDensity.current
    val ime = WindowInsets.ime.getBottom(density)
    // How far up the display the list ends, which the keyboard covers first.
    var foot by remember { mutableIntStateOf(0) }
    BoxWithConstraints(
        modifier
            .fillMaxSize()
            .onGloballyPositioned {
                foot = it.findRootCoordinates().size.height - it.boundsInRoot().bottom.toInt()
            }
            .padding(bottom = with(density) { (ime - foot).coerceAtLeast(0).toDp() })
    ) {
        val most = askDockMost(maxHeight.value).dp
        for (dock in docks) {
            key(dock.end, dock.ask.id) {
                val shown = remember { MutableTransitionState(false).apply { targetState = true } }
                AnimatedVisibility(
                    visibleState = shown,
                    modifier = Modifier.align(
                        if (dock.end == ListEnd.Above) {
                            Alignment.TopCenter
                        } else {
                            Alignment.BottomCenter
                        }
                    ),
                    enter = fadeIn(tween(DOCK_FADE_MS)),
                    exit = ExitTransition.None
                ) {
                    ProjectDockedAsk(
                        dock = dock,
                        most = most,
                        actions = actions,
                        onShow = {
                            val viewport = scroll.viewportSize - covered
                            rows.middle(dock.ask.row)?.let { middle ->
                                scope.launch {
                                    scroll.animateScrollTo((middle - viewport / 2f).toInt())
                                }
                            }
                        },
                        onNext = { current = dock.next },
                        onUnfold = {
                            current = dock.ask.id
                            actions.fold(false)
                        }
                    )
                }
            }
        }
    }
}

private const val DOCK_FADE_MS = 160
