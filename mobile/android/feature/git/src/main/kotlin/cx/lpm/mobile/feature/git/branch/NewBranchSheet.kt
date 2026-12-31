package cx.lpm.mobile.feature.git.branch

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.RepoIssue
import cx.lpm.mobile.core.navigation.SheetStack
import cx.lpm.mobile.core.navigation.rememberSheetNavigator
import cx.lpm.mobile.feature.git.R
import cx.lpm.mobile.feature.git.ui.BarSpinner
import cx.lpm.mobile.feature.git.ui.SheetBar

private enum class NewBranchPage { Form, Issues }

/** What the New Branch sheet's form does. */
internal class NewBranchActions(
    val cancel: () -> Unit = {},
    val setName: (String) -> Unit = {},
    val openIssues: () -> Unit = {},
    val clearIssue: () -> Unit = {},
    val create: () -> Unit = {}
)

/**
 * The desktop's New Branch dialog (iOS `NewBranchSheet`): a name, typed or taken from the
 * open issue the branch is for, which its pull request then closes. The Mac creates it off
 * what's checked out. [issues] is the page to pick the issue on.
 */
@Composable
internal fun NewBranchSheet(
    state: GitBranchUiState,
    onCreate: (name: String, issue: Int?) -> Unit,
    onDismissError: () -> Unit,
    onDismiss: () -> Unit,
    issues: @Composable (onPick: (RepoIssue) -> Unit, onBack: () -> Unit) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var issue by remember { mutableStateOf<RepoIssue?>(null) }
    val sheet = rememberModalSheetState()
    val pages = rememberSheetNavigator(NewBranchPage.Form)
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetStack(pages) { page ->
            when (page) {
                NewBranchPage.Form -> NewBranchForm(
                    name = name,
                    issue = issue,
                    creating = state.creating,
                    from = state.current,
                    uncommitted = state.uncommitted,
                    canPickIssue = state.canBranchFromIssue,
                    actions = NewBranchActions(
                        cancel = { sheet.dismiss(onDismiss) },
                        setName = { name = it },
                        openIssues = { pages.push(NewBranchPage.Issues) },
                        clearIssue = {
                            if (name == issue?.branch) name = ""
                            issue = null
                        },
                        create = { onCreate(name.trim(), issue?.number) }
                    )
                )

                NewBranchPage.Issues -> issues(
                    { chosen ->
                        issue = chosen
                        name = chosen.branch
                        pages.back()
                    },
                    pages::back
                )
            }
        }
    }
    state.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.git_branch_new_failed),
            message = error,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = onDismissError
        )
    }
}

@Composable
internal fun NewBranchForm(
    name: String,
    issue: RepoIssue?,
    creating: Boolean,
    canPickIssue: Boolean,
    modifier: Modifier = Modifier,
    /** The branch that's checked out, which the new one starts from. */
    from: String = "",
    uncommitted: Int = 0,
    actions: NewBranchActions = NewBranchActions()
) {
    val focus = LocalFocusManager.current
    val field = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (name.isEmpty()) field.requestFocus() }
    Column(modifier.fillMaxSize()) {
        SheetBar(
            title = stringResource(R.string.git_branch_new_title),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = actions.cancel
                )
            },
            trailing = {
                if (creating) {
                    BarSpinner()
                } else {
                    GlassCapsuleButton(
                        text = stringResource(R.string.git_branch_create),
                        onClick = actions.create,
                        enabled = name.isNotBlank(),
                        textStyle = LpmTheme.typography.headline
                    )
                }
            }
        )
        Column(
            Modifier
                .weight(1f)
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding, bottom = 24.dp)
        ) {
            ListSection(footer = newBranchNote(from, uncommitted)) {
                TextFieldRow(
                    value = name,
                    onValueChange = actions.setName,
                    placeholder = stringResource(R.string.git_branch_new_placeholder),
                    fieldModifier = Modifier.focusRequester(field),
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(onDone = { focus.clearFocus() })
                )
            }
            if (canPickIssue) IssueSection(issue, actions)
        }
    }
}

/** What the branch starts from, and what comes along onto it (iOS `newBranchNote`). */
@Composable
private fun newBranchNote(from: String, uncommitted: Int): String {
    val branch = from.ifEmpty { stringResource(R.string.git_branch_new_from_head) }
    val start = stringResource(R.string.git_branch_new_from, branch)
    if (uncommitted < 1) return start
    val along = pluralStringResource(R.plurals.git_branch_new_along, uncommitted, uncommitted)
    return "$start $along"
}

@Composable
private fun IssueSection(issue: RepoIssue?, actions: NewBranchActions) {
    ListSection(
        footer = issue?.let {
            stringResource(R.string.git_branch_closes_issue, it.number)
        }
    ) {
        if (issue == null) {
            FromIssueRow(actions.openIssues)
        } else {
            PickedIssueRow(issue, actions.clearIssue)
        }
    }
}

@Composable
private fun FromIssueRow(onClick: () -> Unit) {
    ListRow(
        onClick = onClick,
        leadingSlot = ListLeadingSlot(width = 22.dp, spacing = 12.dp),
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_adjust),
                contentDescription = null,
                tint = LpmTheme.colors.tint,
                modifier = Modifier.size(22.dp)
            )
        },
        trailing = { DisclosureChevron() }
    ) {
        Text(
            text = stringResource(R.string.git_branch_from_issue),
            style = LpmTheme.typography.body,
            modifier = Modifier.weight(1f)
        )
    }
}

/** "#45 Ship to several addresses" and the way back to a branch for no issue. */
@Composable
private fun PickedIssueRow(issue: RepoIssue, onClear: () -> Unit) {
    val colors = LpmTheme.colors
    ListRow(
        trailing = {
            PlainIconButton(
                icon = painterResource(DesignR.drawable.ic_cancel_fill),
                contentDescription = stringResource(R.string.git_branch_clear_issue),
                onClick = onClear,
                tint = colors.secondaryLabel
            )
        }
    ) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.Top) {
            Text(
                text = "#${issue.number}",
                style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel,
                modifier = Modifier.alignByBaseline()
            )
            Text(
                text = issue.title,
                style = LpmTheme.typography.body,
                color = colors.label,
                maxLines = 3,
                modifier = Modifier.padding(start = 10.dp).alignByBaseline()
            )
        }
    }
}
