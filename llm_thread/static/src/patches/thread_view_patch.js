/** @odoo-module **/

import { ThreadView } from "@mail/components/thread_view/thread_view";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";

/**
 * Patch ThreadView for LLM streaming scroll behavior
 */
patch(ThreadView.prototype, "llm_thread_view_patch", {
    setup() {
        this._super();
        this.llmStore = useService("llm.store");
    },

    get isLLMThread() {
        // ThreadView has threadView model prop
        // this.threadView is getter for model
        return this.threadView && this.threadView.thread && this.threadView.thread.model === "llm.thread";
    },

    get isStreaming() {
        if (!this.isLLMThread || !this.llmStore) return false;
        return this.llmStore.getStreamingStatus();
    },

    // Override internal scroll method or update logic?
    // ThreadView component might not have a public scrollToBottom method called by parent
    // But it has `useEffect` or similar internally to scroll on new messages.
    // If we want to force scroll during streaming:
    // We can use a hook or modify componentDidUpdate logic?
    // In OWL 1, `patched()` lifecycle method.

    patched() {
        this._super();
        if (this.isLLMThread && this.isStreaming) {
            // Force scroll to bottom lightly delayed
            // But ThreadView usually handles this if new messages arrive.
            // Streaming updates existing message content.
            // Does ThreadView auto-scroll on content change?
            // Maybe not.
            // We can trigger scroll here.
            // this.threadView.component might have scroll methods?
            // Actually ThreadView component itself has methods?
            // It has custom scroll management via MessageList.
            // We can't easily access MessageList instance ref?
            // this._messageListRef (step 181).
            // const messageList = this._messageListRef.comp;
            // if (messageList) messageList.scrollToBottom();

            // Wait, _messageListRef is private but we are patching prototype so we can access it within `patched`.
            if (this._messageListRef && this._messageListRef.comp) {
                // Throttle scroll?
                this._messageListRef.comp.scrollToBottom();
            }
        }
    }
});
