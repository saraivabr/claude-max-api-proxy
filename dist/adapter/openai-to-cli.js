/**
 * Converts OpenAI chat request format to Claude CLI input
 */
const MODEL_MAP = {
    // Specific versions (preferred)
    "claude-sonnet-4-6": "claude-sonnet-4-6",
    "claude-haiku-4-5": "claude-haiku-4-5",
    "claude-opus-4-5": "claude-opus-4-5",
    // Generic names -> specific versions
    "claude-sonnet-4": "claude-sonnet-4-6",
    "claude-haiku-4": "claude-haiku-4-5",
    "claude-opus-4": "claude-opus-4-5",
    // With provider prefix
    "claude-code-cli/claude-sonnet-4-6": "claude-sonnet-4-6",
    "claude-code-cli/claude-haiku-4-5": "claude-haiku-4-5",
    "claude-code-cli/claude-sonnet-4": "claude-sonnet-4-6",
    "claude-code-cli/claude-haiku-4": "claude-haiku-4-5",
    "claude-code-cli/claude-opus-4": "claude-opus-4-5",
    // claude-max prefix (OpenClaw)
    "claude-max/claude-sonnet-4-6": "claude-sonnet-4-6",
    "claude-max/claude-haiku-4-5": "claude-haiku-4-5",
    "claude-max/claude-opus-4-5": "claude-opus-4-5",
    // Short aliases
    "sonnet": "claude-sonnet-4-6",
    "haiku": "claude-haiku-4-5",
    "opus": "claude-opus-4-5",
};

/**
 * Extract Claude model alias from request model string
 */
export function extractModel(model) {
    if (MODEL_MAP[model]) {
        return MODEL_MAP[model];
    }
    const stripped = model.replace(/^(claude-code-cli|claude-max)\//, "");
    if (MODEL_MAP[stripped]) {
        return MODEL_MAP[stripped];
    }
    // Default to sonnet-4-6
    return "claude-sonnet-4-6";
}

/**
 * Extract plain text from OpenAI content field.
 * Handles both string and array formats:
 *   - string: "hello"
 *   - array:  [{type:"text", text:"hello"}, ...]
 */
function extractTextContent(c) {
    if (Array.isArray(c)) return c.filter(p => p && p.type === 'text').map(p => p.text || '').join('\n');
    return c || '';
}

/**
 * Convert OpenAI messages array to a single prompt string for Claude CLI
 */
export function messagesToPrompt(messages) {
    const parts = [];
    for (const msg of messages) {
        const text = extractTextContent(msg.content);
        switch (msg.role) {
            case "system":
                parts.push(`<system>\n${text}\n</system>\n`);
                break;
            case "user":
                parts.push(text);
                break;
            case "assistant":
                parts.push(`<previous_response>\n${text}\n</previous_response>\n`);
                break;
        }
    }
    return parts.join("\n").trim();
}

/**
 * Convert OpenAI chat request to CLI input format
 */
export function openaiToCli(request) {
    return {
        prompt: messagesToPrompt(request.messages),
        model: extractModel(request.model),
        sessionId: request.user,
    };
}
//# sourceMappingURL=openai-to-cli.js.map
