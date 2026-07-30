from django.apps import AppConfig


class RbConfig(AppConfig):
    name = 'rb'
    default_auto_field = 'django.db.models.BigAutoField'

    def ready(self):
        # noqa: F401 — register GST invoice cancel signal + platform GST checks
        from rb import tax_signals  # noqa: F401
        from rb import platform_gst_config  # noqa: F401
        from rb import channel_layer_config  # noqa: F401 — registers rb.W002
        from rb import razorpay_webhook_config  # noqa: F401

        razorpay_webhook_config.warn_if_production_missing_webhook_secret()

        try:
            platform_gst_config.sync_platform_gst_from_env()
            status = platform_gst_config.platform_gst_config_status()
            if not status['configured']:
                import logging

                logging.getLogger(__name__).error(
                    'rb.W001: %s',
                    status['warning'],
                )
        except Exception:
            # DB may be unavailable during migrate / collectstatic
            pass
