package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.feature.commands.R

/** What the list does besides its rows: search, add a server in a group, and read again. */
internal class McpListActions(
    val search: (String) -> Unit,
    val new: (McpGroup) -> Unit,
    val retry: () -> Unit,
    val row: McpRowActions
)

/**
 * The Skills screen's MCP servers (iOS `McpServersScreen`, the desktop's McpServersView
 * and McpServerList): this project's and the global ones Claude Code and Codex start,
 * or why they can't be shown.
 */
@Composable
internal fun McpServersContent(
    state: McpServersUiState,
    actions: McpListActions,
    modifier: Modifier = Modifier
) {
    val list = state.list
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        when {
            list?.unsupported != null -> EmptyState(
                title = stringResource(R.string.mcp_unsupported),
                icon = painterResource(DesignR.drawable.ic_power_settings_new),
                description = list.unsupported.orEmpty()
            )

            list != null -> Servers(list, state, actions)

            state.failure != null -> EmptyState(
                title = stringResource(R.string.mcp_read_failed, state.failure),
                icon = painterResource(DesignR.drawable.ic_warning),
                actions = {
                    CapsuleButton(
                        text = stringResource(R.string.commands_try_again),
                        onClick = actions.retry,
                        prominent = true,
                        textStyle = LpmTheme.typography.headline
                    )
                }
            )

            else -> ActivityIndicator()
        }
    }
}

@Composable
private fun Servers(list: McpServerList, state: McpServersUiState, actions: McpListActions) {
    val groups = McpGroup.entries.filter { it == McpGroup.Global || list.hasProject }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(top = 8.dp, bottom = 24.dp)
    ) {
        item(key = "search") {
            SearchField(
                query = state.query,
                onQueryChange = actions.search,
                placeholder = stringResource(R.string.mcp_search),
                modifier = Modifier.padding(horizontal = ListDefaults.Margin)
            )
        }
        item(key = "header") {
            Text(
                text = stringResource(R.string.mcp_header_line),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.padding(
                    start = ListDefaults.Margin + ListDefaults.RowPadding,
                    end = ListDefaults.Margin + ListDefaults.RowPadding,
                    top = 16.dp,
                    bottom = 8.dp
                )
            )
        }
        if (list.errors.isNotEmpty()) {
            item(key = "errors") { Errors(list.errors) }
        }
        groups.forEach { group -> group(group, list, state, actions) }
        if (list.servers.isEmpty() && state.query.isEmpty()) {
            item(key = "empty") {
                EmptyState(
                    title = stringResource(R.string.mcp_empty_title),
                    icon = painterResource(DesignR.drawable.ic_power_settings_new),
                    description = stringResource(R.string.mcp_empty_body),
                    modifier = Modifier.padding(top = 24.dp)
                )
            }
        }
    }
}

private fun LazyListScope.group(
    group: McpGroup,
    list: McpServerList,
    state: McpServersUiState,
    actions: McpListActions
) {
    val rows = list.rows(group).filter { it.matches(state.query) }
    item(key = "group:${group.wire}") {
        ListSection(
            headerContent = {
                GroupHeader(group, rows.size, state.projectLabel) { actions.new(group) }
            }
        ) {
            rows.forEach { row ->
                McpServerRowView(
                    row = row,
                    hasProject = list.hasProject,
                    flipped = state.flipping[row.key],
                    actions = actions.row
                )
            }
            if (rows.isEmpty()) {
                ListRow {
                    Text(
                        text = stringResource(if (state.query.isEmpty()) NoServers else NoneMatch),
                        style = LpmTheme.typography.subheadline,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
        }
    }
}

@Composable
private fun GroupHeader(group: McpGroup, count: Int, projectLabel: String, onNew: () -> Unit) {
    val colors = LpmTheme.colors
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(if (group == McpGroup.Project) FolderIcon else GlobeIcon),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(20.dp)
        )
        Text(
            text = groupTitle(group),
            style = LpmTheme.typography.headline,
            color = colors.secondaryLabel,
            modifier = Modifier.weight(1f)
        )
        Text(
            text = count.toString(),
            style = LpmTheme.typography.headline.copy(fontFeatureSettings = "tnum"),
            color = colors.secondaryLabel
        )
        PlainIconButton(
            icon = painterResource(DesignR.drawable.ic_add),
            contentDescription = if (group == McpGroup.Project) {
                stringResource(R.string.mcp_new_in_project, projectLabel)
            } else {
                stringResource(R.string.mcp_new_in_global)
            },
            onClick = onNew,
            tint = colors.tint
        )
    }
}

/** The files the Mac couldn't read, in amber. */
@Composable
private fun Errors(errors: List<String>) {
    val orange = LpmTheme.colors.orange
    Column(
        Modifier
            .padding(horizontal = ListDefaults.Margin)
            .padding(bottom = 12.dp)
    ) {
        errors.forEach { error ->
            Text(
                text = error,
                style = LpmTheme.typography.footnote,
                color = orange,
                modifier = Modifier
                    .padding(bottom = 6.dp)
                    .fillMaxWidth()
                    .background(orange.copy(alpha = 0.1f), ListDefaults.CardShape)
                    .padding(horizontal = ListDefaults.RowPadding, vertical = 10.dp)
            )
        }
        Spacer(Modifier.height(4.dp))
    }
}

private val NoServers = R.string.mcp_no_servers
private val NoneMatch = R.string.mcp_none_match
private val FolderIcon = DesignR.drawable.ic_folder
private val GlobeIcon = DesignR.drawable.ic_public
