odoo.define('llm_thread.composer_patch', function (require) {
    "use strict";

    const Composer = require('mail/static/src/components/composer/composer.js');
    const { patch } = require('web.utils');
    const { useState } = owl.hooks;

    patch(Composer, 'llm_thread.composer_patch', {
        setup() {
            this._super();
            this.llmStore = this.env.services.llm_store;
        },

        get isLLMThread() {
            return this.props.composer.thread && this.props.composer.thread.model === 'llm.thread';
        },

        get isStreaming() {
            if (!this.isLLMThread || !this.llmStore) return false;
            return this.llmStore.isStreamingThread(this.props.composer.thread.id);
        },

        // ... other getters and methods ...

        async _sendMessage() {
            if (this.isLLMThread && this.llmStore) {
                // Custom sending logic for LLM
                // Note: Odoo 15 Composer uses _sendMessage usually
                const content = this.props.composer.textInputContent.trim();
                const attachments = this.props.composer.attachments;
                const attachmentIds = attachments.map(function (a) { return a.id; });

                if (!content && attachmentIds.length === 0) return;

                const threadId = this.props.composer.thread.id;

                // Clear composer (might need to check how to clear in v15)
                // this.props.composer.update({ textInputContent: '' });
                // But typically _sendMessage clears it if it returns true?
                // Or we call super and let it handle? 

                // For LLM, we want to intercept.
                // If we return, we might break the flow.
                // We should probably call the store and then clear.

                await this.llmStore.sendLLMMessage(threadId, content, attachmentIds);

                // Clear input
                this.props.composer.update({ textInputContent: '' });
                return;
            }
            return this._super.apply(this, arguments);
        },

        _onKeydown(ev) {
            if (this.isLLMThread) {
                if (ev.key === "Enter" && !ev.shiftKey && !this.isStreaming) {
                    ev.preventDefault();
                    this._sendMessage();
                    return;
                }
                if (ev.key === "Escape" && this.isStreaming) {
                    ev.preventDefault();
                    this.llmStore.stopStreaming(this.props.composer.thread.id);
                    return;
                }
            }
            return this._super.apply(this, arguments);
        }
    });
});
