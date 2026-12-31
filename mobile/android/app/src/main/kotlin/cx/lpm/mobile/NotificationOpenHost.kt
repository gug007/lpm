package cx.lpm.mobile

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.data.mac.DiskStore
import cx.lpm.mobile.core.data.projects.ProjectOpens
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.push.NotificationOpenTarget
import cx.lpm.mobile.core.data.push.NotificationOpens
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.talk.TalkStore
import cx.lpm.mobile.core.navigation.AutomationKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.HomeTab
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.core.navigation.UsageKey
import cx.lpm.mobile.core.navigation.WeeklyRecapKey
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update

/**
 * Opens a tapped notification's destination (iOS `ContentView.consumePendingOpen`):
 * first the Mac it came from, then — once that Mac's projects are in — the project,
 * its terminal, the automation, the weekly recap, or (the app icon's New Tab) the
 * project with its New Tab sheet up. A project the list doesn't have yet (a copy made
 * while the phone was away) gets a moment to arrive; after that the tap is dropped
 * rather than acted on at some unrelated later moment.
 */
@Composable
internal fun NotificationOpenHost(
    session: MacSession,
    opens: NotificationOpens,
    projectOpens: ProjectOpens,
    navigator: Navigator
) {
    val target by opens.pending.collectAsStateWithLifecycle()
    val state by session.state.collectAsStateWithLifecycle()
    val projectsStore = remember(session) { session.store<ProjectsStore>() }
    val projects by projectsStore.state.collectAsStateWithLifecycle()
    val talkStore = remember(session) { session.store<TalkStore>() }
    val talk by talkStore.state.collectAsStateWithLifecycle()
    val quietReconnect by remember(session) {
        session.link.views.map { it.quietReconnect }.distinctUntilChanged()
    }.collectAsStateWithLifecycle(false)
    var awaited by remember { mutableStateOf<NotificationOpenTarget?>(null) }
    val names = projects.projects.map { it.name }
    // As the Talk button: the live Mac makes plans, and has projects to make them for.
    val talkOffered = talk.offered(names.isNotEmpty(), state.isReady, quietReconnect)
    LaunchedEffect(target, state.activeMacId, projects.projectsLoaded, names, talkOffered) {
        val open = target ?: return@LaunchedEffect
        if (open.serverId != null && state.activeRecord?.serverId != open.serverId) {
            // A Mac this phone no longer has: nothing to open.
            val mac = state.macs.firstOrNull { it.serverId == open.serverId }
                ?: return@LaunchedEffect opens.clear(open)
            navigator.reset()
            session.switchTo(mac)
            return@LaunchedEffect
        }
        // An `lpm generate` or `lpm signin` request, or someone at a shared tab's door,
        // shows itself once the Mac's list arrives.
        if (open.kind == NotificationOpenTarget.Kind.Generate ||
            open.kind == NotificationOpenTarget.Kind.SignIn ||
            open.kind == NotificationOpenTarget.Kind.Share
        ) {
            return@LaunchedEffect opens.clear(open)
        }
        // Keep awake about to let go: the Mac's own connection page, over whatever is open.
        if (open.kind == NotificationOpenTarget.Kind.KeepAwake) {
            session.link.update { it.copy(sheetOpen = true) }
            return@LaunchedEffect opens.clear(open)
        }
        // A full disk: the projects list, with the sheet that frees space over it.
        if (open.kind == NotificationOpenTarget.Kind.Disk) {
            navigator.reset()
            open.diskNotice?.let { session.store<DiskStore>().openTapped(it) }
            return@LaunchedEffect opens.clear(open)
        }
        // Talk, from a Quick Settings tile: its sheet, once the Mac can make plans.
        if (open.kind == NotificationOpenTarget.Kind.Talk) {
            if (!talkOffered) return@LaunchedEffect run { awaited = open }
            navigator.reset()
            talkStore.begin()
            return@LaunchedEffect opens.clear(open)
        }
        if (!projects.projectsLoaded) return@LaunchedEffect
        val known = open.project in names
        val item = open.itemId
        when (open.kind) {
            NotificationOpenTarget.Kind.Project -> {
                if (!known) return@LaunchedEffect run { awaited = open }
                navigator.reset(ProjectKey(open.project))
            }

            NotificationOpenTarget.Kind.Terminal -> {
                if (!known || item == null) return@LaunchedEffect run { awaited = open }
                navigator.reset(ProjectKey(open.project), TerminalKey(open.project, item))
            }

            NotificationOpenTarget.Kind.Automation -> {
                if (item == null) return@LaunchedEffect opens.clear(open)
                navigator.reset(AutomationKey(open.project, item), tab = HomeTab.Automations)
            }

            NotificationOpenTarget.Kind.Recap -> navigator.reset(WeeklyRecapKey())

            NotificationOpenTarget.Kind.Usage -> navigator.reset(UsageKey())

            NotificationOpenTarget.Kind.KeepAwake, NotificationOpenTarget.Kind.Disk,
            NotificationOpenTarget.Kind.Generate,
            NotificationOpenTarget.Kind.SignIn, NotificationOpenTarget.Kind.Share,
            NotificationOpenTarget.Kind.Talk -> Unit

            NotificationOpenTarget.Kind.Changes -> {
                if (!known) return@LaunchedEffect run { awaited = open }
                navigator.reset(ProjectKey(open.project), GitReviewKey(open.project))
            }

            NotificationOpenTarget.Kind.NewTab -> {
                if (!known) return@LaunchedEffect run { awaited = open }
                navigator.reset(ProjectKey(open.project))
                projectOpens.openNewTab(open.project)
            }
        }
        opens.clear(open)
    }
    LaunchedEffect(awaited) {
        val open = awaited ?: return@LaunchedEffect
        delay(AWAIT_PROJECT_MS)
        opens.clear(open)
        awaited = null
    }
}

private const val AWAIT_PROJECT_MS = 10_000L
