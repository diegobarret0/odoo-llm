odoo.define('llm_thread.LLMChatContainer', function (require) {
  "use strict";

  const components = {
    Thread: require('mail/static/src/components/thread/thread.js'),
    Composer: require('mail/static/src/components/composer/composer.js'),
    LLMThreadHeader: require('llm_thread.LLMThreadHeader'),
  };

  const { Component } = owl;
  const { useState, useRef } = owl.hooks;
  const useStore = require('mail/static/src/component_hooks/use_store/use_store.js');

  class LLMChatContainer extends Component {
    constructor() {
      super(...arguments);
      this.state = useState({
        isSidebarCollapsed: false,
        isMobileSidebarVisible: false,
      });
      this.llmService = this.env.services.llm_store;
      // Odoo 15 messaging store hook
      this.store = useStore();
    }

    get activeThread() {
      // Access active thread from messaging store
      return this.store.discuss.thread;
    }

    get hasActiveThread() {
      return this.activeThread && this.activeThread.model === 'llm.thread';
    }
  }

  Object.assign(LLMChatContainer, {
    components: components,
    template: 'llm_thread.LLMChatContainer',
  });

  return LLMChatContainer;
});
