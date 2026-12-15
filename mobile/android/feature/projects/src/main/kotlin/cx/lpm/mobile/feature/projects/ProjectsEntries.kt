package cx.lpm.mobile.feature.projects

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.CatchUpKey
import cx.lpm.mobile.core.navigation.FilePreviewKey
import cx.lpm.mobile.core.navigation.MessagesKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.ProjectsKey
import cx.lpm.mobile.core.navigation.ProjectsListPane
import cx.lpm.mobile.core.navigation.ReplyKey
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.feature.projects.detail.ProjectDetailRoute
import cx.lpm.mobile.feature.projects.list.ProjectsRoute
import cx.lpm.mobile.feature.projects.prreview.prReviewEntries
import cx.lpm.mobile.feature.projects.replies.MessagesRoute
import cx.lpm.mobile.feature.projects.replies.ReplyRoute
import cx.lpm.mobile.feature.projects.visit.MachineVisitRoute

/**
 * The projects list (the root once a Mac is saved) and each project's screen — a
 * machine's project in a visit session of its own — with Messages and a reply.
 */
fun EntryProviderScope<NavKey>.projectsEntries(
    navigator: Navigator,
    slots: ProjectsSlots = ProjectsSlots()
) {
    entry<ProjectsKey>(metadata = ProjectsListPane.metadata) {
        ProjectsRoute(onNavigate = navigator::openFromList, slots = slots)
    }
    entry<ProjectKey> { key ->
        if (key.session is SessionKey.Visit) {
            MachineVisitRoute(
                key = key,
                onNavigate = navigator::navigate,
                onBack = navigator::back,
                slots = slots
            )
        } else {
            ProjectDetailRoute(
                key = key,
                onNavigate = navigator::navigate,
                onBack = navigator::back,
                slots = slots
            )
        }
    }
    prReviewEntries(navigator)
    entry<MessagesKey> { key ->
        MessagesRoute(
            key = key,
            onBack = navigator::back,
            onOpen = { navigator.navigate(ReplyKey(it.project, it.terminal, key.session)) },
            onCatchUp = { navigator.navigate(CatchUpKey(key.session)) }
        )
    }
    entry<ReplyKey> { key ->
        ReplyRoute(
            key = key,
            onBack = navigator::back,
            onOpenTab = { navigator.navigate(TerminalKey(it.project, it.terminal, key.session)) },
            onOpenFile = { path ->
                navigator.navigate(FilePreviewKey(key.project, listOf(path), session = key.session))
            },
            slots = slots
        )
    }
}
