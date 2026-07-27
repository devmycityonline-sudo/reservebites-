from django.apps import AppConfig


class RbConfig(AppConfig):
    name = 'rb'
    default_auto_field = 'django.db.models.BigAutoField'

    def ready(self):
        # noqa: F401 — register GST invoice cancel signal + platform GST checks
        from rb import tax_signals  # noqa: F401
        from rb import platform_gst_config  # noqa: F401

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
