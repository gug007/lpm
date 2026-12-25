package cx.lpm.mobile.feature.git.issues

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.WorktreeStart
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.branch.BranchRow
import cx.lpm.mobile.feature.git.ui.SheetBar

/**
 * The branches a new worktree can start from (iOS `StartFromList`), pushed from an
 * issue's Start sheet.
 */
@Composable
internal fun StartFromPage(
    start: WorktreeStart,
    from: GitBranch?,
    onPick: (GitBranch?) -> Unit,
    onBack: () -> Unit
) {
    var query by rememberSaveable { mutableStateOf("") }
    val shown = start.choices.filter { it.name.contains(query.trim(), ignoreCase = true) }
    Column(Modifier.fillMaxSize().imePadding()) {
        SheetBar(
            title = stringResource(R.string.issue_start_from),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                    contentDescription = stringResource(R.string.back),
                    onClick = onBack
                )
            }
        )
        SearchField(
            query = query,
            onQueryChange = { query = it },
            placeholder = stringResource(R.string.issue_start_from_search),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
        )
        if (shown.isEmpty()) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                EmptyState(
                    title = stringResource(R.string.issues_no_results, query.trim()),
                    icon = painterResource(DesignR.drawable.ic_search),
                    description = stringResource(R.string.issues_no_results_description)
                )
            }
            return@Column
        }
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            ListSection {
                shown.forEach { branch ->
                    key(branch.id) {
                        BranchRow(
                            branch = branch,
                            current = start.isPicked(branch, from),
                            onClick = { onPick(start.from(branch)) },
                            enabled = true
                        )
                    }
                }
            }
        }
    }
}
