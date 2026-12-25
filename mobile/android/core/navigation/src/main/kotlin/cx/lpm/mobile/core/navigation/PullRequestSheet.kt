package cx.lpm.mobile.core.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import cx.lpm.mobile.core.model.SessionKey

/** The Create Pull Request sheet open on this stack, or null. */
val LocalPullRequestSheet = compositionLocalOf<GitPullRequestKey?> { null }

/**
 * Whether [project]'s Create Pull Request sheet is over this screen: it commits too, so what
 * comes of a commit is said there and not by the screen under it as well.
 */
@Composable
fun coveredByPullRequestSheet(project: String, session: SessionKey): Boolean =
    LocalPullRequestSheet.current == GitPullRequestKey(project, session)
