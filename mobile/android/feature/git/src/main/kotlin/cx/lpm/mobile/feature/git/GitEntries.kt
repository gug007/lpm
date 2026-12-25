package cx.lpm.mobile.feature.git

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.GitAutoKey
import cx.lpm.mobile.core.navigation.GitBranchKey
import cx.lpm.mobile.core.navigation.GitCommitFileKey
import cx.lpm.mobile.core.navigation.GitCommitKey
import cx.lpm.mobile.core.navigation.GitHistoryKey
import cx.lpm.mobile.core.navigation.GitIssuesKey
import cx.lpm.mobile.core.navigation.GitPullRequestKey
import cx.lpm.mobile.core.navigation.GitReviewKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.OwnsBottomEdge
import cx.lpm.mobile.core.navigation.PlainGround
import cx.lpm.mobile.core.navigation.ProjectKey
import cx.lpm.mobile.core.navigation.SheetPresentation
import cx.lpm.mobile.core.navigation.TerminalKey
import cx.lpm.mobile.feature.git.auto.GitAutoRoute
import cx.lpm.mobile.feature.git.branch.GitBranchRoute
import cx.lpm.mobile.feature.git.history.CommitDetailRoute
import cx.lpm.mobile.feature.git.history.CommitFileDiffRoute
import cx.lpm.mobile.feature.git.history.CommitHistoryRoute
import cx.lpm.mobile.feature.git.issues.RepoIssuesRoute
import cx.lpm.mobile.feature.git.pr.GitPrRoute
import cx.lpm.mobile.feature.git.review.GitReviewRoute

/**
 * Review Changes, History with its commits and their files, the Issues list, and the
 * Switch Branch, Pull Request and Auto Commit sheets. [slots] holds what other features
 * show in them.
 */
fun EntryProviderScope<NavKey>.gitEntries(navigator: Navigator, slots: GitSlots = GitSlots()) {
    entry<GitReviewKey>(metadata = OwnsBottomEdge.metadata) { key ->
        GitReviewRoute(
            key = key,
            onNavigate = navigator::navigate,
            onBack = navigator::back,
            slots = slots
        )
    }
    entry<GitHistoryKey>(metadata = PlainGround.metadata) { key ->
        CommitHistoryRoute(key = key, onNavigate = navigator::navigate, onBack = navigator::back)
    }
    entry<GitCommitKey> { key ->
        CommitDetailRoute(key = key, onNavigate = navigator::navigate, onBack = navigator::back)
    }
    entry<GitCommitFileKey>(metadata = PlainGround.metadata) { key ->
        CommitFileDiffRoute(key = key, onBack = navigator::back)
    }
    entry<GitBranchKey>(metadata = SheetPresentation.metadata) { key ->
        GitBranchRoute(key = key, onDismiss = { navigator.dismiss(key) })
    }
    entry<GitPullRequestKey>(metadata = SheetPresentation.metadata) { key ->
        GitPrRoute(
            key = key,
            onDismiss = { navigator.dismiss(key) },
            slots = slots,
            onNavigate = navigator::navigate,
            onSpawnedTerminal = {
                navigator.dismiss(key)
                navigator.navigate(TerminalKey(key.project, it.id, key.session))
            }
        )
    }
    entry<GitAutoKey>(metadata = SheetPresentation.mediumMetadata) { key ->
        GitAutoRoute(
            key = key,
            onDismiss = { navigator.dismiss(key) },
            createdMerge = { url, offersSwitch ->
                slots.createdMerge(key.session, key.project, url, offersSwitch) {
                    navigator.dismiss(key)
                    navigator.navigate(TerminalKey(key.project, it.id, key.session))
                }
            }
        )
    }
    entry<GitIssuesKey> { key ->
        RepoIssuesRoute(
            key = key,
            onBack = navigator::back,
            onStart = { project ->
                // The live Mac's project opens as a tapped notification's would.
                if (key.session != SessionKey.Live) {
                    navigator.navigate(ProjectKey(project, key.session))
                }
            }
        )
    }
}

/** Close the sheet [key] once, however many of its buttons fire. */
private fun Navigator.dismiss(key: NavKey) {
    if (current == key) back()
}
