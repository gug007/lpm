package cx.lpm.mobile.feature.git

import cx.lpm.mobile.core.data.git.GitAutoStore
import cx.lpm.mobile.core.data.git.GitChecksStore
import cx.lpm.mobile.core.data.git.GitExtrasStore
import cx.lpm.mobile.core.data.git.GitStore
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.testing.TestSession
import cx.lpm.mobile.feature.git.data.DiffGapsStore
import cx.lpm.mobile.feature.git.data.ReviewCommentsStore
import cx.lpm.mobile.feature.git.data.ReviewDraftsStore
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope

/** The review's stores: Git's own, its extras and CI, and the drafts this module keeps alongside them. */
val ReviewStores: Set<SessionStore.Factory> =
    setOf(
        SessionStore.Factory(::GitStore),
        SessionStore.Factory(::ReviewDraftsStore),
        SessionStore.Factory(::ReviewCommentsStore),
        SessionStore.Factory(::DiffGapsStore),
        SessionStore.Factory(::GitExtrasStore),
        SessionStore.Factory(::GitChecksStore),
        SessionStore.Factory(::MergedCopiesStore)
    )

/** A session in Demo Mode, where `storefront` has four uncommitted changes. */
fun TestScope.demoSession(): TestSession = TestSession(
    this,
    ReviewStores + SessionStore.Factory(::GitAutoStore)
).apply {
    enterDemo()
    settle()
}

/** Let the demo Mac answer everything sent so far. */
@OptIn(ExperimentalCoroutinesApi::class)
fun TestSession.settle(millis: Long = 1_000) {
    scheduler.advanceTimeBy(millis)
    scheduler.runCurrent()
}
