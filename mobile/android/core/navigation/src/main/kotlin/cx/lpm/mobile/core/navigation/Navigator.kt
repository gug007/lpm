package cx.lpm.mobile.core.navigation

import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey

/**
 * Pushes and pops the back stack on screen, like SwiftUI's `NavigationPath`: one for each
 * [HomeTab], each left as deep as it was, or the pairing screen's only one.
 */
class Navigator(
    private val stacks: Map<HomeTab, NavBackStack<NavKey>>,
    tab: MutableState<HomeTab> = mutableStateOf(HomeTab.Projects)
) {
    constructor(backStack: NavBackStack<NavKey>) : this(mapOf(HomeTab.Projects to backStack))

    var tab: HomeTab by tab
        private set

    private val backStack: NavBackStack<NavKey> get() = stack(tab)

    val current: NavKey? get() = backStack.lastOrNull()

    /** Two panes are showing: what the root list opens goes beside it. */
    var besideList: Boolean by mutableStateOf(false)

    /** Whether a key opens as a sheet over the screen rather than in a pane. */
    var isSheet: (NavKey) -> Boolean = { false }

    /** The project open above the root list, the one beside it in two panes. */
    val openProject: ProjectKey?
        get() = stack(HomeTab.Projects).drop(1).filterIsInstance<ProjectKey>().firstOrNull {
            it.session == SessionKey.Live
        }

    fun stack(tab: HomeTab): NavBackStack<NavKey> = stacks.getValue(tab)

    /** A tap in the bottom bar: the tab as it was left, or back to its root when it's up. */
    fun select(tab: HomeTab) {
        if (tab == this.tab) startAfresh(tab) else this.tab = tab
    }

    /** A pick in the list beside two panes: the tab's screen, from its root. */
    fun pick(tab: HomeTab) {
        startAfresh(tab)
        this.tab = tab
    }

    /** Back to [tab]'s root, whether it's on screen or not. */
    fun startAfresh(tab: HomeTab) = stack(tab).clearAboveRoot()

    /**
     * Something the projects list opens: pushed on a phone. In two panes it takes the
     * place of what's beside the list — a tab or a project's changes over their
     * project, any other screen over the project already open there.
     */
    fun openFromList(key: NavKey) {
        if (!besideList || isSheet(key)) return navigate(key)
        when (key) {
            is ProjectKey -> reset(key)
            is TerminalKey -> reset(ProjectKey(key.project, key.session), key)
            is GitReviewKey -> reset(ProjectKey(key.project, key.session), key)
            else -> reset(*listOfNotNull(openProject, key).toTypedArray())
        }
    }

    fun navigate(key: NavKey) {
        backStack.add(key)
    }

    /** Back from another tab's root leads to the projects, as they were left. */
    fun back() {
        if (backStack.size > 1) {
            backStack.removeAt(backStack.lastIndex)
        } else {
            tab = HomeTab.Projects
        }
    }

    /** Pops the first key above a root that matches, and everything above it. */
    fun popFrom(matches: (NavKey) -> Boolean) {
        stacks.values.forEach { stack ->
            val index = stack.indexOfFirst(matches)
            if (index >= 1) while (stack.size > index) stack.removeAt(stack.lastIndex)
        }
    }

    /**
     * Replaces everything above the root of [tab] and shows it, e.g. to deep-link from a
     * notification. A jump from an open terminal closes it rather than leave it under
     * another tab, as on iOS.
     */
    fun reset(vararg path: NavKey, tab: HomeTab = HomeTab.Projects) {
        if (tab != this.tab && current is TerminalKey) startAfresh(this.tab)
        stack(tab).run {
            clearAboveRoot()
            addAll(path)
        }
        this.tab = tab
    }

    private fun NavBackStack<NavKey>.clearAboveRoot() {
        while (size > 1) removeAt(lastIndex)
    }
}
