package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey

/** Pushes and pops one root's back stack, like SwiftUI's `NavigationPath`. */
class Navigator(private val backStack: NavBackStack<NavKey>) {
    val current: NavKey? get() = backStack.lastOrNull()

    /** Two panes are showing: what the root list opens goes beside it. */
    var besideList: Boolean = false

    /** Whether a key opens as a sheet over the screen rather than in a pane. */
    var isSheet: (NavKey) -> Boolean = { false }

    /** The project open above the root list, the one beside it in two panes. */
    val openProject: ProjectKey?
        get() = backStack.drop(1).filterIsInstance<ProjectKey>().firstOrNull {
            it.session == SessionKey.Live
        }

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

    fun back() {
        if (backStack.size > 1) backStack.removeAt(backStack.lastIndex)
    }

    /** Pops the first key above the root that matches, and everything above it. */
    fun popFrom(matches: (NavKey) -> Boolean) {
        val index = backStack.indexOfFirst(matches)
        if (index < 1) return
        while (backStack.size > index) backStack.removeAt(backStack.lastIndex)
    }

    /** Replaces everything above the root, e.g. to deep-link from a notification. */
    fun reset(vararg path: NavKey) {
        while (backStack.size > 1) backStack.removeAt(backStack.lastIndex)
        backStack.addAll(path)
    }
}
