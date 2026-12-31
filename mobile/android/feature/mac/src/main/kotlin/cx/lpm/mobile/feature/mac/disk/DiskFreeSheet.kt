package cx.lpm.mobile.feature.mac.disk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.ValueRow
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MacDisk
import cx.lpm.mobile.feature.mac.R

/** The sheet the card's button opens, over whatever is open. */
@Composable
fun DiskFreeSheetRoute(modifier: Modifier = Modifier) {
    val viewModel = diskViewModel()
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    if (!state.disk.sheetOpen) return
    val sheet = rememberModalSheetState(medium = true)
    ModalSheet(onDismissRequest = viewModel::close, modifier = modifier, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.disk_sheet_title),
            onDone = { sheet.dismiss(viewModel::close) }
        ) {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                DiskFreeContent(state, onFree = viewModel::clean)
            }
        }
    }
}

/**
 * Frees space on the Mac: what would go first, then how far it is, then what that freed.
 * It goes on there when the sheet is closed (iOS `DiskFreeSheet`).
 */
@Composable
internal fun DiskFreeContent(state: DiskUiState, onFree: () -> Unit) {
    val disk = state.disk.disk ?: return
    // Whether this sheet has seen a cleanup, so what the last one freed is news.
    var saw by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(state.disk.isGoing) { if (state.disk.isGoing) saw = true }
    val cleaned = disk.cleaned
    when {
        state.disk.isGoing -> Progress(disk.cleaning)
        saw && state.disk.error == null && cleaned != null -> Done(cleaned, disk.free)
        else -> Ask(state, disk, onFree)
    }
}

@Composable
private fun Ask(state: DiskUiState, disk: MacDisk, onFree: () -> Unit) {
    val found = disk.comesBack
    val groups = found?.groups.orEmpty()
    ListSection(
        footer = stringResource(R.string.disk_ask_footer).takeIf { groups.isNotEmpty() }
    ) {
        groups.forEach { ValueRow(title = it.name, value = MacDisk.size(it.bytes)) }
        if (found == null) {
            ListRow(leading = { ActivityIndicator() }) {
                Text(
                    text = stringResource(R.string.disk_adding_up),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        } else if (groups.isEmpty()) {
            ListRow { Text(disk.line(state.noun), style = LpmTheme.typography.body) }
        }
    }
    if (found != null && found.bytes > 0) {
        ListSection {
            ButtonRow(
                text = stringResource(R.string.disk_free, MacDisk.size(found.bytes)),
                onClick = onFree,
                enabled = state.ready
            )
            state.disk.error?.let { error ->
                ListRow {
                    Text(
                        text = error,
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.red
                    )
                }
            }
        }
    }
}

@Composable
private fun Progress(step: MacDisk.Cleaning?) {
    val colors = LpmTheme.colors
    ListSection(footer = stringResource(R.string.disk_goes_on)) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = ListDefaults.RowPadding, vertical = 17.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = step?.let { stringResource(R.string.disk_freed, it.line) }
                    ?: stringResource(R.string.disk_starting),
                style = LpmTheme.typography.headline.copy(fontFeatureSettings = "tnum"),
                color = colors.label
            )
            LinearProgressIndicator(
                progress = { step?.fraction ?: 0f },
                modifier = Modifier.fillMaxWidth(),
                color = colors.tint,
                trackColor = colors.systemFill,
                strokeCap = StrokeCap.Round,
                gapSize = 0.dp,
                drawStopIndicator = {}
            )
            Text(
                text = step?.name.orEmpty(),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel,
                minLines = 1,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun Done(cleaned: MacDisk.Cleaned, free: Long?) {
    val colors = LpmTheme.colors
    val freed = cleaned.freed > 0
    ListSection(footer = cleaned.problem) {
        ListRow(leading = {
            Icon(
                painter = painterResource(
                    if (freed) {
                        DesignR.drawable.ic_check_circle_fill
                    } else {
                        DesignR.drawable.ic_warning_fill
                    }
                ),
                contentDescription = null,
                tint = if (freed) colors.green else colors.orange,
                modifier = Modifier.size(24.dp)
            )
        }) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = if (freed) {
                        stringResource(R.string.disk_freed, MacDisk.size(cleaned.freed))
                    } else {
                        stringResource(R.string.disk_freed_nothing)
                    },
                    style = LpmTheme.typography.headline,
                    color = colors.label
                )
                free?.let {
                    Text(
                        text = stringResource(R.string.disk_free_now, MacDisk.size(it)),
                        style = LpmTheme.typography.body,
                        color = colors.secondaryLabel
                    )
                }
            }
        }
    }
}
