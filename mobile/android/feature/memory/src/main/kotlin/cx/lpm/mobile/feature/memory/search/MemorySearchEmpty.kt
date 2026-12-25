package cx.lpm.mobile.feature.memory.search

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.memory.R

/**
 * What a search over memory sessions says when it lists nothing: [searching] while the
 * Mac's answer is due, or why it failed.
 */
@Composable
internal fun MemorySearchEmpty(
    query: String,
    searching: Boolean,
    error: String?,
    modifier: Modifier = Modifier
) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        when {
            searching -> ActivityIndicator()

            error != null -> EmptyState(
                title = stringResource(R.string.memory_search_failed),
                icon = painterResource(DesignR.drawable.ic_warning),
                description = error
            )

            else -> EmptyState(
                title = stringResource(R.string.memory_search_none),
                icon = painterResource(DesignR.drawable.ic_search),
                description = stringResource(
                    R.string.memory_search_none_description,
                    query.trimmingWhitespace()
                )
            )
        }
    }
}
