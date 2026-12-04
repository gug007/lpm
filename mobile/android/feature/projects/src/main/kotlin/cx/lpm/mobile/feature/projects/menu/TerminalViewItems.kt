package cx.lpm.mobile.feature.projects.menu

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.model.AppearanceMode
import cx.lpm.mobile.core.model.ConversationDensity
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The menu's View section: an agent tab as its terminal or as its conversation, and
 * how the conversation looks and is laid out while it shows.
 */
@Composable
internal fun ColumnScope.TerminalViewItems(view: TerminalViewChoice) {
    ContextMenuSectionHeader(stringResource(ProjectsR.string.menu_view))
    TerminalViewMode.entries.forEach { mode ->
        val picked = mode == view.mode
        ContextMenuItem(
            title = stringResource(
                when (mode) {
                    TerminalViewMode.Terminal -> ProjectsR.string.menu_view_terminal
                    TerminalViewMode.Conversation -> ProjectsR.string.menu_view_conversation
                }
            ),
            onClick = { view.onPick(mode) },
            icon = painterResource(
                when (mode) {
                    TerminalViewMode.Terminal -> R.drawable.ic_terminal
                    TerminalViewMode.Conversation -> R.drawable.ic_chat_bubble
                }
            ),
            trailingIcon = if (picked) painterResource(R.drawable.ic_check) else null
        )
    }
    if (view.mode == TerminalViewMode.Conversation) {
        ContextMenuSubmenu(
            title = stringResource(ProjectsR.string.menu_view_appearance),
            icon = painterResource(R.drawable.ic_contrast),
            subtitle = view.appearance.label
        ) {
            AppearanceMode.entries.forEach { appearance ->
                ContextMenuItem(
                    title = appearance.label,
                    onClick = { view.onPickAppearance(appearance) },
                    trailingIcon = if (appearance == view.appearance) {
                        painterResource(R.drawable.ic_check)
                    } else {
                        null
                    }
                )
            }
        }
        ContextMenuSubmenu(
            title = stringResource(ProjectsR.string.menu_view_layout),
            icon = painterResource(R.drawable.ic_density_small),
            subtitle = view.density.label
        ) {
            ConversationDensity.entries.forEach { density ->
                ContextMenuItem(
                    title = density.label,
                    onClick = { view.onPickDensity(density) },
                    trailingIcon = if (density == view.density) {
                        painterResource(R.drawable.ic_check)
                    } else {
                        null
                    }
                )
            }
        }
    }
    ContextMenuDivider()
}
