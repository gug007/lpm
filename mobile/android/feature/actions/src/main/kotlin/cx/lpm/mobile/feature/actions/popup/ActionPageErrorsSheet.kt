package cx.lpm.mobile.feature.actions.popup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ActionPageErrors
import cx.lpm.mobile.core.model.ActionPagePrompts
import cx.lpm.mobile.feature.actions.R
import java.text.NumberFormat

/**
 * What went wrong on a mini app's page (iOS `ActionPageErrorsSheet`), and agents to hand
 * it to in a new tab ([fixRows]): all of it, or the one error that's open.
 */
@Composable
internal fun ActionPageErrorsSheet(
    title: String,
    action: String,
    list: ActionPageErrors,
    onClear: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    fixRows: (@Composable (detail: Int, prompt: () -> String?) -> Unit)? = null
) {
    val sheet = rememberModalSheetState(medium = true)
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.page_errors_title),
            onDone = { sheet.dismiss(onDismiss) },
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.page_errors_clear),
                    onClick = { sheet.dismiss(onClear) }
                )
            }
        ) {
            ErrorList(title, action, list, fixRows)
        }
    }
}

@Composable
private fun ErrorList(
    title: String,
    action: String,
    list: ActionPageErrors,
    fixRows: (@Composable (detail: Int, prompt: () -> String?) -> Unit)?
) {
    var openKey by rememberSaveable { mutableStateOf<Int?>(null) }
    val errors = list.worstFirst
    val only = errors.find { it.key == openKey }
    val chosen = only?.let(::listOf) ?: errors
    Column(
        Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        ListCard {
            errors.forEach { error ->
                ActionPageErrorRow(error, open = error == only) {
                    openKey = if (error == only) null else error.key
                }
            }
        }
        if (list.more > 0) {
            Text(
                stringResource(
                    R.string.page_errors_more,
                    NumberFormat.getIntegerInstance().format(list.more)
                ),
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel,
                modifier = Modifier.padding(horizontal = ListDefaults.RowPadding)
            )
        }
        if (fixRows != null) {
            val detail =
                if (chosen.size == 1) R.string.page_failed_fix else R.string.page_errors_fix
            ListCard { fixRows(detail) { ActionPagePrompts.errors(title, action, chosen) } }
        }
    }
}
