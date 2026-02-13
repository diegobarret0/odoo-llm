/** @odoo-module **/

const { Component, hooks } = owl;
const { onMounted, onWillUnmount, useState, useRef } = hooks;
import { useService } from "@web/core/utils/hooks";
import { ThreadView } from "@mail/components/thread_view/thread_view";
import { Composer } from "@mail/components/composer/composer";
import { LLMThreadHeader } from "../llm_thread_header/llm_thread_header";

/**
 * Main Container for LLM Chat
 * Manages Sidebar, ThreadView, and Composer
 */
export class LLMChatContainer extends Component {
  setup() {
    this.llmStore = useService("llm.store");
    this.messaging = useService("messaging");
    this.action = useService("action");
    this.ui = useService("ui");
    this.notification = useService("notification");

    this.state = useState({
      isSidebarCollapsed: false, // Default open or based on props
      isMobileSidebarVisible: false,
    });

    this.threadScrollableRef = useRef("threadScrollable");

    // Listen to store updates
    this.onStoreUpdate = () => this.render();
    onMounted(() => {
      this.llmStore.on("update", this, this.onStoreUpdate);
    });
    onWillUnmount(() => {
      this.llmStore.off("update", this, this.onStoreUpdate);
    });
  }

  get activeThread() {
    // We rely on llmStore's computation or messaging directly
    // If llmStore.activeLLMThread uses messaging.discuss.thread, we use that.
    return this.llmStore.activeLLMThread;
  }

  get threadViewLocalId() {
    const thread = this.activeThread;
    if (!thread) return undefined;

    // Create/Update ThreadView model
    // We can configure it to NOT show the searching/composer inside if we render it outside
    // But standard ThreadView might expect composer inside to handle scroll properly?
    // In this custom UI, we render Composer *below* ThreadView (sticky footer).
    // So ThreadView should probably not have composer.
    const threadView = this.messaging.models['mail.thread_view'].insert({
      thread: thread,
      hasComposer: false, // We render external composer
      hasComposerCurrentPartnerAvatar: false, // disable internal composer features
    });
    return threadView.localId;
  }

  get composerViewLocalId() {
    const thread = this.activeThread;
    if (!thread) return undefined;

    // Create/Update ComposerView model
    const composerView = this.messaging.models['mail.composer_view'].insert({
      thread: thread,
      composer: {
        thread: thread,
        // Ensure we don't start with attachments if not needed
      },
      // View options
    });
    return composerView.localId;
  }

  get isSmall() {
    return this.ui.isSmall;
  }

  // Sidebar Management

  toggleSidebar() {
    this.state.isSidebarCollapsed = !this.state.isSidebarCollapsed;
  }

  toggleMobileSidebar() {
    this.state.isMobileSidebarVisible = !this.state.isMobileSidebarVisible;
  }

  async selectThread(threadId) {
    if (this.isSmall) {
      this.state.isMobileSidebarVisible = false;
    }
    await this.llmStore.selectThread(threadId);
  }

  async createNewThread() {
    if (this.isSmall) {
      this.state.isMobileSidebarVisible = false;
    }
    // Pass current context logic if needed, or rely on store's default
    // We might want to link to current record if props provided
    const props = this.props.action && this.props.action.context; // Check if props.action is passed from ClientAction
    // Actually client action renders this component and passes t-props="props".
    // So this.props contains action info.

    const recordModel = this.props.action?.context?.default_res_model || this.props.action?.context?.active_model;
    const recordId = this.props.action?.context?.default_res_id || this.props.action?.context?.active_id;

    await this.llmStore.createNewThread({ recordModel, recordId });
  }

  // Formatting utils
  formatDate(date) {
    if (!date) return "";
    // Odoo 15 usage of moment or native date
    // date is usually a moment object or string.
    // If using moment (standard in Odoo 15 web):
    return moment(date).format("MMM D");
  }
}

LLMChatContainer.template = "llm_thread.LLMChatContainer";
LLMChatContainer.components = { ThreadView, Composer, LLMThreadHeader };
LLMChatContainer.props = {
  action: { type: Object, optional: true },
  // other props passed by client action
};
