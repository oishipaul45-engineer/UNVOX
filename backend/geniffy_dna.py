"""A single user-scoped Geniffy source for explicitly confirmed Access DNA."""
import json
import os
import re
import secrets
from http.client import HTTPSConnection
from urllib.parse import quote, urlencode
from contextlib import contextmanager
from threading import Lock, RLock

# One lock per active account in this process. Include waiters in the
# reference count, so a new arrival cannot skip a queued write.
_guard = Lock()
_locks = {}
PREFIX = 'My confirmed UNVOX Access DNA preferences (v2): '


@contextmanager
def lock(uid):
    with _guard:
        if uid not in _locks:
            _locks[uid] = [RLock(), 0]
        entry = _locks[uid]
        entry[1] += 1
    try:
        with entry[0]:
            yield
    finally:
        with _guard:
            entry[1] -= 1
            if not entry[1]:
                del _locks[uid]


def source_key(db, uid, create=False):
    # Local clear retains only this opaque recovery pointer. No account identifier
    # comes from the browser. Reinitializing SQLite does not reuse another profile.
    with db() as con:
        con.execute('CREATE TABLE IF NOT EXISTS unvox_dna_keys '
                    '(user_id INTEGER PRIMARY KEY, external_id TEXT UNIQUE NOT NULL)')
        if create:
            con.execute('INSERT OR IGNORE INTO unvox_dna_keys VALUES (?,?)',
                        (uid, 'unvox-dna-v2-' + secrets.token_hex(16)))
        row = con.execute('SELECT external_id FROM unvox_dna_keys WHERE user_id=?',
                          (uid,)).fetchone()
    return row[0] if row else None


class ProviderError(Exception):
    pass


def request(uid, method, path, payload=None, allow_missing=False):
    key = os.environ.get('GENIFFY_API_KEY', '').strip()
    if not key:
        raise ProviderError('missing_key')
    headers = {'Authorization': 'Bearer ' + key, 'X-Geniffy-Space': f'user_{uid}',
               'Content-Type': 'application/json', 'Accept': 'application/json'}
    conn = HTTPSConnection('api.geniffy.com', timeout=7)
    try:
        conn.request(method, '/v1/' + path, body=json.dumps(payload).encode() if payload is not None else None,
                     headers=headers)
        response = conn.getresponse()
        if allow_missing and response.status == 404:
            return None
        if response.status not in (200, 201):
            raise ProviderError('http_' + str(response.status))
        raw = response.read(262145)
        if len(raw) > 262144:
            raise ProviderError('response_too_large')
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ProviderError('invalid_response')
        return data
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError(type(exc).__name__) from None
    finally:
        conn.close()


def encode(data):
    return PREFIX + json.dumps({k:v for k,v in data.items() if k != 'memory'},
                               sort_keys=True, separators=(',', ':'))


def identity(row, key):
    if not isinstance(row, dict) or row.get('external_id', key) != key:
        raise ProviderError('unexpected_source')
    sid = row.get('id')
    if not isinstance(sid, str) or not re.fullmatch(r'[a-zA-Z0-9_:.~-]{1,200}', sid) or sid in ('.','..'):
        raise ProviderError('invalid_source_id')
    return sid


def write(uid, key, data):
    result = request(uid, 'POST', 'memories', {
        'text': encode(data), 'title': 'UNVOX Access DNA', 'external_id': key})
    source = result.get('source')
    sid = identity(source, key)
    if source.get('status') in ('failed', 'error', 'rejected'):
        raise ProviderError('write_failed')
    return sid


def lookup(uid, key):
    result = request(uid, 'GET', 'sources?' + urlencode({'external_id':key}), allow_missing=True)
    if result is None:
        return None
    if 'sources' in result:
        rows = result['sources']
        if rows == [] and result.get('total',0) == 0:
            return None
        if not isinstance(rows,list) or len(rows)!=1 or result.get('total',1)!=1:
            raise ProviderError('ambiguous_source')
        row = rows[0]
    else:
        row = result.get('source', result)
    return identity(row, key)


def read(uid, key, model):
    sid = lookup(uid, key)
    if sid is None:
        return None
    result = request(uid, 'GET', 'sources/' + quote(sid, safe='') + '/text')
    text = result.get('text')
    if result.get('id') != sid or not isinstance(text,str) or result.get('next') is not None:
        raise ProviderError('incomplete_source')
    text = text.strip()
    if not text.startswith(PREFIX) or len(text)>2048:
        raise ProviderError('invalid_profile')
    try:
        values = json.loads(text[len(PREFIX):])
        if not isinstance(values,dict) or 'memory' in values:
            raise ValueError()
        profile = model(memory=True, **values)
        data = profile.model_dump() if hasattr(profile,'model_dump') else profile.dict()
        # Reject extra fields, defaults substituted for missing fields and coerced values.
        if encode(data) != text:
            raise ValueError()
    except (TypeError,ValueError):
        raise ProviderError('invalid_profile') from None
    return profile


def remove(uid, key):
    sid = lookup(uid, key)
    if sid is None:
        return False
    result = request(uid, 'DELETE', 'sources?' + urlencode({'external_id':key}))
    if result.get('deleted') is not True or result.get('external_id') != key or result.get('id') != sid:
        raise ProviderError('deletion_not_confirmed')
    if lookup(uid,key) is not None:
        raise ProviderError('still_present')
    return True
