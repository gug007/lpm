package cx.lpm.mobile.feature.git.branch

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.feature.git.R

/** No branch has [query] in its name (iOS `ContentUnavailableView.search`). */
@Composable
internal fun NoBranchFound(query: String, modifier: Modifier = Modifier) {
    Box(modifier, contentAlignment = Alignment.Center) {
        EmptyState(
            title = stringResource(R.string.issues_no_results, query.trim()),
            icon = painterResource(DesignR.drawable.ic_search),
            description = stringResource(R.string.issues_no_results_description)
        )
    }
}
