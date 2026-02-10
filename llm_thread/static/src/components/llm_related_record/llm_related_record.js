odoo.define('llm_thread.LLMRelatedRecord', function (require) {
  "use strict";

  const { Component } = owl;
  const { useState, onMounted } = owl.hooks;
  const Dialog = require('web.Dialog');
  const core = require('web.core');
  const _t = core._t;

  // We'll need to implement or mock RecordPickerDialog
  // const RecordPickerDialog = require('llm_thread.RecordPickerDialog');

  class LLMRelatedRecord extends Component {
    constructor() {
      super(...arguments);
      this.state = useState({
        relatedRecordDisplayName: "",
        isLoading: false,
      });
      this.llmStore = this.env.services.llm_store;
      this.orm = this.env.services.rpc; // Use rpc service or raw rpc
    }

    mounted() {
      this.loadRelatedRecordDisplayName();
    }

    get hasRelatedRecord() {
      return Boolean(this.props.thread.res_model && this.props.thread.res_id);
    }

    async loadRelatedRecordDisplayName() {
      if (!this.hasRelatedRecord) {
        this.state.relatedRecordDisplayName = "";
        return;
      }

      try {
        this.state.isLoading = true;
        const result = await this.env.services.rpc({
          model: this.props.thread.res_model,
          method: 'read',
          args: [[this.props.thread.res_id], ['display_name']],
        });

        if (result && result.length > 0) {
          this.state.relatedRecordDisplayName = result[0].display_name;
        }
      } catch (error) {
        console.error("Error loading related record display name:", error);
        this.state.relatedRecordDisplayName = "";
      } finally {
        this.state.isLoading = false;
      }
    }

    getRecordIcon() {
      // Simplified icon logic
      return "fa-file-o";
    }

    async openRelatedRecord() {
      if (!this.hasRelatedRecord) return;

      this.trigger('do-action', {
        action: {
          type: 'ir.actions.act_window',
          res_model: this.props.thread.res_model,
          res_id: this.props.thread.res_id,
          views: [[false, 'form']],
          target: 'current',
        }
      });
    }

    openRecordPicker() {
      // Placeholder for record picker
      alert("Record picker not yet implemented for Odoo 15");
    }

    unlinkRecord() {
      if (!this.hasRelatedRecord) return;
      var self = this;
      Dialog.confirm(this, _t("Are you sure you want to unlink this record?"), {
        confirm_callback: function () {
          // Call store to unlink
          // self.llmStore.unlinkRecordFromThread...
        }
      });
    }
  }

  Object.assign(LLMRelatedRecord, {
    template: 'llm_thread.LLMRelatedRecord',
    props: {
      thread: { type: Object },
    }
  });

  return LLMRelatedRecord;
});
