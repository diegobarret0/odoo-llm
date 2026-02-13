/** @odoo-module **/

import { Message } from "@mail/components/message/message";
import { patch } from "@web/core/utils/patch";
import { LLMToolMessage } from "../components/llm_tool_message/llm_tool_message";

/**
 * Patch Message component to add LLM styling and functionality
 */
patch(Message.prototype, "llm_message_patch", {
  get isLLMThread() {
    const message = this.messageView && this.messageView.message;
    const thread = message && message.originThread;
    return thread && thread.model === "llm.thread";
  },

  get classNames() {
    const classNames = this._super ? this._super() : "";
    if (this.isLLMThread && this.messageView.message.llm_role) {
      return `${classNames} o-llm-message o-llm-message-${this.messageView.message.llm_role}`;
    }
    return classNames;
  },

  get isToolMessage() {
    if (!this.isLLMThread) return false;
    const message = this.messageView.message;
    // Check if message is a tool message (role tool or has tool usage)
    return message.llm_role === "tool" || (message.body_json && message.body_json.tool_call_id);
  },

  get hasToolCalls() {
    if (!this.isLLMThread) return false;
    const message = this.messageView.message;
    return message.body_json && message.body_json.tool_calls && message.body_json.tool_calls.length > 0;
  }
});

// Patch components to include LLMToolMessage
Message.components = Object.assign({}, Message.components, { LLMToolMessage });
