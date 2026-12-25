package cx.lpm.mobile

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.NavMetadataKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.get
import androidx.navigation3.runtime.metadata
import androidx.navigation3.runtime.rememberDecoratedNavEntries
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.scene.Scene
import androidx.navigation3.ui.NavDisplay
import androidx.navigation3.ui.defaultPopTransitionSpec
import androidx.navigation3.ui.defaultTransitionSpec
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.designsystem.component.LocalSidebarToggle
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTabBarDefaults
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.HomeTab
import cx.lpm.mobile.core.navigation.LocalOpenProject
import cx.lpm.mobile.core.navigation.LocalPullRequestSheet
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.OwnsBottomEdge
import cx.lpm.mobile.core.navigation.PlainGround
import cx.lpm.mobile.core.navigation.SheetPresentation

/** The tab a screen is in: between two of them there's only a quick fade. */
private object TabOf : NavMetadataKey<HomeTab>

/**
 * The app once a Mac is saved: Projects, Automations and To-dos, each with a back stack
 * of its own over the projects'. A phone has them in the bottom bar, which floats over the
 * end of the screens and makes way for those that own the bottom edge; two panes lead to
 * them from the projects list instead.
 */
@Composable
internal fun HomeStack(
    session: MacSession,
    mac: String?,
    modifier: Modifier = Modifier,
    overlay: @Composable (Navigator) -> Unit = {},
    entries: EntryProviderScope<NavKey>.(Navigator) -> Unit
) {
    val stacks = HomeTab.entries.associateWith { rememberNavBackStack(it.root) }
    val tab = rememberSaveable { mutableStateOf(HomeTab.Projects) }
    val navigator = remember { Navigator(stacks, tab) }
    val counts = rememberHomeCounts(session)
    val sidebar = rememberSidebarToggle(session.preferences).takeIf { hasRoomForTwoPanes() }
    val twoPanes = sidebar != null
    val sheets = remember { SheetSceneStrategy<NavKey>() }
    val panes = remember(twoPanes) { ProjectsPaneStrategy<NavKey>(twoPanes) }
    val provider = entryProvider(fallback = { unportedEntry(it, navigator) }) { entries(navigator) }
    SideEffect {
        navigator.besideList = twoPanes
        navigator.isSheet = { provider(it).metadata[SheetPresentation] == true }
    }
    KeepTabsToTheirMac(mac, navigator)
    LaunchedEffect(counts.tabs) {
        if (navigator.tab !in counts.tabs) navigator.select(HomeTab.Projects)
    }
    val system = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val room by rememberUpdatedState(if (twoPanes) 0.dp else LpmTabBarDefaults.Room + system)
    val decorated = HomeTab.entries.associateWith {
        tabEntries(it, mac, navigator, { room }, provider)
    }
    val shown = decorated.getValue(HomeTab.Projects) +
        if (navigator.tab == HomeTab.Projects) {
            emptyList()
        } else {
            decorated.getValue(navigator.tab)
        }
    val open = navigator.openProject?.project
        .takeIf { twoPanes && navigator.tab == HomeTab.Projects }
    val screen = shown.last { it.metadata[SheetPresentation] != true }
    val pullRequest = navigator.stack(navigator.tab).filterIsInstance<GitPullRequestKey>()
    CompositionLocalProvider(
        LocalOpenProject provides open,
        LocalPullRequestSheet provides pullRequest.lastOrNull(),
        LocalSidebarToggle provides sidebar
    ) {
        Box(modifier.background(LpmTheme.colors.systemGroupedBackground)) {
            NavDisplay(
                entries = shown,
                sceneStrategies = listOf(sheets, panes),
                transitionSpec = { tabFade() ?: defaultTransitionSpec<NavKey>()() },
                popTransitionSpec = { tabFade() ?: defaultPopTransitionSpec<NavKey>()() },
                onBack = navigator::back
            )
            AnimatedVisibility(
                visible = !twoPanes && screen.metadata[OwnsBottomEdge] != true,
                modifier = Modifier.align(Alignment.BottomCenter),
                enter = fadeIn(tween(BAR_MS)) + slideInVertically(tween(BAR_MS)) { it },
                exit = fadeOut(tween(BAR_MS)) + slideOutVertically(tween(BAR_MS)) { it }
            ) {
                HomeTabBar(counts.tabs, navigator, screen.ground())
            }
        }
    }
    overlay(navigator)
}

/** Automations and To-dos belong to the Mac: another one starts them afresh. */
@Composable
private fun KeepTabsToTheirMac(mac: String?, navigator: Navigator) {
    var last by rememberSaveable { mutableStateOf(mac) }
    LaunchedEffect(mac) {
        if (mac == last) return@LaunchedEffect
        last = mac
        navigator.startAfresh(HomeTab.Automations)
        navigator.startAfresh(HomeTab.Todos)
    }
}

/**
 * [tab]'s screens, with their state kept while another tab is up. The same screen can be
 * open in two tabs, and another Mac's tab is not this one's, so each goes by its own name.
 */
@Composable
private fun tabEntries(
    tab: HomeTab,
    mac: String?,
    navigator: Navigator,
    room: () -> Dp,
    provider: (NavKey) -> NavEntry<NavKey>
): List<NavEntry<NavKey>> {
    val stack = navigator.stack(tab)
    val entries = remember(stack.toList(), mac) {
        stack.map { key ->
            val entry = provider(key)
            NavEntry(
                key = key,
                contentKey = if (tab == HomeTab.Projects) {
                    entry.contentKey
                } else {
                    "$tab/$mac/${entry.contentKey}"
                },
                metadata = entry.metadata + metadata { put(TabOf, tab) }
            ) { AboveTabBar(entry, room) }
        }
    }
    return rememberDecoratedNavEntries(
        entries,
        listOf(
            rememberSaveableStateHolderNavEntryDecorator(),
            rememberViewModelStoreNavEntryDecorator()
        )
    )
}

@Composable
private fun AboveTabBar(entry: NavEntry<NavKey>, room: () -> Dp) {
    if (entry.metadata[SheetPresentation] == true || entry.metadata[OwnsBottomEdge] == true) {
        return entry.Content()
    }
    val taken = PaddingValues(bottom = room())
    Box(
        Modifier
            .background(entry.ground())
            .padding(taken)
            .consumeWindowInsets(taken),
        propagateMinConstraints = true
    ) {
        CompositionLocalProvider(LocalTabBarRoom provides room()) { entry.Content() }
    }
}

@Composable
private fun NavEntry<NavKey>.ground(): Color = if (metadata[PlainGround] == true) {
    LpmTheme.colors.systemBackground
} else {
    LpmTheme.colors.systemGroupedBackground
}

private fun AnimatedContentTransitionScope<Scene<NavKey>>.tabFade(): ContentTransform? {
    val from = initialState.entries.last().metadata[TabOf]
    val to = targetState.entries.last().metadata[TabOf]
    return if (from == to) null else fadeIn(tween(BAR_MS)) togetherWith fadeOut(tween(BAR_MS))
}

private const val BAR_MS = 200
