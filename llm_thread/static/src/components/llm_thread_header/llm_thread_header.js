/** @odoo-module **/

const { Component, hooks } = owl;
const { useRef, useState, onMounted, onWillUnmount } = hooks;
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";
import { LLMRelatedRecord } from "../llm_related_record/llm_related_record";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";

/**
 * Thread Header Component
 * Displays thread name and provides dropdowns for provider/model/tool selection
 */
export class LLMThreadHeader extends Component {
  setup() {
    this.llmStore = useService("llm.store");
    this.messaging = useService("messaging");
    this.orm = useService("orm");
    this.notification = useService("notification");

    // Local state
    this.state = useState({
      isEditingName: false,
      pendingName: "",
      modelSearchQuery: "",
      isLoadingUpdate: false,
    });

    // Refs
    this.nameInputRef = useRef("nameInput");

    // Listen to store updates to re-render when data changes
    this.onStoreUpdate = () => this.render();
    onMounted(() => {
      this.llmStore.on("update", this, this.onStoreUpdate);
    });
    onWillUnmount(() => {
      this.llmStore.off("update", this, this.onStoreUpdate);
    });
  }

  /**
   * Get the active thread from props or store
   */
  get activeThread() {
    return this.props.thread || (this.messaging.discuss && this.messaging.discuss.thread);
  }

  /**
   * Check if we have an active LLM thread
   */
  get hasActiveThread() {
    return this.activeThread && this.activeThread.model === "llm.thread";
  }

  /**
   * Get current provider
   */
  get currentProvider() {
    if (!this.hasActiveThread) return null;
    const providerId = this.activeThread.provider_id;
    // provider_id might be ID or record/object depending on how it's loaded in Odoo 15
    // Usually in messaging models, many2one fields are relations.
    // But since llm.thread is custom, how is it loaded in messaging?
    // We assume we fetched it or it's just raw data if not fully modelled in messaging.
    // If we rely on llmStore.llmProviders map, we need the ID.
    const id = (providerId && providerId[0]) || providerId; // Handle [id, name] or id
    return this.llmStore.llmProviders.get(id);
  }

  /**
   * Get current model
   */
  get currentModel() {
    if (!this.hasActiveThread) return null;
    const modelId = this.activeThread.model_id;
    const id = (modelId && modelId[0]) || modelId;
    return this.llmStore.llmModels.get(id);
  }

  /**
   * Get available providers
   */
  get availableProviders() {
    return Array.from(this.llmStore.llmProviders.values());
  }

  /**
   * Get available models for current provider
   */
  get availableModels() {
    if (!this.currentProvider) return [];

    const models = Array.from(this.llmStore.llmModels.values()).filter(
      (model) => {
        const modelProviderId = Array.isArray(model.provider_id)
          ? model.provider_id[0]
          : model.provider_id;
        return modelProviderId === this.currentProvider.id;
      }
    );

    if (this.state.modelSearchQuery) {
      const query = this.state.modelSearchQuery.toLowerCase();
      return models.filter((model) => model.name.toLowerCase().includes(query));
    }

    return models;
  }

  /**
   * Get current tools
   */
  get currentTools() {
    if (!this.hasActiveThread) return [];

    // tool_ids might be array of IDs
    const toolIds = this.activeThread.tool_ids || [];
    return toolIds.map(id => this.llmStore.llmTools.get(id)).filter(Boolean);
  }

  /**
   * Get available tools
   */
  get availableTools() {
    return Array.from(this.llmStore.llmTools.values());
  }

  // ... rest of method logic logic adapted to Odoo 15 ...

  startEditingName() {
    this.state.isEditingName = true;
    this.state.pendingName = this.activeThread.name || "";
    // setTimeout for focus
    setTimeout(() => {
      const el = this.nameInputRef.el;
      if (el) {
        el.focus();
        el.select();
      }
    }, 0);
  }

  async saveThreadName() {
    if (!this.state.pendingName.trim()) {
      this.notification.notify({ message: _t("Please enter a name."), type: "warning" });
      return;
    }

    try {
      this.state.isLoadingUpdate = true;
      await this.orm.write("llm.thread", [this.activeThread.id], { name: this.state.pendingName.trim() });

      // Update local thread model manually if possible since we don't have auto-refresh
      if (this.activeThread.update) {
        this.activeThread.update({ name: this.state.pendingName.trim() });
      } else {
        // Fallback: mutate object if it's just data
        this.activeThread.name = this.state.pendingName.trim();
      }

      this.state.isEditingName = false;
    } catch (e) {
      console.error(e);
      this.notification.notify({ message: _t("Update failed."), type: "danger" });
    } finally {
      this.state.isLoadingUpdate = false;
    }
  }

  cancelEditingName() {
    this.state.isEditingName = false;
  }

  onNameInputKeydown(ev) {
    if (ev.key === "Enter") {
      ev.preventDefault();
      this.saveThreadName();
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      this.cancelEditingName();
    }
  }

  async selectProvider(provider) {
    if (provider.id === this.currentProvider?.id) return;
    try {
      this.state.isLoadingUpdate = true;
      // Logic to find default model
      const models = Array.from(this.llmStore.llmModels.values()).filter(m =>
        (Array.isArray(m.provider_id) ? m.provider_id[0] : m.provider_id) === provider.id
      );
      const defaultModel = models.find(m => m.is_default) || models[0];

      const vals = { provider_id: provider.id };
      if (defaultModel) vals.model_id = defaultModel.id;

      await this.orm.write("llm.thread", [this.activeThread.id], vals);

      // Local update
      if (this.activeThread.update) {
        this.activeThread.update(vals);
      } else {
        this.activeThread.provider_id = provider.id;
        if (defaultModel) this.activeThread.model_id = defaultModel.id;
      }
      this.render(); // force render
    } catch (e) {
      this.notification.notify({ message: _t("Update failed."), type: "danger" });
    } finally {
      this.state.isLoadingUpdate = false;
    }
  }

  async selectModel(model) {
    if (model.id === this.currentModel?.id) return;
    try {
      this.state.isLoadingUpdate = true;
      await this.orm.write("llm.thread", [this.activeThread.id], { model_id: model.id });

      if (this.activeThread.update) {
        this.activeThread.update({ model_id: model.id });
      } else {
        this.activeThread.model_id = model.id;
      }
      this.state.modelSearchQuery = "";
      this.render();
    } catch (e) {
      this.notification.notify({ message: _t("Update failed."), type: "danger" });
    } finally {
      this.state.isLoadingUpdate = false;
    }
  }

  onModelSearchInput(ev) {
    this.state.modelSearchQuery = ev.target.value;
  }

  clearModelSearch() {
    this.state.modelSearchQuery = "";
  }

  async toggleTool(tool) {
    // similar logic
    try {
      this.state.isLoadingUpdate = true;
      const currentIds = this.activeThread.tool_ids || [];
      const newIds = currentIds.includes(tool.id)
        ? currentIds.filter(id => id !== tool.id)
        : [...currentIds, tool.id];

      await this.orm.write("llm.thread", [this.activeThread.id], { tool_ids: [[6, 0, newIds]] });

      if (this.activeThread.update) {
        this.activeThread.update({ tool_ids: newIds });
      } else {
        this.activeThread.tool_ids = newIds;
      }
      this.render();
    } catch (e) {
      this.notification.notify({ message: _t("Update failed."), type: "danger" });
    } finally {
      this.state.isLoadingUpdate = false;
    }
  }

  isToolSelected(tool) {
    if (!this.hasActiveThread) return false;
    const ids = this.activeThread.tool_ids || [];
    return ids.includes(tool.id);
  }
}

LLMThreadHeader.template = "llm_thread.LLMThreadHeader";
LLMThreadHeader.components = { Dropdown, DropdownItem, LLMRelatedRecord };
LLMThreadHeader.props = {
  thread: { type: Object, optional: true },
};
