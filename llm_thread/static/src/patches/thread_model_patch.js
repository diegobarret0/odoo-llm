odoo.define('llm_thread.thread_model_patch', function (require) {
  "use strict";

  const { registerInstancePatchModel } = require('mail/static/src/model/model_core.js');

  registerInstancePatchModel('Thread', 'llm_thread.thread_model_patch', {
    // Odoo 15 Thread model patching
    // We can add methods or computed properties here

    // Example: computing if it's an LLM thread easier
    get isLLMThread() {
      return this.model === 'llm.thread';
    },

    // URL handling is tricky in v15 models as standard router handles it.
    // But we can try to patch if needed.
  });
});
