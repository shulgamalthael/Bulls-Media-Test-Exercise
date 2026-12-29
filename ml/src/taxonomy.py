"""Intent taxonomy and the explicit decision taken for every source label."""

from typing import Final

INTENTS: Final[dict[str, str]] = {
    "payment_issue": "A payment failed, is missing, or is not recognised by the business.",
    "duplicate_charge": "The customer says they were charged more than once.",
    "refund_request": "The customer wants money back.",
    "refund_status": "The customer asks about a refund they believe is already under way.",
    "subscription_activation": "The customer wants a subscription started or switched on.",
    "subscription_cancellation": "The customer wants to end a subscription or its renewal.",
    "subscription_restriction": (
        "Service on a subscription is blocked or limited, including when the customer "
        "says they have paid."
    ),
    "subscription_info": "The customer asks about their own plan, renewal date or usage.",
    "plan_change": "The customer wants to move to, or compare, another plan.",
    "order_status": "The customer asks where an order is or when it will arrive.",
    "delivery_problem": "A delivery is missing, wrong or damaged.",
    "order_cancellation": "The customer wants to cancel an order.",
    "technical_support": "A product feature, connection or API does not work.",
    "account_access": "The customer cannot sign in or has lost their credentials.",
    "invoice_problem": "The customer says a bill or its amount is wrong.",
    "general_inquiry": "A question about policies, options, documents or opening hours.",
    "human_request": "The customer wants to talk to a person.",
    "small_talk": "A greeting, thanks, or a question about the assistant itself.",
    # Never acted on. The other out-of-scope labels stay excluded to measure unseen topics.
    "off_topic": "Nothing the business handles.",
}

OFF_TOPIC: Final = "off_topic"

MAPPED: Final[dict[str, dict[str, str]]] = {
    "bitext": {
        "payment_issue": "payment_issue",
        "get_refund": "refund_request",
        "track_refund": "refund_status",
        "track_order": "order_status",
        "delivery_period": "order_status",
        "cancel_order": "order_cancellation",
        "recover_password": "account_access",
        "check_payment_methods": "general_inquiry",
        "check_refund_policy": "general_inquiry",
        "check_cancellation_fee": "general_inquiry",
        "contact_customer_service": "general_inquiry",
        "contact_human_agent": "human_request",
        "delivery_options": "general_inquiry",
        "check_invoice": "general_inquiry",
        "get_invoice": "general_inquiry",
        "create_account": "off_topic",
        "newsletter_subscription": "off_topic",
        "set_up_shipping_address": "off_topic",
        "review": "off_topic",
    },
    "telecom": {
        "dispute_invoice": "invoice_problem",
        "cancel_plan": "subscription_cancellation",
        "change_plan": "plan_change",
        "report_problem": "technical_support",
        "report_poor_signal_coverage": "technical_support",
        "payment_methods": "general_inquiry",
        "check_cancellation_fee": "general_inquiry",
        "customer_service": "human_request",
        "human_agent": "human_request",
        "invoices": "general_inquiry",
        "install_internet": "off_topic",
        "activate_roaming": "off_topic",
    },
    "support_tickets": {
        "technical": "technical_support",
        "api": "technical_support",
        "upgrade": "plan_change",
        "cancellation": "subscription_cancellation",
    },
}

_OUT_OF_SCOPE = "Request type the business domain does not handle"
_TOO_BROAD = "Label mixes several of our intents"

EXCLUDED: Final[dict[str, dict[str, str]]] = {
    "bitext": {
        "change_order": _OUT_OF_SCOPE,
        "change_shipping_address": _OUT_OF_SCOPE,
        "complaint": _TOO_BROAD,
        "delete_account": _OUT_OF_SCOPE,
        "edit_account": _OUT_OF_SCOPE,
        "switch_account": _OUT_OF_SCOPE,
        "place_order": _OUT_OF_SCOPE,
        "registration_problems": "Sign-up problems, not loss of access to an existing account",
    },
    "telecom": {
        "activate_call_management_services": _OUT_OF_SCOPE,
        "deactivate_call_management_services": _OUT_OF_SCOPE,
        "activate_phone": _OUT_OF_SCOPE,
        "deactivate_phone": _OUT_OF_SCOPE,
        "change_provider": "Leaving for a competitor, not a plan change",
        "check_excess_data_charges": "Ambiguous between an inquiry and an invoice problem",
        "check_mobile_payments": _OUT_OF_SCOPE,
        "check_signal_coverage": _OUT_OF_SCOPE,
        "check_usage": _OUT_OF_SCOPE,
        "get_compensation": "Compensation is not a refund of a payment",
        "pay": _OUT_OF_SCOPE,
        "schedule_payments": _OUT_OF_SCOPE,
        "set_usage_limits": _OUT_OF_SCOPE,
        "sign_up_for_plan": "Buying a phone contract, not activating a subscription",
    },
    "support_tickets": {"billing": _TOO_BROAD, "complaint": _TOO_BROAD},
}
