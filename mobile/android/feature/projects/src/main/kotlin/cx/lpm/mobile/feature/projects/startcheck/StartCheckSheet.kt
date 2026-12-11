package cx.lpm.mobile.feature.projects.startcheck

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.startcheck.StartCheckState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListSectionFooter
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.HeldStart
import cx.lpm.mobile.core.model.StartItem
import cx.lpm.mobile.feature.projects.R

/**
 * What a project is missing before it can start, the desktop's bar above a project: what
 * was found, a button for each thing lpm can sort out, and Start anyway. What gets sorted
 * out leaves the list by itself (iOS `StartCheckSheet`).
 */
@Composable
internal fun StartCheckSheet(
    held: HeldStart,
    state: StartCheckState,
    onFix: (StartItem) -> Unit,
    onCheckAgain: () -> Unit,
    onStart: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState(medium = true)
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        LpmTopBar(
            title = held.label,
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = { sheet.dismiss(onDismiss) }
                )
            },
            trailing = {
                GlassCapsuleButton(
                    text = stringResource(
                        if (held.ready) {
                            R.string.start_check_start
                        } else {
                            R.string.start_check_start_anyway
                        }
                    ),
                    onClick = { sheet.dismiss(onStart) },
                    textStyle = LpmTheme.typography.headline
                )
            }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(
                    start = ListDefaults.Margin,
                    end = ListDefaults.Margin,
                    top = 24.dp,
                    bottom = 20.dp
                ),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            StartCheckTitle(held)
            if (!held.ready) {
                Column {
                    ListCard {
                        held.items.forEach { item ->
                            StartCheckRow(item, busy = state.fixing == item.id) { onFix(item) }
                        }
                    }
                    state.error?.let { ListSectionFooter(it, color = LpmTheme.colors.red) }
                }
                ListCard {
                    ButtonRow(
                        text = stringResource(R.string.start_check_again),
                        onClick = onCheckAgain,
                        enabled = !state.checking
                    )
                }
            }
        }
    }
}

@Composable
private fun StartCheckTitle(held: HeldStart) {
    Row(
        Modifier.padding(horizontal = ListDefaults.RowPadding),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            painterResource(
                if (held.ready) DesignR.drawable.ic_check_circle else DesignR.drawable.ic_checklist
            ),
            contentDescription = null,
            tint = LpmTheme.colors.label,
            modifier = Modifier.size(22.dp)
        )
        Text(
            if (held.ready) {
                stringResource(R.string.start_check_ready, held.label)
            } else {
                pluralStringResource(
                    R.plurals.start_check_missing,
                    held.items.size,
                    held.items.size,
                    held.label
                )
            },
            style = LpmTheme.typography.headline,
            color = LpmTheme.colors.label
        )
    }
}
