package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.feature.terminal.R

/**
 * How much of [part] was left out, at the side it's missing from, and the way to read all
 * of it, with [onLoad] once it's here (the desktop's ConversationPartCut). [inPlace]: it's
 * drawn right here. Nothing for a part that's whole.
 */
@Composable
internal fun ConversationPartCut(
    part: ConversationPart,
    rest: ConversationPartRest?,
    load: ConversationPartLoad,
    modifier: Modifier = Modifier,
    inPlace: Boolean = false,
    onLoad: () -> Unit = {}
) {
    val missing = part.missing ?: return
    val footnote = LpmTheme.typography.footnote
    val loading = load.loading == PartUse.Show
    val toggle = rememberReaderToggle()
    FlowRow(
        modifier.then(toggle.place).fillMaxWidth().heightIn(min = 28.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = missing,
            style = footnote.copy(fontFeatureSettings = "tnum"),
            color = LpmTheme.colors.secondaryLabel
        )
        if (rest != null) {
            LinkButton(
                text = stringResource(
                    if (loading) {
                        R.string.conversation_edit_loading
                    } else {
                        R.string.conversation_load_all
                    }
                ),
                onClick = {
                    if (inPlace) toggle(opens = true)
                    load.show(rest, onLoad)
                },
                enabled = !loading,
                textStyle = footnote.copy(fontWeight = FontWeight.SemiBold)
            )
        }
    }
}
