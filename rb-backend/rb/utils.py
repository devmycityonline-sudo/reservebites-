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


def _flatten_error_message(message):
    if isinstance(message, str):
        return message
    if isinstance(message, dict):
        parts = []
        for errors in message.values():
            if isinstance(errors, list):
                parts.extend(str(item) for item in errors)
            else:
                parts.append(str(errors))
        if parts:
            return ' '.join(parts)
    return str(message)


def error_response(message='Request failed', status=400):
    message = _flatten_error_message(message)
    return Response(
        {'success': False, 'error': message, 'message': message},
        status=status,
    )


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


def validation_error_response(errors, message='Validation failed', status=400):
    return Response(
        {
            'success': False,
            'error': message,
            'message': message,
            'errors': errors,
        },
        status=status,
    )


def _flatten_drf_errors(body):
    if not isinstance(body, dict):
        return str(body)
    if 'detail' in body:
        detail = body['detail']
        return detail if isinstance(detail, str) else str(detail)
    messages = []
    for field, errors in body.items():
        if isinstance(errors, list):
            for item in errors:
                text = str(item)
                messages.append(f'{field}: {text}' if field != 'non_field_errors' else text)
        else:
            messages.append(f'{field}: {errors}')
    return messages[0] if len(messages) == 1 else ' '.join(messages)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return response

    body = response.data
    error_text = _flatten_drf_errors(body)

    response.data = {
        'success': False,
        'error': error_text,
        'message': error_text,
    }
    return response
