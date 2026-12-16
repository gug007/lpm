package cx.lpm.mobile.feature.projects.prreview

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.PlainGround
import cx.lpm.mobile.core.navigation.PrConversationKey
import cx.lpm.mobile.core.navigation.PrFilesKey
import cx.lpm.mobile.core.navigation.PrInboxKey
import cx.lpm.mobile.core.navigation.PrReviewKey
import cx.lpm.mobile.core.navigation.PrReviewersKey
import cx.lpm.mobile.core.navigation.SheetPresentation

/**
 * Reviewing pull requests: the ones waiting on you, one opened with its files and
 * discussion, and the Reviewers sheet of the branch's own.
 */
internal fun EntryProviderScope<NavKey>.prReviewEntries(navigator: Navigator) {
    entry<PrInboxKey> { key ->
        PrInboxRoute(key = key, onOpen = navigator::navigate, onBack = navigator::back)
    }
    entry<PrReviewKey> { key ->
        PrReviewRoute(key = key, onOpen = navigator::navigate, onBack = navigator::back)
    }
    entry<PrFilesKey>(metadata = PlainGround.metadata) { key ->
        PrFilesRoute(key = key, onBack = navigator::back)
    }
    entry<PrConversationKey> { key -> PrConversationRoute(key = key, onBack = navigator::back) }
    entry<PrReviewersKey>(metadata = SheetPresentation.metadata) { key ->
        PrReviewersRoute(key = key, onDismiss = { if (navigator.current == key) navigator.back() })
    }
}
