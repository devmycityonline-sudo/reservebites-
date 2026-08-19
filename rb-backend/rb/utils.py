from rest_framework.response import Response
from rest_framework.views import exception_handler


def _normalize_status_and_message(message, status):
    """Backward compat: success_response(data, 201) used status as 2nd positional arg."""
    if isinstance(message, int):
        return '', message
    return message, status


def success_response(data, message='', status=200, count=None):
    message, status = _normalize_status_and_message(message, status)
    payload = {'success': True, 'data': data, 'message': message}
    if count is not None:
        payload['count'] = count
    return Response(payload, status=status)


def success_list_response(data, status=200, message=''):
    message, status = _normalize_status_and_message(message, status)
    return success_response(data, message=message, status=status, count=len(data))


def _collect_validation_messages(errors, prefix=''):
    """Recursively flatten DRF/serializer error dicts into human-readable lines."""
    if errors is None:
        return []
    if isinstance(errors, str):
        text = errors.strip()
        return [f'{prefix}{text}' if prefix and text else text]
    if isinstance(errors, list):
        messages = []
        for item in errors:
            messages.extend(_collect_validation_messages(item, prefix))
        return messages
    if isinstance(errors, dict):
        messages = []
        for field, field_errors in errors.items():
            if field == 'non_field_errors':
                messages.extend(_collect_validation_messages(field_errors, prefix))
                continue
            field_prefix = f'{prefix}{field}: ' if prefix else f'{field}: '
            messages.extend(_collect_validation_messages(field_errors, field_prefix))
        return messages
    text = str(errors).strip()
    return [f'{prefix}{text}' if prefix and text else text]


def _flatten_error_message(message):
    if isinstance(message, str):
        return message
    if isinstance(message, dict):
        parts = _collect_validation_messages(message)
        if parts:
            return parts[0] if len(parts) == 1 else ' '.join(parts)
    return str(message)


def error_response(message='Request failed', status=400):
    errors = message if isinstance(message, dict) else None
    message = _flatten_error_message(message)
    payload = {'success': False, 'error': message, 'message': message}
    if errors is not None:
        payload['errors'] = errors
    return Response(payload, status=status)


def conflict_response(message='Conflict', blockers=None, status=409):
    message = _flatten_error_message(message)
    payload = {
        'success': False,
        'error': message,
        'message': message,
    }
    if blockers is not None:
        payload['blockers'] = blockers
    return Response(payload, status=status)


def validation_error_response(errors, message='', status=400):
    flat = _flatten_error_message(errors)
    return Response(
        {
            'success': False,
            'error': flat or message or 'Validation failed',
            'message': flat or message or 'Validation failed',
            'errors': errors,
        },
        status=status,
    )


def _flatten_drf_errors(body):
    return _flatten_error_message(body)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return response

    body = response.data
    error_text = _flatten_error_message(body)

    payload = {
        'success': False,
        'error': error_text,
        'message': error_text,
    }
    if isinstance(body, dict):
        payload['errors'] = body
    response.data = payload
    return response
