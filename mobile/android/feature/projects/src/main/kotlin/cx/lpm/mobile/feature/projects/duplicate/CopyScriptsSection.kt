package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.feature.projects.R

/** What the Duplicate sheet does with the scripts copies run, on a Mac that takes them. */
@Immutable
class CopyScriptsActions(
    val load: (Project) -> Unit = {},
    val save: (Project, CopyScriptsDraft) -> Unit = { _, _ -> },
    val allow: (Project) -> Unit = {}
)

/**
 * Duplicate's Advanced section, closed each time the sheet opens: the scripts every copy
 * of the project runs once it's made and before it's deleted (iOS `CopyScriptsSection`).
 * The choice is the original's and saves when a field is left. Nothing for an SSH
 * project, or until the Mac has said what they are.
 */
@Composable
fun CopyScriptsSection(
    project: Project,
    originalLabel: String,
    scripts: CopyScripts?,
    draft: CopyScriptsDraft,
    onDraft: (CopyScriptsDraft) -> Unit,
    actions: CopyScriptsActions,
    modifier: Modifier = Modifier
) {
    var open by remember(project.name) { mutableStateOf(false) }
    LaunchedEffect(project.name) { if (!project.isRemote) actions.load(project) }
    if (project.isRemote || scripts == null) return
    ListSection(
        modifier = modifier,
        footer = if (open) {
            stringResource(R.string.copy_scripts_footer, originalLabel)
        } else {
            null
        }
    ) {
        AdvancedRow(scripts, open, onToggle = { open = !open })
        if (open) {
            if (scripts.held) HeldRow(onAllow = { actions.allow(project) })
            CopyScriptField(
                title = stringResource(R.string.copy_setup_title),
                hint = stringResource(R.string.copy_setup_hint),
                placeholder = "e.g. npm run db:create",
                script = scripts.setup,
                value = draft.setup ?: scripts.setup.command,
                onChange = { onDraft(draft.copy(setup = it)) },
                onLeave = { actions.save(project, draft) }
            )
            CopyScriptField(
                title = stringResource(R.string.copy_cleanup_title),
                hint = stringResource(R.string.copy_cleanup_hint),
                placeholder = "e.g. npm run db:drop",
                script = scripts.cleanup,
                value = draft.cleanup ?: scripts.cleanup.command,
                onChange = { onDraft(draft.copy(cleanup = it)) },
                onLeave = { actions.save(project, draft) }
            )
        }
    }
}

@Composable
private fun AdvancedRow(scripts: CopyScripts, open: Boolean, onToggle: () -> Unit) {
    val angle by animateFloatAsState(if (open) 90f else 0f, label = "chevron")
    val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
    ListRow(
        modifier = Modifier.semantics { stateDescription = state },
        onClick = onToggle,
        trailing = {
            Spacer(Modifier.width(9.dp))
            DisclosureChevron(Modifier.rotate(angle), tint = LpmTheme.colors.label)
        }
    ) {
        Text(
            stringResource(R.string.duplicate_advanced),
            style = LpmTheme.typography.body,
            maxLines = 1
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = if (open) "" else scriptsSummary(scripts),
            style = LpmTheme.typography.body,
            color = if (scripts.held) LpmTheme.colors.orange else LpmTheme.colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun HeldRow(onAllow: () -> Unit) {
    ListRow(
        trailing = {
            Spacer(Modifier.width(12.dp))
            LinkButton(stringResource(R.string.copy_scripts_allow), onClick = onAllow)
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                stringResource(R.string.copy_scripts_held),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

/** The recap beside the closed Advanced row. */
@Composable
private fun scriptsSummary(scripts: CopyScripts): String {
    val setup = scripts.setup.command.isNotEmpty()
    val cleanup = scripts.cleanup.command.isNotEmpty()
    return stringResource(
        when {
            scripts.held -> R.string.copy_scripts_need_ok
            setup && cleanup -> R.string.copy_scripts_both
            setup -> R.string.copy_setup_title
            cleanup -> R.string.copy_cleanup_title
            else -> R.string.copy_scripts_none
        }
    )
}
