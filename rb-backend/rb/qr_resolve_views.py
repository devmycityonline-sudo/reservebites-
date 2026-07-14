import uuid
from urllib.parse import urlparse

from django.http import QueryDict
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from rb.models import Branch, Table
from rb.table_serializers import PublicTableSerializer
from rb.utils import error_response, success_response
from rb.walkin_serializers import PublicWalkInBranchSerializer


def _extract_code_parts(code: str):
    cleaned = (code or '').strip()
    if not cleaned:
        return '', None, None

    if cleaned.startswith('http://') or cleaned.startswith('https://') or cleaned.startswith('/'):
        parsed = urlparse(cleaned if cleaned.startswith('http') else f'https://reservebites.local{cleaned}')
        path = parsed.path or ''
        query = QueryDict(parsed.query)
        return cleaned, path, query

    return cleaned, None, None


def _as_uuid(value):
    try:
        return uuid.UUID(str(value))
    except (TypeError, ValueError):
        return None


def _resolve_table(token):
    parsed_token = _as_uuid(token)
    if parsed_token is None:
        return None
    table = (
        Table.objects.select_related('floor', 'branch', 'branch__restaurant')
        .filter(qr_token=parsed_token, is_active=True)
        .first()
    )
    if table is None:
        return None
    if table.merge_group_id and not table.is_merge_primary:
        primary = (
            Table.objects.select_related('floor', 'branch', 'branch__restaurant')
            .filter(
                merge_group_id=table.merge_group_id,
                is_merge_primary=True,
                is_active=True,
            )
            .first()
        )
        if primary:
            table = primary
    return table


def _resolve_table_by_id(table_id):
    try:
        numeric_id = int(table_id)
    except (TypeError, ValueError):
        return None

    table = (
        Table.objects.select_related('floor', 'branch', 'branch__restaurant')
        .filter(pk=numeric_id, is_active=True)
        .first()
    )
    if table is None:
        return None
    if table.merge_group_id and not table.is_merge_primary:
        primary = (
            Table.objects.select_related('floor', 'branch', 'branch__restaurant')
            .filter(
                merge_group_id=table.merge_group_id,
                is_merge_primary=True,
                is_active=True,
            )
            .first()
        )
        if primary:
            table = primary
    return table


def _resolve_walkin_branch(token):
    parsed_token = _as_uuid(token)
    if parsed_token is None:
        return None
    return (
        Branch.objects.select_related('restaurant')
        .filter(walkin_qr_token=parsed_token, is_active=True, is_warehouse=False)
        .first()
    )


class PublicQrResolveView(APIView):
    """GET /api/public/qr/resolve/?code=<scanned-code>"""

    permission_classes = [AllowAny]

    def get(self, request):
        code = request.query_params.get('code', '')
        cleaned, path, query = _extract_code_parts(code)
        if not cleaned:
            return error_response('QR code not provided.', 400)

        candidates = []
        if path:
            candidates.append(path)
        candidates.append(cleaned)

        table_token = None
        walkin_token = None

        for candidate in candidates:
            path_value = candidate.strip()
            if '/table/' in path_value:
                table_token = path_value.rsplit('/table/', 1)[-1].split('/', 1)[0]
                break
            if '/walkin/' in path_value:
                walkin_token = path_value.rsplit('/walkin/', 1)[-1].split('/', 1)[0]
                break

        if table_token is None and walkin_token is None and query is not None:
            table_id = query.get('tableId')
            if table_id:
                table = _resolve_table_by_id(table_id)
                if table is not None:
                    table_data = PublicTableSerializer(table).data
                    return success_response(
                        {
                            'kind': 'table',
                            'token': str(table.qr_token),
                            'frontend_path': f'/table/{table.qr_token}',
                            'api_path': f'/api/table/{table.qr_token}/',
                            'table': table_data,
                        }
                    )

        if table_token:
            table = _resolve_table(table_token)
            if table is not None:
                table_data = PublicTableSerializer(table).data
                return success_response(
                    {
                        'kind': 'table',
                        'token': str(table.qr_token),
                        'frontend_path': f'/table/{table.qr_token}',
                        'api_path': f'/api/table/{table.qr_token}/',
                        'table': table_data,
                    }
                )

        if walkin_token:
            branch = _resolve_walkin_branch(walkin_token)
            if branch is not None:
                branch_data = PublicWalkInBranchSerializer(branch).data
                return success_response(
                    {
                        'kind': 'walkin',
                        'token': str(branch.walkin_qr_token),
                        'frontend_path': f'/walkin/{branch.walkin_qr_token}',
                        'api_path': f'/api/walkin/{branch.id}/join/',
                        'branch': branch_data,
                    }
                )

        raw_token = cleaned.strip('/').split('/')[-1]
        table = _resolve_table_by_id(raw_token)
        if table is not None:
            table_data = PublicTableSerializer(table).data
            return success_response(
                {
                    'kind': 'table',
                    'token': str(table.qr_token),
                    'frontend_path': f'/table/{table.qr_token}',
                    'api_path': f'/api/table/{table.qr_token}/',
                    'table': table_data,
                }
            )

        table = _resolve_table(raw_token)
        if table is not None:
            table_data = PublicTableSerializer(table).data
            return success_response(
                {
                    'kind': 'table',
                    'token': str(table.qr_token),
                    'frontend_path': f'/table/{table.qr_token}',
                    'api_path': f'/api/table/{table.qr_token}/',
                    'table': table_data,
                }
            )

        branch = _resolve_walkin_branch(raw_token)
        if branch is not None:
            branch_data = PublicWalkInBranchSerializer(branch).data
            return success_response(
                {
                    'kind': 'walkin',
                    'token': str(branch.walkin_qr_token),
                    'frontend_path': f'/walkin/{branch.walkin_qr_token}',
                    'api_path': f'/api/walkin/{branch.id}/join/',
                    'branch': branch_data,
                }
            )

        return error_response('QR code not recognized.', 404)