/** @odoo-module **/

import { registerFieldPatchModel } from '@mail/model/model_core';
import { attr } from '@mail/model/model_field';

registerFieldPatchModel('mail.message', 'llm_message_fields', {
    llm_role: attr(),
});
