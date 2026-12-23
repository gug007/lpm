package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import cx.lpm.mobile.core.data.projects.MergedCopiesStore
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R
import kotlinx.coroutines.delay

/**
 * At the end of the projects list once copies have landed (iOS `MergedOfferSection`):
 * remove them together, or stop being asked about them.
 */
@Composable
fun MergedOfferCard(
    offer: MergedOffer,
    onRemove: () -> Unit,
    onNotNow: () -> Unit,
    modifier: Modifier = Modifier
) {
    val total = offer.copies.size
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = ListDefaults.RowPadding, vertical = 15.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = offer.original?.let {
                pluralStringResource(R.plurals.merged_offer_of, total, total, it)
            } ?: pluralStringResource(R.plurals.merged_offer, total, total),
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.label
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CapsuleButton(
                text = pluralStringResource(R.plurals.merged_remove, total, total),
                onClick = onRemove,
                prominent = true
            )
            CapsuleButton(stringResource(R.string.merged_not_now), onClick = onNotNow)
        }
    }
}

/** Asks which copies have merged while the list is on screen and the Mac is there. */
@Composable
internal fun MergedCopiesWatch(ready: Boolean, ask: () -> Unit) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val latest by rememberUpdatedState(ask)
    LaunchedEffect(lifecycle, ready) {
        if (!ready) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                latest()
                delay(MergedCopiesStore.EVERY_MS)
            }
        }
    }
}
