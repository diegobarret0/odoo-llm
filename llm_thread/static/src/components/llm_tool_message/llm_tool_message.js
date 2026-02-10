odoo.define('llm_thread.LLMToolMessage', function (require) {
  "use strict";

  const { Component } = owl;
  const { useState } = owl.hooks;
  const core = require('web.core');
  const _t = core._t;

  class LLMToolMessage extends Component {
    constructor() {
      super(...arguments);
      this.state = useState({
        showArgs: false,
        showResult: false,
      });
    }

    get toolData() {
      return this.props.message.body_json || {};
    }

    get toolName() {
      return this.toolData.tool_name || _t("Unknown Tool");
    }

    get status() {
      return this.toolData.status || "unknown";
    }

    get isSuccess() {
      return this.status === "completed";
    }

    get isError() {
      return this.status === "error";
    }

    get argumentsFormatted() {
      const args = this.toolData.arguments || {};
      return JSON.stringify(args, null, 2);
    }

    get resultFormatted() {
      if (this.isError) {
        return this.toolData.error || _t("Unknown error");
      }
      const result = this.toolData.result;
      if (typeof result === "string") {
        return result;
      }
      return JSON.stringify(result, null, 2);
    }

    toggleArgs() {
      this.state.showArgs = !this.state.showArgs;
    }

    toggleResult() {
      this.state.showResult = !this.state.showResult;
    }
  }

  Object.assign(LLMToolMessage, {
    template: 'llm_thread.LLMToolMessage',
    props: {
      message: { type: Object },
    }
  });

  return LLMToolMessage;
});
