package cx.lpm.mobile

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.get
import androidx.navigation3.scene.Scene
import androidx.navigation3.scene.SceneStrategy
import androidx.navigation3.scene.SceneStrategyScope
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.LocalSidebarToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.navigation.ProjectsListPane

// iOS's sidebar column at its ideal width.
private val ListWidth = 360.dp
private const val SWITCH_MS = 180
private const val SLIDE_MS = 280

/**
 * A tablet, an unfolded phone and other wide windows (iOS: regular width and height):
 * room for the projects list beside what it opens. A phone on its side is wide but
 * short, so it keeps one pane and turning it never moves what's open.
 */
@Composable
fun hasRoomForTwoPanes(): Boolean {
    val size = LocalWindowInfo.current.containerSize
    return with(LocalDensity.current) {
        size.width.toDp() >= 600.dp && size.height.toDp() >= 480.dp
    }
}

/**
 * With room for two panes, the projects list stays at the side and the top of the
 * back stack shows beside it (iOS's `ProjectsSplitView`); with nothing open there,
 * a word on what goes there. Sheets still open over both. A hidden list
 * ([LocalSidebarToggle]) slides away, and has the window to itself with nothing open.
 */
class ProjectsPaneStrategy<T : Any>(private val twoPanes: Boolean) : SceneStrategy<T> {
    override fun SceneStrategyScope<T>.calculateScene(entries: List<NavEntry<T>>): Scene<T>? {
        if (!twoPanes) return null
        val list =
            entries.firstOrNull()?.takeIf { it.metadata[ProjectsListPane] == true } ?: return null
        val detail = entries.drop(1).lastOrNull()
        return ProjectsPaneScene(
            key = list.contentKey,
            previousEntries = if (detail == null) emptyList() else entries.dropLast(1),
            list = list,
            detail = detail
        )
    }
}

private data class ProjectsPaneScene<T : Any>(
    override val key: Any,
    override val previousEntries: List<NavEntry<T>>,
    private val list: NavEntry<T>,
    private val detail: NavEntry<T>?
) : Scene<T> {
    override val entries: List<NavEntry<T>> = listOfNotNull(list, detail)

    override val content: @Composable () -> Unit = { ProjectsPanes(list, detail) }
}

@Composable
private fun <T : Any> ProjectsPanes(list: NavEntry<T>, detail: NavEntry<T>?) {
    val sidebar = LocalSidebarToggle.current
    val hidden = sidebar?.hidden == true
    val open = detail != null
    val alone = hidden && !open
    val away = animateFloatAsState(
        targetValue = if (hidden) 1f else 0f,
        animationSpec = if (open) tween(SLIDE_MS) else snap(),
        label = "list-away"
    )
    val listGone by remember { derivedStateOf { away.value == 1f } }
    val listInPlace by remember { derivedStateOf { away.value == 0f } }
    Box(
        Modifier
            .fillMaxSize()
            .clipToBounds()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        if (alone || !listGone) {
            // While the list slides, each bar keeps the button where it was tapped.
            val button = if (hidden && open) sidebar?.copy(hidden = false) else sidebar
            CompositionLocalProvider(LocalSidebarToggle provides button) {
                ListPane(
                    list = list,
                    alone = alone,
                    modifier = Modifier.offset {
                        IntOffset(if (open) -(ListWidth * away.value).roundToPx() else 0, 0)
                    }
                )
            }
        }
        // While the list slides, what's beside it is laid out once, at full width, and moved.
        AnimatedContent(
            targetState = detail,
            modifier = Modifier
                .fillMaxSize()
                .then(
                    if (listInPlace) {
                        Modifier.padding(start = ListWidth)
                    } else {
                        Modifier.offset {
                            IntOffset((ListWidth * (1f - away.value)).roundToPx(), 0)
                        }
                    }
                ),
            contentKey = { it?.contentKey },
            transitionSpec = {
                fadeIn(tween(SWITCH_MS)) togetherWith fadeOut(tween(SWITCH_MS))
            },
            label = "detail-pane"
        ) { entry ->
            val button = if (hidden || !listInPlace) sidebar?.copy(hidden = true) else null
            CompositionLocalProvider(LocalSidebarToggle provides button) {
                when {
                    entry != null -> entry.Content()
                    hidden -> Box(Modifier.fillMaxSize())
                    else -> NoProjectOpen()
                }
            }
        }
    }
}

@Composable
private fun <T : Any> ListPane(list: NavEntry<T>, alone: Boolean, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxHeight()
            .then(if (alone) Modifier.fillMaxWidth() else Modifier.width(ListWidth))
    ) {
        Box(Modifier.weight(1f).fillMaxHeight()) { list.Content() }
        if (!alone) {
            Box(Modifier.width(0.5.dp).fillMaxHeight().background(LpmTheme.colors.separator))
        }
    }
}

@Composable
private fun NoProjectOpen() {
    Box(
        Modifier.fillMaxSize().background(LpmTheme.colors.systemGroupedBackground),
        contentAlignment = Alignment.Center
    ) {
        EmptyState(
            title = stringResource(R.string.panes_no_project),
            icon = painterResource(DesignR.drawable.ic_sidebar),
            description = stringResource(R.string.panes_no_project_detail)
        )
    }
}
