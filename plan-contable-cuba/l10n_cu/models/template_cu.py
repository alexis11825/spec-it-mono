from odoo import models
from odoo.addons.account.models.chart_template import template


class AccountChartTemplate(models.AbstractModel):
    _inherit = 'account.chart.template'

    @template('cu')
    def _get_cu_template_data(self):
        return {
            'name': 'Mipyme',
            'code_digits': '4',
            'property_account_receivable_id': 'cu_account_1200',
            'property_account_payable_id': 'cu_account_3100',
            'property_account_income_categ_id': 'cu_account_7100',
            'property_account_expense_categ_id': 'cu_account_6500',
        }

    @template('cu', 'res.company')
    def _get_cu_res_company(self):
        return {
            self.env.company.id: {
                'account_fiscal_country_id': 'base.cu',
                'bank_account_code_prefix': '11',
                'cash_account_code_prefix': '11',
                'transfer_account_code_prefix': '11',
                'account_sale_tax_id': 'cu_tax_itbis_sale',
                'account_purchase_tax_id': 'cu_tax_itbis_purchase',
            },
        }
