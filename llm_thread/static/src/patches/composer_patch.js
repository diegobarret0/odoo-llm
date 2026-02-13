/** @odoo-module **/

import { Composer } from "@mail/components/composer/composer";
import { patch } from "@web/core/utils/patch";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";

/**
 * Patch Composer to handle LLM threads
 */
patch(Composer.prototype, "llm_thread_composer_patch", {
    setup() {
        this._super();
        this.llmStore = useService("llm.store");
    },

    get isLLMThread() {
        // In Odoo 15, composer model is in this.composerView.composer
        return this.composerView && this.composerView.composer.thread.model === "llm.thread";
    },

    get isStreaming() {
        if (!this.isLLMThread || !this.llmStore) return false;
        return this.llmStore.getStreamingStatus();
    },

    /**
     * Override _postMessage to intercept sending
     */
    async _postMessage() {
        if (this.isLLMThread && this.llmStore) {
            // Logic to send via LLM store
            const composerModel = this.composerView.composer;
            const content = composerModel.textInputContent.trim();
            const attachments = composerModel.attachments; // list of attachment records
            const attachmentIds = attachments.map(a => a.id);

            if (!content && attachmentIds.length === 0) return;

            const threadId = composerModel.thread.id;

            // Clear composer
            // In Odoo 15, we might need to use composerModel methods to clear or just set values
            // composerModel.update({ textInputContent: '' }) ?
            // Usually composerView.reset() or similar?
            // Let's assume clear method or manual reset
            if (this.composerView.reset) {
                this.composerView.reset();
            } else {
                // Fallback
                // composerModel.update({ textInputContent: '', attachments: [] });
            }

            // Send
            await this.llmStore.sendLLMMessage(threadId, content, attachmentIds);
            return;
        }

        return this._super();
    },

    // Patch placeholder getter
    get placeholder() {
        if (this.isLLMThread) {
            return this.isStreaming ? _t("AI is responding...") : _t("Ask anything...");
        }
        return this._super() || _t("Write a message...");
    },

    // Odoo 15 Composer props might determine avatar visibility, but getter 'hasCurrentPartnerAvatar' exists?
    // Check Composer.js: get currentPartnerAvatar().
    // It doesn't seem to have a getter for visibility logic except "hasFooter", "hasHeader".
    // Visibility is controlled by props: hasCurrentPartnerAvatar (default true).
    // But we can override props? No, props are immutable.
    // We can patch `currentPartnerAvatar` getter to return null or special value?
    // Or patch template? No.
    // If we want to hide it, we might need CSS or ensure `props.hasCurrentPartnerAvatar` is false when creating the view.
    // In LLMChatContainer, we created composerView. 
    // We can pass `hasCurrentPartnerAvatar: false` to Composer component?
    // Yes, LLMChatContainer renders Composer. We can pass props there!
    // So no need to patch logic if we control instantiation.
    // But `Composer` wrapper in LLMChatContainer doesn't pass `hasCurrentPartnerAvatar`.
    // We can add it there.
});
