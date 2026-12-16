package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ReplyFooter
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.feature.terminal.R

/**
 * Which buttons and details sit under a turn's reply, opened from its More menu as the
 * desktop's footer panel is. Every switch reaches every conversation's replies.
 * [canRead]: reading aloud is on, so replies have the button to show; [canPin]: the Mac
 * keeps pins, so they have that one; [samples] are this reply's own details, said beside
 * their switches.
 */
@Composable
internal fun ReplyFooterSheet(
    footer: ReplyFooter,
    onChange: (ReplyFooter) -> Unit,
    canRead: Boolean,
    samples: Map<ReplyFooterItem, String>,
    onDismiss: () -> Unit,
    canPin: Boolean = false
) {
    val sheet = rememberModalSheetState(medium = true)
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.reply_footer_title),
            onDone = { sheet.dismiss(onDismiss) },
            doneLabel = stringResource(R.string.conversation_done)
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(top = ListDefaults.ContentTopPadding)
            ) {
                ListSection(
                    header = stringResource(R.string.reply_footer_buttons),
                    headerStyle = ListHeaderStyle.Title
                ) {
                    ReplyFooterItem.buttons
                        .filter {
                            (it != ReplyFooterItem.READ || canRead) &&
                                (it != ReplyFooterItem.PIN || canPin)
                        }
                        .forEach { FooterSwitch(it, footer, onChange) }
                    AlwaysShownRow()
                }
                ListSection(
                    header = stringResource(R.string.reply_footer_details),
                    headerStyle = ListHeaderStyle.Title,
                    footer = stringResource(R.string.reply_footer_note)
                ) {
                    ReplyFooterItem.details.forEach {
                        FooterSwitch(it, footer, onChange, samples[it])
                    }
                }
                ListSection {
                    ButtonRow(
                        text = stringResource(R.string.reply_footer_reset),
                        onClick = { onChange(ReplyFooter()) },
                        enabled = !footer.isDefault
                    )
                }
            }
        }
    }
}

@Composable
private fun FooterSwitch(
    item: ReplyFooterItem,
    footer: ReplyFooter,
    onChange: (ReplyFooter) -> Unit,
    sample: String? = null
) {
    ListRow(
        trailing = {
            LpmSwitch(
                checked = footer.shows(item),
                onCheckedChange = { onChange(footer.with(item, shown = it)) },
                modifier = Modifier.offset(x = 2.dp),
                contentDescription = item.label
            )
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(item.label, style = LpmTheme.typography.body)
            if (sample != null) {
                Text(
                    sample,
                    style = LpmTheme.typography.caption1,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        Spacer(Modifier.width(8.dp))
    }
}

/** More, which holds the rest and the way back here, so it can't be switched off. */
@Composable
private fun AlwaysShownRow() {
    val secondary = LpmTheme.colors.secondaryLabel
    ListRow(
        trailing = {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painterResource(DesignR.drawable.ic_lock_fill),
                    contentDescription = null,
                    tint = secondary,
                    modifier = Modifier.size(16.dp)
                )
                Text(
                    stringResource(R.string.reply_footer_always_shown),
                    style = LpmTheme.typography.subheadline,
                    color = secondary
                )
            }
        }
    ) {
        Text(stringResource(R.string.conversation_more), style = LpmTheme.typography.body)
    }
}
