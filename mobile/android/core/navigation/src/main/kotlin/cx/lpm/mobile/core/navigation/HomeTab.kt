package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavKey

/**
 * The first level's places (iOS `HomeTab`): the bottom bar on a phone, the first rows
 * of the projects list beside two panes. Each keeps its own back stack over [root].
 */
enum class HomeTab(val root: NavKey) {
    Projects(ProjectsKey),
    Automations(AutomationsKey()),
    Todos(TodosKey())
}

/** Whether this key is a tab's own first screen, with nothing under it to go back to. */
val NavKey.isTabRoot: Boolean get() = HomeTab.entries.any { it.root == this }
