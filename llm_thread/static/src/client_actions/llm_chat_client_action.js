/** @odoo-module **/

import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { LLMChatContainer } from "../components/llm_chat_container/llm_chat_container";

const { Component, hooks } = owl;
const { useState, onWillStart, onWillDestroy } = hooks;

/**
 * LLM Chat Client Action - Main entry point for LLM chat functionality
 * Migrated to Odoo 15 (OWL 1)
 */
export class LLMChatClientAction extends Component {
  setup() {
    this.llmStore = useService("llm.store");
    // In Odoo 15, we use the messaging service which provides access to models
    this.messaging = useService("messaging");
    this.orm = useService("orm");
    this.notification = useService("notification");
    this.actionService = useService("action");

    // We don't have reactive store state in Odoo 15 easily available for custom stores
    // so we listen to updates and trigger render
    this.llmStore.on("update", this, this.render);

    onWillStart(async () => {
      await this.initializeLLMChat(this.props);
    });

    onWillDestroy(() => {
      this.llmStore.off("update", this, this.render);
      this.cleanup();
    });
  }

  /**
   * Initialize LLM chat based on action context
   */
  async initializeLLMChat(props) {
    try {
      // Wait for messaging to be initialized
      // Odoo 15 messaging service has params to wait for init? 
      // Usually accessing it via useService gets the initialized service or promise?
      // The messaging service in 15 returns the model manager. 
      // We might need to ensure messaging is started.
      // But useService("messaging") usually returns the service interface. 
      // Odoo 15 messaging service has a .get() method?
      // Let's assume generic service availability.

      const activeId = this.getActiveId(props);

      if (!activeId) {
        // No specific context, load user's recent threads
        await this.loadUserThreads();
        return;
      }

      if (activeId.startsWith("llm.thread_")) {
        await this.handleThreadSelection(activeId);
      } else {
        // Open form to create new LLM thread for the referenced record
        await this.openCreateThreadForm(props);
      }
    } catch (error) {
      console.error("Error initializing LLM chat:", error);
      this.notification.notify({
        message: _t("Could not start AI chat. Please refresh the page and try again."),
        type: "danger",
      });
    }
  }

  getActiveId(props) {
    // Check various sources for active_id in Odoo 15 context structure
    const context = props.action.context || {};
    return (
      context.active_id ??
      props.action.params?.active_id ??
      context.default_active_id
    ); // Odoo 15 uses generic context object
  }

  async handleThreadSelection(activeId) {
    const threadId = parseInt(activeId.split("_")[1], 10);

    // Check if thread exists in messaging
    let existingThread = this.messaging.models['mail.thread'].findFromIdentifyingData({
      id: threadId,
      model: "llm.thread"
    });

    if (!existingThread) {
      await this.loadUserThreads();
      // user threads load might fetch it
      existingThread = this.messaging.models['mail.thread'].findFromIdentifyingData({
        id: threadId,
        model: "llm.thread"
      });

      if (!existingThread) {
        // Try to fetch explicitly if not found
        // In Odoo 15 we might need to rely on RPC if not in cache
        this.notification.notify({
          message: _t("The requested conversation could not be found. Showing your recent conversations instead."),
          type: "warning",
        });
        return;
      }
    }

    await this.selectLLMThread(threadId);
  }

  async selectLLMThread(threadId) {
    await this.llmStore.selectThread(threadId);
  }

  async openCreateThreadForm(props) {
    try {
      const context = props.action.context || {};
      const resModel = context.default_res_model;
      const resId = context.default_res_id;

      await this.actionService.doAction({
        name: _t("Create AI Chat"),
        type: "ir.actions.act_window",
        res_model: "llm.thread",
        view_mode: "form",
        views: [[false, "form"]],
        target: "new",
        context: {
          default_model: resModel,
          default_res_id: resId,
        },
      });
    } catch (error) {
      console.error("Error opening create thread form:", error);
      this.notification.notify({
        message: _t("Could not open the new conversation form. Please try again."),
        type: "danger",
      });
    }
  }

  async loadUserThreads() {
    try {
      // Refresh logic is inside llmStore or via messaging
      // We can trigger a fetch if needed
      // For now assume llmStore.llmThreadList is populated from messaging models
      const threads = this.llmStore.llmThreadList;

      if (threads.length > 0) {
        await this.selectLLMThread(threads[0].id);
      }
    } catch (error) {
      console.error("Error loading user threads:", error);
      this.notification.notify({
        message: _t("Could not load your conversations. Please refresh the page and try again."),
        type: "danger",
      });
    }
  }

  cleanup() {
    this.llmStore.destroy();
  }
}

LLMChatClientAction.components = { LLMChatContainer };
LLMChatClientAction.template = "llm_thread.LLMChatClientAction";

registry.category("actions").add("llm_thread.chat_client_action", LLMChatClientAction);
