package cx.lpm.mobile.feature.projects.share

import android.content.ClipData
import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TabShare
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.navigation.PresentationScope
import cx.lpm.mobile.feature.projects.R

/**
 * The desktop's Share tab… popover as a sheet (iOS `ShareTabSheet`). Opening it shares
 * the tab and puts the link on the clipboard, so sending it is the next step; people ask
 * to join through it and are let in here, on the desktop or on another phone.
 */
@Composable
fun ShareTabSheet(
    term: TerminalInfo,
    session: SessionKey,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val viewModel = shareTabViewModel(session)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val project = state.projectLabel(term.project)
    val live = state.shares.share(term.id)
    // The share as it last was, still shown while the sheet goes away.
    var last by remember(term.id) { mutableStateOf<TabShare?>(null) }
    val share = live ?: last
    val clipboard = LocalClipboard.current
    DisposableEffect(term.id) {
        viewModel.open(term, project)
        onDispose { viewModel.close(term) }
    }
    // Only a copy asked for while the sheet is open, not one from before it.
    var copied by remember { mutableStateOf(state.shares.copy?.seq) }
    LaunchedEffect(state.shares.copy) {
        val copy = state.shares.copy ?: return@LaunchedEffect
        if (copy.seq == copied) return@LaunchedEffect
        copied = copy.seq
        clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("link", copy.link)))
    }
    PresentationScope {
        AppAppearance {
            val sheet = rememberModalSheetState()
            // Ended, here or on the Mac. Until then the sheet stays, as the tab is still
            // shared.
            LaunchedEffect(live) {
                if (live != null) {
                    last = live
                } else if (last != null) {
                    sheet.dismiss(onDismiss)
                }
            }
            ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
                SheetScaffold(
                    title = stringResource(R.string.share_title, term.label),
                    onDone = { sheet.dismiss(onDismiss) }
                ) {
                    Text(
                        text = if (project.isEmpty()) {
                            stringResource(R.string.share_subtitle_mac, state.macLabel)
                        } else {
                            stringResource(R.string.share_subtitle, project, state.macLabel)
                        },
                        style = LpmTheme.typography.caption1,
                        color = LpmTheme.colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .padding(horizontal = 96.dp)
                    )
                    Column(
                        Modifier
                            .verticalScroll(rememberScrollState())
                            .padding(top = 12.dp)
                    ) {
                        if (share == null) {
                            Making(state.shares.error)
                        } else {
                            ShareBody(share, state, viewModel)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Making(error: String?) {
    ListSection(footer = error, footerColor = LpmTheme.colors.red) {
        if (error == null) {
            ListRow {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    ActivityIndicator()
                    Text(
                        stringResource(R.string.share_making),
                        color = LpmTheme.colors.secondaryLabel,
                        style = LpmTheme.typography.body
                    )
                }
            }
        }
    }
}

@Composable
private fun ShareBody(share: TabShare, state: ShareUiState, actions: ShareActions) {
    val shares = state.shares
    LinkSection(share, copied = shares.copied == share.terminalId, error = shares.error) {
        actions.copy(share)
    }
    ListSection(
        header = stringResource(R.string.share_access),
        footerContent = if (share.canType) {
            {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                ) {
                    Icon(
                        painterResource(DesignR.drawable.ic_warning),
                        contentDescription = null,
                        tint = LpmTheme.colors.orange,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        stringResource(R.string.share_type_warning, state.macLabel),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.orange
                    )
                }
            }
        } else {
            null
        }
    ) {
        Box(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
            SegmentedControl(
                options = listOf(
                    stringResource(R.string.share_watch),
                    stringResource(R.string.share_watch_type)
                ),
                selectedIndex = if (share.canType) 1 else 0,
                onSelect = { if (!shares.busy) actions.setCanType(share, it == 1) }
            )
        }
    }
    SharePeopleSection(share, shares, actions)
    val stopping = shares.stopping?.id == share.id
    ListSection(
        footer = if (stopping && !state.connected) {
            stringResource(R.string.share_stop_offline, state.macLabel)
        } else {
            null
        },
        footerColor = LpmTheme.colors.orange
    ) {
        ButtonRow(
            text = stringResource(if (stopping) R.string.share_stopping else R.string.share_stop),
            onClick = { actions.stop(share) },
            enabled = !stopping,
            destructive = true
        )
    }
}

@Composable
private fun LinkSection(share: TabShare, copied: Boolean, error: String?, onCopy: () -> Unit) {
    val context = LocalContext.current
    var qrOpen by rememberSaveable { mutableStateOf(false) }
    val hint = share.hint(copied)
    ListSection(
        header = stringResource(R.string.share_link),
        footer = listOfNotNull(hint, error).joinToString("\n")
    ) {
        ListRow(
            trailing = {
                LinkButton(
                    text = stringResource(
                        if (copied) R.string.share_copied else R.string.share_copy
                    ),
                    onClick = onCopy
                )
            }
        ) {
            Text(
                share.shortLink,
                style = LpmTheme.typography.callout.copy(fontFamily = FontFamily.Monospace),
                maxLines = 1,
                overflow = TextOverflow.MiddleEllipsis,
                modifier = Modifier.weight(1f)
            )
        }
        ButtonRow(
            text = stringResource(R.string.share_send),
            icon = painterResource(DesignR.drawable.ic_ios_share),
            onClick = {
                val send = Intent(Intent.ACTION_SEND)
                    .setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT, share.link)
                context.startActivity(Intent.createChooser(send, null))
            }
        )
        share.qrLink?.let { qr ->
            ButtonRow(
                text = stringResource(
                    if (qrOpen) R.string.share_qr_hide else R.string.share_qr_show
                ),
                icon = painterResource(DesignR.drawable.ic_qr_code),
                onClick = { qrOpen = !qrOpen }
            )
            if (qrOpen) {
                val label = stringResource(R.string.share_qr_label)
                Box(
                    Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    contentAlignment = Alignment.Center
                ) {
                    QrCodeImage(
                        qr,
                        Modifier
                            .size(180.dp)
                            .semantics { contentDescription = label }
                    )
                }
            }
        }
    }
}
