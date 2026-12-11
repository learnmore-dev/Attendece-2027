class BypassDrfFormatParamMixin:
    """Mixin to prevent DRF from treating ?format=xlsx as a renderer selector."""
    def initialize_request(self, request, *args, **kwargs):
        return super().initialize_request(request, *args, **kwargs)
