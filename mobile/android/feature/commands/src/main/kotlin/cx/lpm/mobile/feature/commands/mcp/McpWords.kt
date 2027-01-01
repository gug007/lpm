package cx.lpm.mobile.feature.commands.mcp

import android.content.res.Resources
import android.icu.text.ListFormatter
import android.icu.util.ULocale
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpBlock
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpIssueText
import cx.lpm.mobile.core.model.McpProblem
import cx.lpm.mobile.core.model.McpServerList
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.core.model.McpSwitch
import cx.lpm.mobile.core.model.McpTransport
import cx.lpm.mobile.feature.commands.R

// The MCP servers screens' words for what the model says (iOS McpServers.swift and
// McpDraft.swift, the desktop's mcpServers.ts and mcpDraft.ts).

@Composable
internal fun agentLabel(agent: McpAgent): String = stringResource(agentName(agent))

internal fun Resources.agentLabel(agent: McpAgent): String = getString(agentName(agent))

private fun agentName(agent: McpAgent): Int =
    if (agent == McpAgent.Claude) R.string.mcp_agent_claude else R.string.mcp_agent_codex

@Composable
internal fun transportLabel(transport: McpTransport): String = stringResource(
    when (transport) {
        McpTransport.Stdio -> R.string.mcp_transport_stdio
        McpTransport.Http -> R.string.mcp_transport_http
        McpTransport.Sse -> R.string.mcp_transport_sse
    }
)

@Composable
internal fun groupTitle(group: McpGroup): String = when (group) {
    McpGroup.Project -> stringResource(R.string.mcp_this_project)
    McpGroup.Global -> stringResource(R.string.mcp_global)
}

/** "A and B", or "A, B, and C", as iOS's English list format joins them. */
internal fun andList(names: List<String>): String =
    ListFormatter.getInstance(ULocale.US).format(names)

/** What removing [row] asks: a global server leaves every project. */
@Composable
internal fun removeTitle(row: McpServerRow): String = stringResource(
    if (row.group == McpGroup.Global) {
        R.string.mcp_remove_everywhere_title
    } else {
        R.string.mcp_remove_title
    },
    row.name
)

/** What saving does about the server's problem, said before it's saved. */
@Composable
internal fun noteText(draft: McpDraft, list: McpServerList?): String? {
    val problem = draft.problem(list) ?: return null
    return when {
        draft.missingAccounts(list) -> problem.text
        problem.kind == "differs" -> stringResource(R.string.mcp_note_differs, problem.text)
        else -> null
    }
}

/** Why no agent uses a server, for the top of its screen. */
internal fun Resources.blocked(problem: McpProblem, runsCommand: Boolean): String = when {
    problem.kind == "missing" -> problem.text
    problem.kind == "trust" -> getString(R.string.mcp_blocked_trust)
    problem.turnedDown -> getString(R.string.mcp_blocked_turned_down)
    runsCommand -> getString(R.string.mcp_blocked_check_command)
    else -> getString(R.string.mcp_blocked_check_address)
}

/**
 * What a key, token or password written as text says under it; null where a save writes no
 * file.
 */
internal fun Resources.secretNote(draft: McpDraft): String? {
    val files = draft.savedFiles
    if (files.isEmpty()) return null
    if (!draft.inProjectFiles) return getString(R.string.mcp_plain_text, andList(files))
    return getQuantityString(R.plurals.mcp_plain_text_committed, files.size, andList(files))
}

/** The problem chip's label; a kind this app doesn't know shows as itself. */
@Composable
internal fun problemShort(problem: McpProblem): String {
    problem.program?.let { program ->
        val name = program.split('/', '\\').lastOrNull { it.isNotEmpty() } ?: program
        return stringResource(R.string.mcp_problem_not_found, name)
    }
    val id = when (problem.kind) {
        "unreadable" -> R.string.mcp_problem_unreadable
        "approval" -> R.string.mcp_problem_approval
        "trust" -> R.string.mcp_problem_trust
        "differs" -> R.string.mcp_problem_differs
        "accounts" -> R.string.mcp_problem_accounts
        "secret" -> R.string.mcp_problem_secret
        "shadowed" -> R.string.mcp_problem_shadowed
        "twice" -> R.string.mcp_problem_twice
        else -> return problem.kind
    }
    return stringResource(id)
}

@Composable
internal fun switchTitle(switch: McpSwitch): String = stringResource(
    when (switch) {
        McpSwitch.Fixed -> R.string.mcp_switch_fixed
        McpSwitch.NoProject -> R.string.mcp_switch_no_project
        McpSwitch.OnEverywhere -> R.string.mcp_switch_on_everywhere
        McpSwitch.OffEverywhere -> R.string.mcp_switch_off_everywhere
        McpSwitch.OnHere -> R.string.mcp_switch_on_here
        McpSwitch.OffHere -> R.string.mcp_switch_off_here
    }
)

@Composable
internal fun blockText(block: McpBlock): String = when (block) {
    McpBlock.Sse -> stringResource(R.string.mcp_block_sse)
    McpBlock.JustForMe -> stringResource(R.string.mcp_block_just_for_me)
    is McpBlock.Renamed -> stringResource(R.string.mcp_block_renamed, block.key)
}

@Composable
internal fun issueText(issue: McpIssueText): String = when (issue) {
    McpIssueText.NoName -> stringResource(R.string.mcp_issue_no_name)

    McpIssueText.NameChars -> stringResource(R.string.mcp_issue_name_chars)

    is McpIssueText.NameTaken -> when (issue.group) {
        McpGroup.Project -> stringResource(R.string.mcp_issue_taken_project, issue.name)
        McpGroup.Global -> stringResource(R.string.mcp_issue_taken_global, issue.name)
    }

    McpIssueText.NoCommand -> stringResource(R.string.mcp_issue_no_command)

    McpIssueText.NoUrl -> stringResource(R.string.mcp_issue_no_url)

    McpIssueText.Unnamed -> stringResource(R.string.mcp_issue_unnamed)

    is McpIssueText.BadKey -> stringResource(
        if (issue.header) R.string.mcp_issue_bad_header else R.string.mcp_issue_bad_variable,
        issue.key
    )

    is McpIssueText.Twice -> stringResource(R.string.mcp_issue_twice, issue.key)

    is McpIssueText.NoShellVariable -> stringResource(R.string.mcp_issue_no_shell, issue.key)

    is McpIssueText.NoValue -> stringResource(R.string.mcp_issue_no_value, issue.key)

    McpIssueText.NoAgent -> stringResource(R.string.mcp_issue_no_agent)

    is McpIssueText.Blocked -> blockText(issue.block)
}

/** The form footer's "Saved in …", or nothing when no agent is picked. */
@Composable
internal fun savedInText(files: List<String>): String = when (files.size) {
    0 -> ""
    1 -> stringResource(R.string.mcp_saved_in_one, files[0])
    else -> stringResource(R.string.mcp_saved_in_two, files[0], files[1])
}
