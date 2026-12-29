# OIDC setup

Pagewright requires OpenID Connect. There is no username and password path.

The server uses the authorization code flow with PKCE, `state`, and `nonce`. Login stores a short-lived HttpOnly `pw_login` cookie and requires that cookie on `/auth/callback`. It validates the ID token issuer as an exact match, plus audience, expiry, signature, and nonce. An email claim is used only when `email_verified` is true. The signed-in identity is the pair of issuer and subject.

## Redirect URI

Register a confidential client with this exact redirect URI:

```text
https://your-pagewright.example/auth/callback
```

Local trial:

```text
http://127.0.0.1:8787/auth/callback
```

`PAGEWRIGHT_PUBLIC_URL` must match the origin the browser uses. The callback path is always `/auth/callback`.

Request scopes `openid profile email`.

Use an HTTPS issuer in production. HTTP issuers are accepted only for local development, such as the optional built-in provider, and that provider is allowed only on a loopback public URL.

## Who may sign in

Any account that can complete sign-in at the configured issuer can receive a Pagewright user record. That does not grant space membership. An admin must add the person to a space.

Optional `PAGEWRIGHT_ALLOWED_EMAIL_DOMAINS` is a comma-separated allowlist. When it is set, the ID token must include a verified email in one of those domains.

## First admin

Set:

- `PAGEWRIGHT_ADMIN_ISSUER` to the same value as `PAGEWRIGHT_OIDC_ISSUER`
- `PAGEWRIGHT_ADMIN_SUBJECT` to the admin user's `sub` claim

After that person signs in once, they become the organization admin and can create spaces and assign roles.

## How to find the admin subject

1. Sign in to the identity provider's admin console and open the user profile. Copy the subject or user id that the provider puts in the ID token `sub` claim.
2. Or complete one sign-in, then query SQLite:

```bash
sqlite3 data/pagewright.sqlite "SELECT issuer, subject, display_name, email FROM users;"
```

3. Or, after the first admin exists, open Admin in Pagewright. The user list includes issuer and subject.

Do not use email as the identity key. Email can change. Issuer plus subject cannot.
