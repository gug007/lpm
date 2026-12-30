package cx.lpm.mobile.feature.commands.other

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.SkillChangesKey
import cx.lpm.mobile.core.ui.diff.DiffBlocksView
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.core.ui.diff.ParsedDiff
import cx.lpm.mobile.core.ui.diff.rememberParsedDiff
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.ui.BackButton
import java.net.URI

/** What an update changes, pushed over the skill. */
@Composable
fun SkillChangesRoute(key: SkillChangesKey, onBack: () -> Unit, modifier: Modifier = Modifier) {
    SkillChangesHost(
        project = key.project,
        name = key.name,
        session = key.session,
        leading = { BackButton(onBack) },
        modifier = modifier
    )
}

/**
 * What Update would change in a skill: the lines of its SKILL.md, and the names of its
 * other files that differ. Reading it changes nothing (the desktop's SkillChangesPanel).
 */
@Composable
internal fun SkillChangesHost(
    project: String,
    name: String,
    session: SessionKey,
    leading: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    inSheet: Boolean = false,
    viewModel: SkillChangesViewModel =
        hiltViewModel<SkillChangesViewModel, SkillChangesViewModel.Factory>(
            key = "skill-changes:$project:$name",
            creationCallback = { it.create(project, name, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.commands_what_changed),
            modifier = if (inSheet) Modifier.padding(top = 16.dp) else Modifier,
            leading = leading,
            windowInsets = if (inSheet) WindowInsets(0) else WindowInsets.statusBars
        )
        SkillChangesContent(state, Modifier.weight(1f))
    }
}

@Composable
internal fun SkillChangesContent(state: SkillChangesUiState, modifier: Modifier = Modifier) {
    val diff = state.changes?.diff.orEmpty()
    val parsed = if (diff.isEmpty()) null else rememberParsedDiff(diff, "md")
    val lines = parsed?.takeIf { it.blocks.isNotEmpty() }
    val gray = LpmTheme.colors.secondaryLabel
    val style = LpmTheme.typography.subheadline
    Column(
        modifier
            .underTabBar()
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp)
            .padding(bottom = LocalTabBarRoom.current),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        ChangedFiles(lines, state.changes?.others.orEmpty())
        state.problem?.let { Text(it, style = style, color = gray) }
        if (lines != null) {
            DiffBlocksView(lines)
        } else if (state.problem == null) {
            val reading = state.loading || (diff.isNotEmpty() && parsed == null)
            val said = when {
                reading -> R.string.commands_changes_reading
                else -> R.string.commands_changes_none
            }
            Text(stringResource(said), style = style, color = gray)
        }
        state.changes?.url?.let { SitePage(it) }
    }
}

@Composable
private fun ChangedFiles(lines: ParsedDiff?, others: List<String>) {
    val typography = LpmTheme.typography
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = SKILL_FILE,
                style = typography.subheadline.copy(fontFamily = FontFamily.Monospace),
                color = LpmTheme.colors.label
            )
            if (lines != null) DiffStat(lines.addedCount, lines.removedCount)
        }
        if (others.isNotEmpty()) {
            Text(
                text = pluralStringResource(
                    R.plurals.commands_changes_others,
                    others.size,
                    others.size,
                    others.joinToString(", ")
                ),
                style = typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun SitePage(url: String) {
    val uri = LocalUriHandler.current
    LinkButton(
        text = stringResource(siteTitle(url)),
        onClick = { runCatching { uri.openUri(url) } },
        icon = painterResource(DesignR.drawable.ic_open_in_new)
    )
}

/** The button to a skill's page, named after the site. */
internal fun siteTitle(url: String): Int {
    val host = runCatching { URI(url).host }.getOrNull().orEmpty()
    return when {
        "github" in host -> R.string.commands_open_github
        "gitlab" in host -> R.string.commands_open_gitlab
        else -> R.string.commands_open_repository
    }
}

private const val SKILL_FILE = "SKILL.md"
