odoo.define('llm_thread.open_chatter_action', function (require) {
  "use strict";

  var core = require('web.core');
  var _t = core._t;

  function openChatterAction(parent, action) {
    var params = action.params || {};
    var thread_id = params.thread_id;
    var model = params.model;
    var res_id = params.res_id;

    if (!thread_id || !model || !res_id) {
      parent.do_warn(_t("Error"), _t("Could not open AI chat. Required information is missing."));
      return;
    }

    // Trigger event on core bus to notify LLM store
    core.bus.trigger('llm:pending_open_chatter', {
      threadId: thread_id,
      model: model,
      resId: res_id,
      autoGenerate: true
    });

    return parent.do_action({
      type: 'ir.actions.act_window',
      res_model: model,
      res_id: res_id,
      views: [[false, 'form']],
      target: 'current',
    });
  }

  core.action_registry.add('llm_open_chatter', openChatterAction);
});
