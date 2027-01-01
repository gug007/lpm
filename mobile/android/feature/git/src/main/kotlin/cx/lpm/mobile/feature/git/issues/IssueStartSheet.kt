package cx.lpm.mobile.feature.git.issues

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.core.model.GitBranch
import cx.lpm.mobile.core.model.IssueStartPlace
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.feature.git.R

/** What the sheet's rows and buttons do. */
@Immutable
class IssueStartActions(
    val cancel: () -> Unit = {},
    val start: () -> Unit = {},
    val pickAgent: (String) -> Unit = {},
    val chooseModel: (String) -> Unit = {},
    val chooseEffort: (String) -> Unit = {},
    val setPlace: (IssueStartPlace) -> Unit = {},
    val setClosesIssue: (Boolean) -> Unit = {},
    val openStartFrom: () -> Unit = {},
    val startFrom: (GitBranch) -> Unit = {},
    val setPrompt: (String) -> Unit = {}
)

/**
 * "Start on #431" (iOS `IssueStartSheet`): the issue, the agent with its model and
 * effort, where it works, and its first prompt, with Start at the bottom.
 */
@Composable
fun IssueStartForm(
    issue: RepoIssue,
    state: IssueStartUiState,
    modifier: Modifier = Modifier,
    actions: IssueStartActions = IssueStartActions()
) {
    val form = state.form
    Column(modifier.fillMaxSize()) {
        LpmTopBar(
            title = stringResource(R.string.issue_start_title, issue.number),
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = actions.cancel,
                    enabled = !form.starting
                )
            }
        )
        Column(
            Modifier
                .weight(1f)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            ListSection { IssueCard(issue) }
            AgentSection(state, actions)
            PlaceSection(issue, state, actions)
            PromptSection(state, actions)
            form.startError?.let {
                ListSection {
                    Text(
                        text = it,
                        style = LpmTheme.typography.body,
                        color = LpmTheme.colors.red,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }
        }
        ProminentButton(
            text = stringResource(
                if (form.starting) R.string.issue_start_starting else R.string.issue_start_start
            ),
            onClick = actions.start,
            icon = painterResource(DesignR.drawable.ic_play_arrow_fill),
            busy = form.starting,
            enabled = state.canStart,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 10.dp)
        )
    }
}

@Composable
private fun IssueCard(issue: RepoIssue) {
    val byline = issueByline(issue)
    Column(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_adjust),
                contentDescription = null,
                tint = LpmTheme.colors.green,
                modifier = Modifier.size(20.dp)
            )
            Text(issue.title, style = LpmTheme.typography.headline)
        }
        if (byline.isNotEmpty()) {
            Text(
                text = byline,
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun AgentSection(state: IssueStartUiState, actions: IssueStartActions) {
    ListSection(header = stringResource(R.string.issue_start_agent_section)) {
        val agents = state.agents
        when {
            agents == null -> ActivityIndicator(Modifier.padding(16.dp))

            agents.isEmpty() -> Text(
                text = stringResource(R.string.issue_start_no_agents, state.macLabel),
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.padding(16.dp)
            )

            else -> AgentPickers(agents, state, actions)
        }
    }
}

@Composable
private fun AgentPickers(
    agents: List<AgentOption>,
    state: IssueStartUiState,
    actions: IssueStartActions
) {
    PickerRow(
        title = stringResource(R.string.issue_start_agent),
        options = agents.map { it.id },
        selected = state.form.pick.agent,
        onSelect = actions.pickAgent,
        optionLabel = { id -> agents.firstOrNull { it.id == id }?.label ?: id }
    )
    val agent = state.agent
    if (agent != null && agent.models.isNotEmpty()) {
        PickerRow(
            title = stringResource(R.string.issue_start_model),
            options = agent.models,
            selected = state.model ?: agent.models.first(),
            onSelect = { actions.chooseModel(it.value) },
            optionLabel = { it.label }
        )
    }
    val efforts = state.model?.efforts.orEmpty()
    if (efforts.size > 1) {
        PickerRow(
            title = stringResource(R.string.issue_start_effort),
            options = efforts,
            selected = efforts.firstOrNull {
                it.value == state.form.pick.effort
            } ?: efforts.first(),
            onSelect = { actions.chooseEffort(it.value) },
            optionLabel = { it.label }
        )
    }
}

@Composable
private fun PlaceSection(issue: RepoIssue, state: IssueStartUiState, actions: IssueStartActions) {
    val worktree = stringResource(R.string.issue_start_worktree)
    val here = stringResource(R.string.issue_start_here)
    val line = state.start?.takeIf { state.picksStart }?.line(state.form.from)
    ListSection(
        footerContent = line?.let { { StartLineFooter(it, actions.startFrom) } }
    ) {
        PickerRow(
            title = stringResource(R.string.issue_start_where),
            options = IssueStartPlace.entries,
            selected = state.form.place,
            onSelect = actions.setPlace,
            optionLabel = { if (it == IssueStartPlace.Worktree) worktree else here }
        )
        if (state.form.place == IssueStartPlace.Worktree) {
            if (state.picksStart) StartFromRow(state, actions.openStartFrom)
            if (issue.branch.isNotEmpty()) {
                IssueBranchRow(issue.branch)
            }
            ToggleRow(
                title = stringResource(R.string.issue_start_close, issue.number),
                checked = state.form.closesIssue,
                onCheckedChange = actions.setClosesIssue
            )
        }
    }
}

/** The branch the worktree starts from; nothing to pick from until one is committed to. */
@Composable
private fun StartFromRow(state: IssueStartUiState, onClick: () -> Unit) {
    val enabled = state.start?.choices?.isNotEmpty() == true
    ListRow(
        onClick = onClick,
        enabled = enabled,
        trailing = {
            Spacer(Modifier.width(8.dp))
            DisclosureChevron()
        }
    ) {
        BranchName(
            title = stringResource(R.string.issue_start_from),
            branch = state.form.from?.id ?: state.start?.branch ?: "…",
            enabled = enabled
        )
    }
}

/** The worktree's branch, as `issue_branch::name_for` names it. */
@Composable
private fun IssueBranchRow(branch: String) {
    ListRow { BranchName(stringResource(R.string.issue_start_branch), branch) }
}

/** A row's title, with a branch's name in monospace at the far end. */
@Composable
private fun RowScope.BranchName(title: String, branch: String, enabled: Boolean = true) {
    val colors = LpmTheme.colors
    Text(
        text = title,
        style = LpmTheme.typography.body,
        color = if (enabled) colors.label else colors.tertiaryLabel
    )
    Text(
        text = branch,
        style = LpmTheme.typography.subheadline.copy(fontFamily = FontFamily.Monospace),
        color = if (enabled) colors.secondaryLabel else colors.tertiaryLabel,
        maxLines = 1,
        overflow = TextOverflow.MiddleEllipsis,
        textAlign = TextAlign.End,
        modifier = Modifier
            .weight(1f)
            .padding(start = 16.dp)
    )
}

@Composable
private fun PromptSection(state: IssueStartUiState, actions: IssueStartActions) {
    val form = state.form
    ListSection(
        header = stringResource(R.string.issue_start_prompt),
        footer = form.readError?.let { stringResource(R.string.issue_start_read_failed, it) }
            ?: stringResource(R.string.issue_start_prompt_footer)
    ) {
        if (form.reading) {
            ActivityIndicator(Modifier.padding(16.dp))
        } else {
            TextFieldRow(
                value = form.prompt,
                onValueChange = actions.setPrompt,
                placeholder = stringResource(R.string.issue_start_prompt),
                minLines = 4,
                maxLines = 14
            )
        }
    }
}
