odoo.define('llm_thread.chat_client_action', function (require) {
  "use strict";

  var AbstractAction = require('web.AbstractAction');
  var core = require('web.core');
  var ComponentWrapper = require('web.ComponentWrapper');
  var LLMChatContainer = require('llm_thread.LLMChatContainer');

  var LLMChatClientAction = AbstractAction.extend({
    template: 'llm_thread.LLMChatClientAction',

    start: function () {
      var self = this;
      this.llmStore = this.env.services.llm_store; // might need to access via call
      // Services in widgets are accessed via this.call usually, or this.env if patched

      // To pass props we need to verify LLMChatContainer props
      this.component = new ComponentWrapper(this, LLMChatContainer, {
        // props from action context
        recordModel: this.action.context && this.action.context.default_model,
        recordId: this.action.context && this.action.context.default_res_id,
      });
      return this.component.mount(this.el).then(function () {
        // Initialize logic if needed
      });
    },

    destroy: function () {
      if (this.component) {
        this.component.destroy();
      }
      this._super.apply(this, arguments);
    }
  });

  core.action_registry.add('llm_thread.chat_client_action', LLMChatClientAction);

  return LLMChatClientAction;
});
