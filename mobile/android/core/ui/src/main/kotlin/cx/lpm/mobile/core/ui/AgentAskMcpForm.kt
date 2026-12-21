package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpForm
import cx.lpm.mobile.core.model.McpFormAction
import cx.lpm.mobile.core.model.McpFormField

private val CardShape = RoundedCornerShape(14.dp)
private val RowShape = RoundedCornerShape(10.dp)
private val FieldShape = RoundedCornerShape(8.dp)
private const val MAX_LENGTH = 1000

/**
 * An MCP server's form in a conversation, filled in here as in the terminal: a field is
 * picked to work on, and then takes its words, its pick from a list or its yes or no.
 * Words written go to the terminal when Set sends them, or before whatever is done next
 * ([onAct]'s `first`); Accept sends the form, Decline turns it down. iOS
 * `ConversationAskMcpForm`, the desktop's ConversationAskMcpForm.
 */
@Composable
fun AgentAskMcpForm(
    ask: AgentAsk,
    form: McpForm,
    onAct: (action: McpFormAction, first: McpFormAction?) -> Unit,
    header: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val current = form.current
    // The words in the current text field, as the terminal has them until written over.
    var text by remember(current?.label, current?.value) {
        mutableStateOf(current?.value.orEmpty())
    }
    // The field picked here, whose text field takes the keyboard once it is current.
    var focusOn by remember { mutableStateOf<String?>(null) }
    val typed = current?.takeIf {
        it.kind == McpFormField.Kind.Text && text != it.value
    }?.let { text }
    val act = { action: McpFormAction ->
        onAct(action, if (action is McpFormAction.Text) null else typed?.let(McpFormAction::Text))
    }
    val enabled = !ask.busy && !ask.acting
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.04f), CardShape)
            .border(1.dp, colors.orange.copy(alpha = 0.32f), CardShape)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        header()
        val folded = ask.read.dialog?.folded ?: 0
        if (folded > 0) AgentAskFolded(folded)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                form.message,
                style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(
                stringResource(R.string.ui_mcp_form_from, form.server),
                style = typography.caption1,
                color = colors.secondaryLabel
            )
        }
        form.url?.let { url ->
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SelectionContainer {
                    Text(
                        url.joinToString("\n"),
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(colors.label.copy(alpha = 0.05f), FieldShape)
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        style = typography.caption1.copy(fontFamily = FontFamily.Monospace),
                        color = colors.label
                    )
                }
                Text(
                    stringResource(R.string.ui_mcp_form_url_hint),
                    style = typography.caption1,
                    color = colors.secondaryLabel
                )
            }
        }
        if (form.above > 0) {
            McpFormMore(
                pluralStringResource(R.plurals.ui_mcp_form_more_above, form.above, form.above),
                enabled
            ) {
                act(McpFormAction.Field(-1))
            }
        }
        form.fields.forEachIndexed { index, field ->
            FieldRow(
                field = field,
                enabled = enabled,
                onPick = {
                    focusOn = field.label
                    act(McpFormAction.Field(index))
                }
            ) {
                when {
                    field.kind == McpFormField.Kind.Text -> TextControls(
                        text = text,
                        label = field.label,
                        enabled = enabled,
                        focus = focusOn == field.label,
                        onFocus = { focusOn = null },
                        onChange = { text = it },
                        onSet = { typed?.let { act(McpFormAction.Text(it)) } }
                    )

                    field.choices != null -> AgentAskMcpChoices(field, enabled, act)

                    field.kind == McpFormField.Kind.List -> Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        McpFormButton(stringResource(R.string.ui_mcp_form_choose), enabled) {
                            act(McpFormAction.Open)
                        }
                        if (field.value.isNotEmpty()) {
                            McpFormButton(
                                stringResource(R.string.ui_mcp_form_clear),
                                enabled,
                                McpFormLook.Quiet
                            ) {
                                act(McpFormAction.Unset)
                            }
                        }
                    }

                    field.kind == McpFormField.Kind.Toggle -> Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf(
                            true to R.string.ui_mcp_form_yes,
                            false to R.string.ui_mcp_form_no
                        ).forEach { (yes, words) ->
                            val answer = stringResource(words)
                            val picked = field.value == if (yes) "Yes" else "No"
                            McpFormButton(
                                answer,
                                enabled,
                                if (picked) McpFormLook.Amber else McpFormLook.Plain,
                                picked = picked
                            ) {
                                act(McpFormAction.Toggle(yes))
                            }
                        }
                        if (field.value.isNotEmpty()) {
                            McpFormButton(
                                stringResource(R.string.ui_mcp_form_clear),
                                enabled,
                                McpFormLook.Quiet
                            ) {
                                act(McpFormAction.Unset)
                            }
                        }
                    }
                }
            }
        }
        if (form.below > 0) {
            McpFormMore(
                pluralStringResource(R.plurals.ui_mcp_form_more_below, form.below, form.below),
                enabled
            ) {
                act(McpFormAction.Field(form.fields.size))
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            McpFormButton(stringResource(R.string.ui_mcp_form_accept), enabled, McpFormLook.Amber) {
                act(McpFormAction.Accept)
            }
            McpFormButton(stringResource(R.string.ui_mcp_form_decline), enabled) {
                act(McpFormAction.Decline)
            }
        }
        val error = ask.error
        if (!ask.answered && error == null) AgentRemindLater(ask.read, form.message)
        if (error != null) {
            StatusLine(error, DesignR.drawable.ic_error, colors.red)
        } else if (ask.answered) {
            StatusLine(
                stringResource(R.string.ui_agent_ask_sent),
                DesignR.drawable.ic_check,
                colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun FieldRow(
    field: McpFormField,
    enabled: Boolean,
    onPick: () -> Unit,
    controls: @Composable () -> Unit
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val unset = stringResource(R.string.ui_mcp_form_not_set)
    val fills = stringResource(R.string.ui_mcp_form_fills)
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = if (field.current) 0.06f else 0.025f), RowShape)
            .border(
                1.dp,
                if (field.current) {
                    colors.orange.copy(
                        alpha = 0.55f
                    )
                } else {
                    colors.label.copy(alpha = 0.12f)
                },
                RowShape
            )
            .padding(horizontal = 10.dp, vertical = 9.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickableTarget(
                    remember { TouchTarget() },
                    remember { MutableInteractionSource() },
                    enabled && !field.current,
                    Role.Button,
                    onPick
                )
                .semantics {
                    stateDescription = field.value.ifEmpty { unset }
                    if (!field.current) contentDescription = "${field.label}, $fills"
                },
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                buildAnnotatedString {
                    append(field.label)
                    if (field.required) withStyle(SpanStyle(color = colors.orange)) { append(" *") }
                },
                modifier = Modifier.alignByBaseline(),
                style = typography.subheadline.copy(fontWeight = FontWeight.Medium),
                color = colors.label
            )
            Text(
                field.value.ifEmpty { unset },
                modifier = Modifier.weight(1f).alignByBaseline(),
                style = typography.subheadline,
                color = if (field.value.isEmpty()) colors.tertiaryLabel else colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        field.description?.let {
            Text(it, style = typography.caption1, color = colors.secondaryLabel)
        }
        if (field.current) controls()
        field.error?.let { Text(it, style = typography.caption1, color = colors.red) }
    }
}

@Composable
private fun TextControls(
    text: String,
    label: String,
    enabled: Boolean,
    focus: Boolean,
    onFocus: () -> Unit,
    onChange: (String) -> Unit,
    onSet: () -> Unit
) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.subheadline.copy(color = colors.label)
    val requester = remember { FocusRequester() }
    val takeFocus by rememberUpdatedState(onFocus)
    LaunchedEffect(focus) {
        if (!focus) return@LaunchedEffect
        takeFocus()
        requester.requestFocus()
    }
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        BasicTextField(
            value = text,
            onValueChange = { onChange(it.replace('\n', ' ').replace('\r', ' ').take(MAX_LENGTH)) },
            modifier = Modifier
                .weight(1f)
                .focusRequester(requester)
                .semantics { contentDescription = label },
            enabled = enabled,
            textStyle = style,
            singleLine = true,
            cursorBrush = SolidColor(colors.tint),
            keyboardOptions = KeyboardOptions(
                autoCorrectEnabled = false,
                imeAction = ImeAction.Done
            ),
            keyboardActions = KeyboardActions(onDone = { onSet() }),
            decorationBox = { field ->
                Box(
                    modifier = Modifier
                        .heightIn(min = 36.dp)
                        .background(colors.label.copy(alpha = 0.05f), FieldShape)
                        .border(1.dp, colors.orange.copy(alpha = 0.45f), FieldShape)
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    if (text.isEmpty()) {
                        Text(
                            stringResource(R.string.ui_mcp_form_placeholder),
                            style = style,
                            color = colors.placeholderText,
                            maxLines = 1
                        )
                    }
                    field()
                }
            }
        )
        McpFormButton(stringResource(R.string.ui_mcp_form_set), enabled, onClick = onSet)
    }
}
