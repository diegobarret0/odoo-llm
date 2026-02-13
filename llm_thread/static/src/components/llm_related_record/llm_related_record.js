/** @odoo-module **/

const { Component, hooks } = owl;
const { onMounted, useState } = hooks;
import { ConfirmationDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { RecordPickerDialog } from "./llm_record_picker_dialog";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";

/**
 * Component for linking Odoo records to LLM chat threads
 */
export class LLMRelatedRecord extends Component {
  setup() {
    this.state = useState({
      relatedRecordDisplayName: "",
      isLoading: false,
    });

    // Services
    this.orm = useService("orm");
    this.action = useService("action");
    this.dialog = useService("dialog");
    this.ui = useService("ui");
    this.llmStore = useService("llm.store"); // Pass store via service, though thread prop is simpler

    // Load display name on mount
    onMounted(() => this.loadRelatedRecordDisplayName());

    // Bind methods
    this.openRelatedRecord = this.openRelatedRecord.bind(this);
    this.openRecordPicker = this.openRecordPicker.bind(this);
    this.unlinkRecord = this.unlinkRecord.bind(this);
  }

  get hasRelatedRecord() {
    return Boolean(this.props.thread && this.props.thread.res_model && this.props.thread.res_id);
  }

  get isSmall() {
    return this.ui.isSmall;
  }

  async loadRelatedRecordDisplayName() {
    if (!this.hasRelatedRecord) {
      this.state.relatedRecordDisplayName = "";
      return;
    }

    try {
      this.state.isLoading = true;
      const result = await this.orm.read(
        this.props.thread.res_model,
        [this.props.thread.res_id],
        ["display_name"]
      );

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
    if (!this.props.thread.res_model) {
      return "fa-file-o";
    }

    const iconMap = {
      "res.partner": "fa-user",
      "res.users": "fa-user",
      "sale.order": "fa-shopping-cart",
      "purchase.order": "fa-shopping-bag",
      "account.move": "fa-file-text-o",
      "project.project": "fa-folder-open",
      "project.task": "fa-check-square-o",
      "helpdesk.ticket": "fa-ticket",
      "crm.lead": "fa-bullseye",
      "hr.employee": "fa-user-circle",
      "product.product": "fa-cube",
      "product.template": "fa-cubes",
      "stock.picking": "fa-truck",
      "mrp.production": "fa-cogs",
      "maintenance.request": "fa-wrench",
    };

    return iconMap[this.props.thread.res_model] || "fa-file-o";
  }

  async openRelatedRecord() {
    if (!this.hasRelatedRecord) return;

    try {
      await this.action.doAction({
        type: "ir.actions.act_window",
        res_model: this.props.thread.res_model,
        res_id: this.props.thread.res_id,
        views: [[false, "form"]],
        target: "current",
      });
    } catch (error) {
      console.error("Error opening related record:", error);
    }
  }

  openRecordPicker() {
    this.dialog.add(RecordPickerDialog, {
      title: _t("Link Record to Chat"),
      onConfirm: async (model, recordId) => {
        await this.linkRecord(model, recordId);
      },
    });
  }

  async linkRecord(model, recordId) {
    const success = await this.llmStore.linkRecordToThread(
      this.props.thread.id,
      model,
      recordId
    );

    if (success) {
      // Manually update local prop if needed or rely on parent update
      // Since props are immutable, we can't change local props.thread.
      // But props.thread refers to an object (from parent). Use careful mutation or rely on re-render.
      // llmStore logic should have updated backend.

      // We can update the thread object in place if it's the same reference 
      // passed from parent.
      if (this.props.thread) {
        this.props.thread.res_model = model;
        this.props.thread.res_id = recordId;
      }

      await this.loadRelatedRecordDisplayName();
    }
  }

  unlinkRecord() {
    if (!this.hasRelatedRecord) return;

    const recordName = this.state.relatedRecordDisplayName ||
      `${this.props.thread.res_model} #${this.props.thread.res_id}`;

    this.dialog.add(ConfirmationDialog, {
      title: _t("Unlink Record"),
      body: _t("Are you sure you want to unlink %s from this chat?", recordName),
      confirm: async () => {
        const success = await this.llmStore.unlinkRecordFromThread(this.props.thread.id);
        if (success) {
          if (this.props.thread) {
            this.props.thread.res_model = false;
            this.props.thread.res_id = false;
          }
          this.state.relatedRecordDisplayName = "";
        }
      },
      cancel: () => { },
    });
  }
}

LLMRelatedRecord.template = "llm_thread.LLMRelatedRecord";
LLMRelatedRecord.props = {
  thread: { type: Object, optional: true },
};
