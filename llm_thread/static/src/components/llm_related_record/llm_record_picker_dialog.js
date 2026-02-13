/** @odoo-module **/

const { Component, hooks } = owl;
const { onMounted, useState } = hooks;
import { Dialog } from "@web/core/dialog/dialog";
import { useService } from "@web/core/utils/hooks";

/**
 * Dialog for picking a record to link to a thread
 * Extends Dialog to be compatible with Odoo 15 dialog service default pattern
 */
export class RecordPickerDialog extends Dialog {
  setup() {
    super.setup();
    this.state = useState({
      availableModels: [],
      selectedModel: "",
      searchQuery: "",
      searchResults: [],
      selectedRecord: null,
      isLoadingModels: false,
      isSearching: false,
    });

    this.orm = useService("orm");

    onMounted(() => this.loadAvailableModels());

    this.searchTimeout = null;

    // Bind methods for template use (auto-bound in OWL 1 mostly, but good practice)
    this.onModelChange = this.onModelChange.bind(this);
    this.onSearchInput = this.onSearchInput.bind(this);
    this.onSearchClick = this.onSearchClick.bind(this);
    this.onSearchKeydown = this.onSearchKeydown.bind(this);
    this.confirm = this.confirm.bind(this);
  }

  // ... copy logic from original ...

  async loadAvailableModels() {
    try {
      this.state.isLoadingModels = true;
      const result = await this.orm.searchRead(
        "ir.model",
        [
          ["transient", "=", false],
          ["model", "not in", ["mail.message", "mail.followers", "ir.attachment"]],
          ["access_ids", "!=", false],
        ],
        ["model", "name"],
        { limit: 100, order: "name" }
      );

      const commonModels = [
        "res.partner", "res.users", "sale.order", "purchase.order", "account.move",
        "project.project", "project.task", "crm.lead", "helpdesk.ticket",
        "hr.employee", "product.product", "product.template", "stock.picking",
        "mrp.production", "maintenance.request",
      ];

      const prioritizedModels = [];
      const otherModels = [];

      result.forEach((modelData) => {
        if (commonModels.includes(modelData.model)) {
          prioritizedModels.push(modelData);
        } else {
          otherModels.push(modelData);
        }
      });

      prioritizedModels.sort((a, b) => commonModels.indexOf(a.model) - commonModels.indexOf(b.model));
      this.state.availableModels = [...prioritizedModels, ...otherModels];
    } catch (error) {
      console.error("Error loading available models:", error);
      this.state.availableModels = [];
    } finally {
      this.state.isLoadingModels = false;
    }
  }

  onModelChange(ev) {
    this.state.selectedModel = ev.target.value;
    this.state.searchQuery = "";
    this.state.searchResults = [];
    this.state.selectedRecord = null;
  }

  onSearchInput(ev) {
    this.state.searchQuery = ev.target.value;
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.searchRecords();
    }, 300);
  }

  async searchRecords() {
    const query = this.state.searchQuery.trim();
    if (!this.state.selectedModel || query.length < 2) {
      this.state.searchResults = [];
      return;
    }

    try {
      this.state.isSearching = true;
      const result = await this.orm.call(
        this.state.selectedModel,
        "name_search",
        [query],
        { limit: 20 }
      );
      this.state.searchResults = result.map(([id, name]) => ({
        id, name, model: this.state.selectedModel
      }));
    } catch (e) {
      console.error(e);
      this.state.searchResults = [];
    } finally {
      this.state.isSearching = false;
    }
  }

  onSearchClick() {
    this.searchRecords();
  }

  onSearchKeydown(ev) {
    if (ev.key === 'Enter') this.searchRecords();
  }

  selectRecord(record) {
    this.state.selectedRecord = record;
  }

  isRecordSelected(record) {
    return this.state.selectedRecord?.id === record.id;
  }

  confirm() {
    if (this.state.selectedRecord) {
      this.props.onConfirm(
        this.state.selectedRecord.model,
        this.state.selectedRecord.id
      );
      this.close();
    }
  }

  get canConfirm() {
    return Boolean(this.state.selectedRecord);
  }
}

RecordPickerDialog.bodyTemplate = "llm_thread.RecordPickerDialogBody";
RecordPickerDialog.footerTemplate = "llm_thread.RecordPickerDialogFooter";
RecordPickerDialog.title = "Link Record to Chat";
RecordPickerDialog.size = "modal-lg";
