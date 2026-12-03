package cx.lpm.mobile.core.designsystem.component

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.DisableSelection
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * A fenced block of markdown (iOS `MarkdownCodeBlock`). One with a [language] shows it
 * over the code, with Copy and, for a shell block where [run] is given, Run in
 * Terminal; one with no language keeps Copy in its corner. As the desktop's code
 * blocks have them. Code keeps its lines and scrolls sideways; a block of words
 * ([wraps]) wraps.
 */
@Composable
internal fun MarkdownCodeBlock(
    code: String,
    language: String,
    wraps: Boolean,
    run: ((String) -> Unit)?
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val clipboard = LocalClipboard.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(COPIED_MS)
            copied = false
        }
    }
    val copy = {
        scope.launch { clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("code", code))) }
        haptics.performHapticFeedback(HapticFeedbackType.Confirm)
        copied = true
    }
    Box(
        Modifier
            .fillMaxWidth()
            .background(colors.secondarySystemBackground, RoundedCornerShape(10.dp))
    ) {
        Column {
            if (language.isNotEmpty()) {
                DisableSelection {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .padding(start = 10.dp, end = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = language.uppercase(),
                            style = type.caption2.copy(
                                fontWeight = FontWeight.Medium,
                                letterSpacing = 0.6.sp
                            ),
                            color = colors.secondaryLabel,
                            modifier = Modifier.weight(1f)
                        )
                        val command = if (run != null && ShellCommand.isShell(language)) {
                            ShellCommand.commands(code)
                        } else {
                            ""
                        }
                        if (run != null && command.isNotEmpty()) {
                            Text(
                                text = stringResource(R.string.markdown_code_run),
                                style = type.caption1.copy(fontWeight = FontWeight.Medium),
                                color = colors.tint,
                                modifier = Modifier
                                    .heightIn(min = 28.dp)
                                    .clickable(role = Role.Button) {
                                        haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                                        run(command)
                                    }
                                    .padding(horizontal = 6.dp)
                                    .wrapContentHeight()
                            )
                        }
                        CopyButton(copied, copy)
                    }
                }
                Spacer(
                    Modifier
                        .fillMaxWidth()
                        .height(0.5.dp)
                        .background(colors.separator)
                )
            }
            Text(
                text = code,
                style = type.footnote.copy(fontFamily = FontFamily.Monospace),
                softWrap = wraps,
                modifier = Modifier
                    .fillMaxWidth()
                    .then(if (wraps) Modifier else Modifier.horizontalScroll(rememberScrollState()))
                    .padding(10.dp)
                    .padding(end = if (language.isEmpty()) 26.dp else 0.dp)
            )
        }
        if (language.isEmpty()) {
            DisableSelection {
                CopyButton(
                    copied,
                    copy,
                    Modifier
                        .align(Alignment.TopEnd)
                        .padding(4.dp)
                )
            }
        }
    }
}

@Composable
private fun CopyButton(copied: Boolean, onCopy: () -> Unit, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Box(
        modifier
            .size(28.dp)
            .clickable(role = Role.Button, onClick = onCopy),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(
                if (copied) R.drawable.ic_check else R.drawable.ic_content_copy
            ),
            contentDescription = stringResource(
                if (copied) R.string.markdown_code_copied else R.string.markdown_code_copy
            ),
            tint = if (copied) colors.green else colors.secondaryLabel,
            modifier = Modifier.size(14.dp)
        )
    }
}

private const val COPIED_MS = 1_500L
