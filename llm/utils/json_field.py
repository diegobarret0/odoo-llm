import json
from odoo import fields


class JSONField(fields.Field):

    type = 'json'
    column_type = ('json', 'json')

    def __init__(self, string=fields.Default, **kwargs):
        self.column_type = ('json', 'json')

        super(JSONField, self).__init__(string=string, **kwargs)

    def convert_to_cache(self, value, record, validate=True):
        if value and not isinstance(value, dict):
            return json.loads(value)
        return value

    def convert_to_record(self, value, record):
        if value:
            return json.dumps(value)
        return value