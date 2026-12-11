class BypassDrfFormatParamMixin:
    """Strip ?format= so DRF does not 404 on xlsx/pdf export URLs."""

    def initialize_request(self, request, *args, **kwargs):
        if request.method in ('GET', 'HEAD') and 'format' in request.GET:
            q = request.GET.copy()
            file_fmt = q.pop('format')
            request.GET = q
            request._export_file_format = file_fmt[0] if isinstance(file_fmt, list) else file_fmt
        return super().initialize_request(request, *args, **kwargs)