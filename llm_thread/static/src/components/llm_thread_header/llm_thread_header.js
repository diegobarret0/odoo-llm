odoo.define('llm_thread.LLMThreadHeader', function (require) {
  "use strict";

  const { Component } = owl;
  const { useState, useRef } = owl.hooks;
  const LLMRelatedRecord = require('llm_thread.LLMRelatedRecord');

  class LLMThreadHeader extends Component {
    constructor() {
      super(...arguments);
      this.llmStore = this.env.services.llm_store;
      this.state = useState({
        isEditingName: false,
        pendingName: "",
      });
      this.nameInputRef = useRef("nameInput");
    }

    get activeThread() {
      // In Odoo 15 this might be passed as prop or retrieved from store
      return this.env.services.messaging && this.env.services.messaging.modelManager.get(this.props.threadLocalId);
      // OR simpler: use the store I created if possible, but the thread object itself is mixed with mail.thread
      // For now, let's assume it's passed as a prop or available via parent
      return this.props.thread;
    }

    get currentProvider() {
      if (!this.activeThread) return null;
      var providerId = this.activeThread.provider_id;
      // provider_id might be an array [id, name] or just id depending on how it's loaded
      var id = Array.isArray(providerId) ? providerId[0] : providerId;
      return this.llmStore.llmProviders.get(id);
    }

    get currentModel() {
      if (!this.activeThread) return null;
      var modelId = this.activeThread.model_id;
      var id = Array.isArray(modelId) ? modelId[0] : modelId;
      return this.llmStore.llmModels.get(id);
    }

    get availableProviders() {
      return Array.from(this.llmStore.llmProviders.values());
    }

    get availableModels() {
      if (!this.currentProvider) return [];
      var providerId = this.currentProvider.id;
      return Array.from(this.llmStore.llmModels.values()).filter(function (m) {
        var mProvId = Array.isArray(m.provider_id) ? m.provider_id[0] : m.provider_id;
        return mProvId === providerId;
      });
    }

    get currentTools() {
      // Implementation depends on how tool_ids are stored in v15 thread
      return [];
    }

    // ... methods for changing provider/model using rpc ...

    async selectProvider(providerId) {
      // RPC call to update thread
      // Then trigger update
    }

  }

  Object.assign(LLMThreadHeader, {
    components: { LLMRelatedRecord },
    template: 'llm_thread.LLMThreadHeader',
  });

  return LLMThreadHeader;
});
