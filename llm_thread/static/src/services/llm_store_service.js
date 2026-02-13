/** @odoo-module **/

import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";

const { EventBus } = owl.core || owl;

/**
 * LLM Store Service - Integrates with existing mail.store mechanism in Odoo 15
 * Adapts modern Odoo 18 patterns to Odoo 15's messaging service architecture
 */
export const llmStoreService = {
    dependencies: ["messaging", "rpc", "notification"],

    async start(env, { messaging, rpc, notification }) {
        // Create an EventBus for state modifications
        const llmStore = new EventBus();

        // State
        Object.assign(llmStore, {
            llmModels: new Map(),
            llmProviders: new Map(),
            llmTools: new Map(),
            streamingThreads: new Set(),
            eventSources: new Map(),
            pendingOpenInChatter: null,
            env: env,
        });

        // ----------------------------------------------------------------------
        // Computed Properties (Simulated as getters)
        // ----------------------------------------------------------------------

        Object.defineProperty(llmStore, "activeLLMThread", {
            get() {
                // In Odoo 15, active thread is often managed by Discuss app or context
                // We rely on messaging.discuss.thread if available
                if (!messaging.discuss) return null;
                const activeThread = messaging.discuss.thread;
                return activeThread && activeThread.model === "llm.thread" ? activeThread : null;
            }
        });

        Object.defineProperty(llmStore, "isLLMThread", {
            get() {
                return this.activeLLMThread !== null;
            }
        });

        Object.defineProperty(llmStore, "llmThreadList", {
            get() {
                // messaging.models['mail.thread'].all() returns all threads
                const allThreads = messaging.models['mail.thread'].all();
                return allThreads
                    .filter((thread) => thread.model === "llm.thread")
                    .sort((a, b) => new Date(b.lastInterestDateTime || 0) - new Date(a.lastInterestDateTime || 0));
            }
        });

        // ----------------------------------------------------------------------
        // Methods
        // ----------------------------------------------------------------------

        llmStore.ensureThreadLoaded = async function (threadId) {
            let thread = messaging.models['mail.thread'].findFromIdentifyingData({
                id: threadId,
                model: 'llm.thread'
            });

            if (thread) {
                return thread;
            }

            // Try to fetch it (Odoo 15 style)
            // We use channel_info or similar, but since it's a custom model,
            // we might need to rely on generic thread fetching or just creating it locally if we know it exists
            // For now, let's try to assume it should have been loaded by init_messaging
            console.warn(`Thread ${threadId} not found in messaging models`);
            return null;
        };

        llmStore.sendLLMMessage = async function (threadId, content, attachmentIds = []) {
            if (!threadId || (!content?.trim() && attachmentIds.length === 0)) {
                return;
            }

            try {
                await this.startLLMStreaming(threadId, content, attachmentIds);
            } catch (error) {
                console.error("Error sending LLM message:", error);
                notification.notify({
                    message: _t("Could not send your message. Please check your connection and try again."),
                    type: "danger",
                });
            }
        };

        llmStore.startLLMStreaming = async function (threadId, message, attachmentIds = []) {
            this.stopStreaming(threadId);

            this.streamingThreads.add(threadId);
            this.trigger('update'); // Notify UI

            try {
                let url = `/llm/thread/generate?thread_id=${threadId}`;
                if (message) {
                    url += `&message=${encodeURIComponent(message)}`;
                }
                if (attachmentIds.length > 0) {
                    url += `&attachment_ids=${attachmentIds.join(",")}`;
                }
                const eventSource = new EventSource(url);

                this.eventSources.set(threadId, eventSource);

                eventSource.onmessage = (event) => {
                    const data = JSON.parse(event.data);
                    this.handleStreamMessage(threadId, data);
                };

                eventSource.onerror = (error) => {
                    console.error("EventSource error:", error);
                    this.stopStreaming(threadId);
                    notification.notify({
                        message: _t("Lost connection to AI service. Please try sending your message again."),
                        type: "danger",
                    });
                };
            } catch (error) {
                console.error("Error starting stream:", error);
                this.stopStreaming(threadId);
                notification.notify({
                    message: _t("Could not start AI response. Please check your connection and try again."),
                    type: "danger",
                });
            }
        };

        llmStore.stopStreaming = function (threadId) {
            const eventSource = this.eventSources.get(threadId);
            if (eventSource) {
                eventSource.close();
                this.eventSources.delete(threadId);
            }
            this.streamingThreads.delete(threadId);
            this.trigger('update'); // Notify UI
        };

        llmStore.handleStreamMessage = function (threadId, data) {
            switch (data.type) {
                case "message_create": {
                    // Update Odoo 15 messaging store
                    // convertData expects data in specific format, ensuring compatibility
                    const messageData = messaging.models['mail.message'].convertData(data.message);
                    messaging.models['mail.message'].insert(messageData);
                    break;
                }

                case "message_chunk":
                case "message_update":
                    // Odoo 15 'insert' handles both creation and update
                    const msgData = messaging.models['mail.message'].convertData(data.message);
                    messaging.models['mail.message'].insert(msgData);
                    break;

                case "error":
                    console.error("Stream error:", data.error);
                    this.stopStreaming(threadId);
                    notification.notify({
                        message: data.error || _t("AI response error"),
                        type: "danger",
                    });
                    break;

                case "done":
                    this.stopStreaming(threadId);
                    break;

                case "tool_called":
                case "tool_succeeded":
                case "tool_failed":
                    console.log("[LLM] no-op event:", data.type);
                    break;

                default:
                    console.warn("Unknown stream message type:", data.type);
                    break;
            }
        };

        llmStore.loadLLMModels = async function () {
            try {
                const models = await rpc({
                    model: "llm.model",
                    method: "search_read",
                    domain: [["active", "=", true]],
                    fields: ["id", "name", "provider_id", "default", "model_use"],
                });

                models.forEach((model) => {
                    this.llmModels.set(model.id, model);
                });
                this.trigger('update');
            } catch (error) {
                console.warn("LLM models not available:", error.message);
            }
        };

        llmStore.loadLLMProviders = async function () {
            try {
                const providers = await rpc({
                    model: "llm.provider",
                    method: "search_read",
                    domain: [["active", "=", true]],
                    fields: ["id", "name", "service"],
                });

                providers.forEach((provider) => {
                    this.llmProviders.set(provider.id, provider);
                });
                this.trigger('update');
            } catch (error) {
                console.warn("LLM providers not available:", error.message);
            }
        };

        llmStore.loadLLMTools = async function () {
            try {
                const tools = await rpc({
                    model: "llm.tool",
                    method: "search_read",
                    domain: [["active", "=", true]],
                    fields: ["id", "name"],
                });

                tools.forEach((tool) => {
                    this.llmTools.set(tool.id, tool);
                });
                this.trigger('update');
            } catch (error) {
                console.warn("Error loading tools:", error);
            }
        };

        llmStore.selectThread = async function (threadId) {
            try {
                const thread = await this.ensureThreadLoaded(threadId);
                if (!thread) {
                    throw new Error("Thread not found or failed to load");
                }

                // In Odoo 15, we open a thread using messaging.openChat or discuss.openThread
                // If we are in Discuss app:
                if (messaging.discuss) {
                    messaging.discuss.openThread(thread);
                } else {
                    // Fallback using direct open functionality if available
                    // Or let the UI handle it via props
                }
            } catch (error) {
                console.error("Error selecting thread:", error);
                notification.notify({
                    message: _t("Could not load this conversation."),
                    type: "danger",
                });
            }
        };

        llmStore.createNewThread = async function ({ recordModel, recordId } = {}) {
            const firstProvider = this.getFirstAvailableProvider();
            const firstModel = this.getFirstAvailableModel();

            if (!firstProvider || !firstModel) {
                notification.notify({
                    message: _t("Please configure AI providers and models first."),
                    type: "danger",
                });
                return;
            }

            const threadData = {
                name: `Chat ${new Date().toLocaleString()}`,
                provider_id: firstProvider.id,
                model_id: firstModel.id,
            };

            if (recordModel && recordId) {
                threadData.model = recordModel;
                threadData.res_id = recordId;
            }

            try {
                const threadId = await rpc({
                    model: "llm.thread",
                    method: "create",
                    args: [threadData],
                });

                // Refresh messaging to get the new thread
                await messaging.rpc({ route: '/mail/init_messaging' }); // Brute force refresh or rely on bus

                // Wait a bit
                await new Promise(r => setTimeout(r, 500));

                // Select
                await this.selectThread(threadId);

            } catch (error) {
                console.error("Error creating thread:", error);
                notification.notify({
                    message: _t("Creating thread failed."),
                    type: "danger",
                });
            }
        };

        llmStore.getFirstAvailableProvider = function () {
            const providers = Array.from(this.llmProviders.values());
            return providers.length > 0 ? providers[0] : null;
        };

        llmStore.getFirstAvailableModel = function () {
            const models = Array.from(this.llmModels.values());
            return models.length > 0 ? models[0] : null;
        };

        llmStore.linkRecordToThread = async function (threadId, model, recordId) {
            try {
                await rpc({
                    model: "llm.thread",
                    method: "write",
                    args: [[threadId], { model: model, res_id: recordId }],
                });
                // Update local thread model if exists
                const thread = messaging.models['mail.thread'].findFromIdentifyingData({ id: threadId, model: 'llm.thread' });
                if (thread) {
                    thread.update({ model: model, res_id: recordId }); // Update might not accept arbitrary fields, carefully check Odoo 15 Thread model
                    // Odoo 15 Thread model doesn't have custom fields by default, might need to patch it or just ignore local update
                }
                notification.notify({
                    message: _t("Record linked successfully."),
                    type: "success",
                });
                return true;
            } catch (error) {
                notification.notify({
                    message: _t("Link failed."),
                    type: "danger",
                });
                return false;
            }
        };

        llmStore.unlinkRecordFromThread = async function (threadId) {
            try {
                await rpc({
                    model: "llm.thread",
                    method: "write",
                    args: [[threadId], { model: false, res_id: false }],
                });
                notification.notify({
                    message: _t("Record unlinked successfully."),
                    type: "success",
                });
                return true;
            } catch (e) { return false; }
        };

        llmStore.isStreamingThread = function (threadId) {
            return this.streamingThreads.has(threadId);
        };

        llmStore.getStreamingStatus = function () {
            if (this.activeLLMThread) {
                return this.isStreamingThread(this.activeLLMThread.id);
            }
            return false;
        };

        llmStore.destroy = function () {
            this.eventSources.forEach((es) => es.close());
            this.eventSources.clear();
            this.streamingThreads.clear();
        };

        // Initialize data
        await Promise.all([
            llmStore.loadLLMProviders(),
            llmStore.loadLLMModels(),
            llmStore.loadLLMTools()
        ]);

        return llmStore;
    }
};

registry.category("services").add("llm.store", llmStoreService);
