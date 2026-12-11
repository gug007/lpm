package cx.lpm.mobile.feature.speech

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.navigation.CatchUpKey
import cx.lpm.mobile.core.navigation.Navigator
import cx.lpm.mobile.core.navigation.SheetPresentation
import cx.lpm.mobile.feature.speech.catchup.CatchUpRoute

/** Catch up's sheet, over Messages. */
fun EntryProviderScope<NavKey>.speechEntries(navigator: Navigator) {
    entry<CatchUpKey>(metadata = SheetPresentation.plainMetadata) { key ->
        CatchUpRoute(
            key = key,
            onDismiss = { if (navigator.current == key) navigator.back() }
        )
    }
}
