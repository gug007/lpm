package cx.lpm.mobile.feature.commands.other

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.OtherSkill
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.navigation.OtherSkillKey
import cx.lpm.mobile.core.navigation.OtherSkillsKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.ui.BackButton
import cx.lpm.mobile.feature.commands.ui.CommandsScaffold
import cx.lpm.mobile.feature.commands.ui.SkillsUnread
import cx.lpm.mobile.feature.commands.ui.commandsListPadding
import cx.lpm.mobile.feature.commands.ui.rememberCommandsPage

/** A list's other skills pushed over the Commands screen. */
@Composable
fun OtherSkillsRoute(
    key: OtherSkillsKey,
    onOpen: (OtherSkillKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    OtherSkillsHost(
        project = key.project,
        scope = key.scope,
        session = key.session,
        onOpen = { onOpen(OtherSkillKey(key.project, key.scope, it, key.session)) },
        leading = { BackButton(onBack) },
        modifier = modifier
    )
}

/**
 * The skills not made in lpm in one list's places, in no folder. Tapping one reads it;
 * Update all gets the newest version of each one whose source has it.
 */
@Composable
internal fun OtherSkillsHost(
    project: String,
    scope: CommandScope,
    session: SessionKey,
    onOpen: (name: String) -> Unit,
    leading: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    inSheet: Boolean = false,
    viewModel: OtherSkillsViewModel =
        hiltViewModel<OtherSkillsViewModel, OtherSkillsViewModel.Factory>(
            key = "other-skills:$project:${scope.wire}",
            creationCallback = { it.create(project, scope, session) }
        )
) {
    val list by viewModel.list.collectAsStateWithLifecycle()
    val sources by viewModel.sources.collectAsStateWithLifecycle()
    val reading by viewModel.reading.collectAsStateWithLifecycle()
    val error by viewModel.error.collectAsStateWithLifecycle()
    val haptic by viewModel.haptic.collectAsStateWithLifecycle()
    val page = rememberCommandsPage(viewModel.watch)
    val updatable = list.otherGroup.map { it.name }.filter(sources::updateAvailable)
    CommandsScaffold(
        title = stringResource(R.string.commands_other_skills),
        leading = leading,
        onNewCommand = null,
        refreshing = page.refreshing,
        onRefresh = page::refresh,
        modifier = modifier,
        inSheet = inSheet,
        action = {
            if (updatable.isNotEmpty()) {
                GlassCapsuleButton(
                    text = stringResource(R.string.commands_update_all),
                    onClick = { viewModel.update(updatable) },
                    enabled = !updatable.all { it in sources.updating }
                )
            }
        }
    ) {
        OtherSkillList(list.otherGroup, sources, onOpen)
        if (!reading.read) SkillsUnread(reading.failure, viewModel::retry)
    }
    HapticEffect(haptic)
    error?.let { message ->
        LpmAlert(
            title = stringResource(R.string.commands_change_failed),
            message = message,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissError
        )
    }
}

@Composable
internal fun OtherSkillList(
    skills: List<OtherSkill>,
    sources: SkillSourcesUi,
    onOpen: (String) -> Unit
) {
    LazyColumn(
        Modifier.underTabBar().fillMaxSize(),
        contentPadding = commandsListPadding()
    ) {
        if (skills.isNotEmpty()) {
            item(key = "skills") {
                ListCard {
                    skills.forEach { skill ->
                        SkillRow(
                            skill,
                            updateAvailable = sources.updateAvailable(skill.name),
                            onClick = { onOpen(skill.name) }
                        )
                    }
                }
            }
        }
    }
}

/**
 * A skill not made in lpm in a list: `/name` over what it does, marked when its source
 * has a newer version.
 */
@Composable
internal fun SkillRow(skill: OtherSkill, onClick: () -> Unit, updateAvailable: Boolean = false) {
    val typography = LpmTheme.typography
    ListRow(onClick = onClick, verticalPadding = 10.dp, trailing = { DisclosureChevron() }) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "/${skill.name}",
                    style = typography.subheadline.copy(
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.SemiBold
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (updateAvailable) SkillUpdateBadge()
            }
            if (skill.description.isNotEmpty()) {
                Text(
                    text = skill.description,
                    style = typography.caption1,
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
