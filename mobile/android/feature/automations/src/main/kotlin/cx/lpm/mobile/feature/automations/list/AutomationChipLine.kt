package cx.lpm.mobile.feature.automations.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleTag
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.format.AutomationRowChip
import cx.lpm.mobile.feature.automations.ui.color
import cx.lpm.mobile.feature.automations.ui.rememberMinuteClock

/**
 * The tinted word and what it's about, the text running on under it as on the desktop:
 * beside it, a narrow row would cut the text to a word or two. A question that decides
 * itself says what it does and when under that.
 */
@Composable
internal fun AutomationChipLine(chip: AutomationRowChip, modifier: Modifier = Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        ChipText(chip)
        if (chip.ask != null) {
            val now by rememberMinuteClock()
            Text(
                text = chip.deadline(now),
                style = LpmTheme.typography.caption1,
                color = LpmTheme.colors.orange
            )
        }
    }
}

@Composable
private fun ChipText(chip: AutomationRowChip) {
    val word = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.SemiBold)
    val tint = chip.tone.color()
    Box {
        Text(
            text = buildAnnotatedString {
                // The word again, unseen, keeps its room at the start of the text.
                withStyle(word.toSpanStyle().copy(color = Color.Transparent)) {
                    append("\u2007${chip.label.replace(' ', '\u00A0')}\u2007 ")
                }
                append(chip.text)
            },
            style = LpmTheme.typography.caption1,
            color = LpmTheme.colors.secondaryLabel,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.clearAndSetSemantics { text = AnnotatedString(chip.text) }
        )
        CapsuleTag(
            text = chip.label,
            contentColor = tint,
            containerColor = tint.copy(alpha = CHIP_FILL_ALPHA),
            textStyle = word
        )
    }
}

private const val CHIP_FILL_ALPHA = 0.15f
