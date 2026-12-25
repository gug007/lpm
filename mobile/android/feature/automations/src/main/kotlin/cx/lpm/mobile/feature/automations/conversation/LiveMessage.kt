package cx.lpm.mobile.feature.automations.conversation

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AutomationLivePart
import cx.lpm.mobile.core.model.automationLiveParts
import cx.lpm.mobile.core.model.automationStepsLabel

/**
 * What a running agent has said so far, read like its finished messages: its words in
 * full, and each burst of tool calls folded onto one line.
 */
@Composable
fun LiveMessage(text: String, modifier: Modifier = Modifier) {
    val parts = remember(text) { automationLiveParts(text) }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        parts.forEach { part ->
            when (part) {
                is AutomationLivePart.Said -> MarkdownText(part.text)

                is AutomationLivePart.Steps -> Text(
                    text = "→ " + automationStepsLabel(part.names) +
                        if (part.names.size > 1) " · ${part.names.size} steps" else "",
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier
                        .border(1.dp, LpmTheme.colors.separator, RoundedCornerShape(6.dp))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
    }
}
