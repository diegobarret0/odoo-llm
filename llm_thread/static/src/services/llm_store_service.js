odoo.define('llm_thread.store_service', function (require) {
    "use strict";

    var core = require('web.core');
    var rpc = require('web.rpc');
    var _t = core._t;
    var AbstractService = require('web.AbstractService');

    var LLMStoreService = AbstractService.extend({
        dependencies: [],

        /**
         * @override
         */
        start: function () {
            this.llmModels = new Map();
            this.llmProviders = new Map();
            this.llmTools = new Map();
            this.streamingThreads = new Set();
            this.eventSources = new Map();
            this.pendingOpenInChatter = null;

            // Allow components to listen to store changes
            this.bus = new core.Bus();

            // Listen to global open requests
            core.bus.on('llm:pending_open_chatter', this, this.setPendingOpenInChatter);

            return this._initialize();
        },

        _initialize: function () {
            var self = this;
            return Promise.all([
                this.loadLLMProviders(),
                this.loadLLMModels(),
                this.loadLLMTools()
            ]).then(function () {
                self.isReady = true;
                self.bus.trigger('update');
            });
        },

        loadLLMModels: function () {
            var self = this;
            return rpc.query({
                model: 'llm.model',
                method: 'search_read',
                args: [[['active', '=', true]], ['id', 'name', 'provider_id', 'default', 'model_use']],
            }).then(function (models) {
                models.forEach(function (model) {
                    self.llmModels.set(model.id, model);
                });
            }).catch(function (error) {
                console.warn("LLM models not available", error);
            });
        },

        loadLLMProviders: function () {
            var self = this;
            return rpc.query({
                model: 'llm.provider',
                method: 'search_read',
                args: [[['active', '=', true]], ['id', 'name', 'service']],
            }).then(function (providers) {
                providers.forEach(function (provider) {
                    self.llmProviders.set(provider.id, provider);
                });
            }).catch(function (error) {
                console.warn("LLM providers not available", error);
            });
        },

        loadLLMTools: function () {
            var self = this;
            return rpc.query({
                model: 'llm.tool',
                method: 'search_read',
                args: [[['active', '=', true]], ['id', 'name']],
            }).then(function (tools) {
                tools.forEach(function (tool) {
                    self.llmTools.set(tool.id, tool);
                });
            });
        },

        // --- Streaming & Messaging ---

        sendLLMMessage: function (threadId, content, attachmentIds) {
            attachmentIds = attachmentIds || [];
            if (!threadId || (!content && !content.trim() && attachmentIds.length === 0)) {
                return Promise.resolve();
            }
            return this.startLLMStreaming(threadId, content, attachmentIds);
        },

        startLLMStreaming: function (threadId, message, attachmentIds) {
            var self = this;
            this.stopStreaming(threadId);
            this.streamingThreads.add(threadId);
            this.bus.trigger('streaming_status', { threadId: threadId, streaming: true });

            try {
                var url = '/llm/thread/generate?thread_id=' + threadId;
                if (message) {
                    url += '&message=' + encodeURIComponent(message);
                }
                if (attachmentIds && attachmentIds.length > 0) {
                    url += '&attachment_ids=' + attachmentIds.join(",");
                }

                var eventSource = new EventSource(url);
                this.eventSources.set(threadId, eventSource);

                eventSource.onmessage = function (event) {
                    var data = JSON.parse(event.data);
                    self.handleStreamMessage(threadId, data);
                };

                eventSource.onerror = function (error) {
                    console.error("EventSource error:", error);
                    self.stopStreaming(threadId);
                    self.do_notify(_t("Error"), _t("Lost connection to AI service."), true);
                };

            } catch (error) {
                console.error("Error starting stream:", error);
                this.stopStreaming(threadId);
            }
            return Promise.resolve();
        },

        stopStreaming: function (threadId) {
            var eventSource = this.eventSources.get(threadId);
            if (eventSource) {
                eventSource.close();
                this.eventSources.delete(threadId);
            }
            if (this.streamingThreads.has(threadId)) {
                this.streamingThreads.delete(threadId);
                this.bus.trigger('streaming_status', { threadId: threadId, streaming: false });
            }
        },

        handleStreamMessage: function (threadId, data) {
            // In Odoo 15, we might need to manually add messages to the messaging system
            // or let the bus update them.
            // But since we are streaming, we might need to trigger events for the UI.
            if (data.type === 'message_create' || data.type === 'message_chunk' || data.type === 'message_update') {
                // Trigger event for components to handle (e.g. ChatContainer)
                this.bus.trigger('new_message_data', { threadId: threadId, data: data });
            } else if (data.type === 'error') {
                this.do_notify(_t("Error"), data.error || _t("AI response error"), true);
                this.stopStreaming(threadId);
            } else if (data.type === 'done') {
                this.stopStreaming(threadId);
            }
        },

        isStreamingThread: function (threadId) {
            return this.streamingThreads.has(threadId);
        },

        setPendingOpenInChatter: function (data) {
            this.pendingOpenInChatter = data;
        },

        consumePendingOpenInChatter: function (model, resId) {
            var pending = this.pendingOpenInChatter;
            if (pending && pending.model === model && pending.resId === resId) {
                this.pendingOpenInChatter = null;
                return pending;
            }
            return null;
        },

        // --- Thread Management ---

        createNewThread: function (options) {
            options = options || {};
            var self = this;
            var provider = this.getFirstAvailableProvider();
            var model = this.getFirstAvailableModel();

            if (!provider || !model) {
                this.do_notify(_t("Configuration Error"), _t("No AI provider or model configured."), true);
                return Promise.reject();
            }

            var threadData = {
                name: 'Chat ' + new Date().toLocaleString(),
                provider_id: provider.id,
                model_id: model.id,
            };

            if (options.recordModel && options.recordId) {
                threadData.model = options.recordModel;
                threadData.res_id = options.recordId;
            }

            return rpc.query({
                model: 'llm.thread',
                method: 'create',
                args: [threadData],
            }).then(function (threadId) {
                // Open the thread
                self.bus.trigger('thread_created', threadId);
                return threadId;
            });
        },

        getFirstAvailableProvider: function () {
            var iter = this.llmProviders.values();
            var res = iter.next();
            return res.value || null;
        },

        getFirstAvailableModel: function () {
            var iter = this.llmModels.values();
            var res = iter.next();
            return res.value || null;
        },

        destroy: function () {
            this.eventSources.forEach(function (es) { es.close(); });
            this.eventSources.clear();
            this._super.apply(this, arguments);
        }
    });

    core.serviceRegistry.add('llm_store', LLMStoreService);

    return LLMStoreService;
});
