# PCI DSS Compliance — E-Commerce Enterprise

## SAQ A Eligibility

This application qualifies for **PCI DSS SAQ A** (Self-Assessment Questionnaire A) because all payment card processing is fully outsourced to third-party payment gateways via a **redirect flow**. The application never collects, transmits, processes, or stores cardholder data (PAN, CVV, expiry dates).

---

## Payment Flow Architecture

```
┌──────────┐     1. Create payment intent      ┌──────────────────┐
│  Frontend │ ───────────────────────────────── │  Backend (NestJS) │
│  (Angular) │                                   │  Payment Service  │
└──────────┘     2. Returns redirectUrl        └──────────────────┘
     │                                            │
     │  3. Redirect to gateway hosted page        │  4. Create payment
     │  (user enters card data on gateway)        │  via EnZona/Transfermovil
     ▼                                            │  SDK (HTTPS)
┌──────────────────┐                              │
│  Payment Gateway  │ ◄───────────────────────────┘
│  (EnZona /        │
│   Transfermovil)  │  5. User authenticates & authorizes
│                   │  (gateway tokenizes card data)
└──────────────────┘
     │
     │  6. Webhook notification (transaction ID + status only)
     ▼
┌──────────────────┐
│  Backend          │  7. Stores only transaction reference
│  Payment Service  │     (enzonaTransactionId) — no card data
└──────────────────┘
```

---

## PCI DSS Requirements Mapping

| Req. | Description | Status | Evidence |
|------|-------------|--------|----------|
| **1** | Firewall config | ✅ | NetworkPolicy in K8s (`default-deny-ingress`, explicit allow rules), CSP `connect-src` restricts outbound |
| **2** | No vendor defaults | ✅ | `EnvValidatorService` blocks startup if `JWT_SECRET`, `DB_PASSWORD`, etc. are missing; TLS validation blocks `REJECT_UNAUTHORIZED=0` in production |
| **3** | Protect stored cardholder data | ✅ | **No cardholder data is stored** — `Payment` entity contains only `enzonaTransactionId` (gateway reference), no PAN/CVV |
| **4** | Encrypt transmission | ✅ | HSTS (`max-age=31536000; includeSubDomains; preload`), EnZona SDK uses `https://api.enzona.net`, nginx TLS via cert-manager |
| **5** | Malware protection | ✅ | CSP with nonces prevents script injection; no `unsafe-inline` for scripts; `object-src 'none'` |
| **6** | Secure systems & apps | ✅ | SAST (Semgrep) + DAST (ZAP) in CI/CD, HMAC webhook verification (`timingSafeEqual` + SHA-256) |
| **7** | Restrict access need-to-know | ✅ | `AdminGuard` for admin endpoints, `RolesGuard` for role-based access, JWT with blacklist |
| **8** | Identify & authenticate | ✅ | MFA **mandatory** for admin accounts, bcrypt 12 rounds, TOTP with `timingSafeEqual`, httpOnly cookies |
| **9** | Restrict physical access | N/A | Cloud-hosted; no physical access to servers |
| **10** | Track & monitor access | ✅ | `AuditInterceptor` logs login, payment, order events; `ObservabilityInterceptor` with correlation IDs; Prometheus + alerting |
| **11** | Security testing | ✅ | Semgrep SAST + Trivy container scan + ZAP DAST in CI pipeline |
| **12** | Information security policy | ⚠️ | Incident response plan not yet documented |

---

## Tokenization Details

### EnZona
- **Flow**: Redirect — user authenticates on `api.enzona.net` using their EnZona wallet credentials
- **Tokenization**: EnZona generates a `transaction_uuid` that serves as the payment reference
- **Data received by backend**: Only `transaction_uuid`, `status`, `amount`, `currency` — **never** PAN or CVV
- **Webhook verification**: HMAC-SHA256 signature validated with `crypto.timingSafeEqual`

### Transfermovil
- **Flow**: Redirect via WSO2 gateway — user authenticates with Transfermovil credentials
- **Tokenization**: Transfermovil generates a transaction reference
- **Data received by backend**: Only transaction reference and status — **never** card data

### Mock (Development Only)
- **Flow**: Direct API call simulating completion
- **Activation**: `ENZONA_MOCK=true` environment variable
- **Production**: Must be disabled; `EnvValidatorService` should enforce this

---

## Frontend Card Data Guarantee

The Angular frontend **never** collects card data:

- No `<input type="text">` for card numbers, CVV, or expiry dates
- No `cardNumber`, `cvv`, `expiry`, `pan`, `cardholder` fields in any TypeScript interface or DTO
- `CrearPagoPayload` contains only: `orderId`, `amount`, `currency`, `method`, `items[]`, `return_url`, `cancel_url`
- Payment step in checkout wizard shows only **radio buttons** for gateway selection

### Verification

```bash
# Search for card-related fields (should return 0 results in app code)
grep -r "cardNumber\|card_number\|cvv\|exp_month\|exp_year\|pan\b\|cardholder" frontend/src/app/
```

---

## Backend Card Data Guarantee

The `Payment` entity stores only:

| Field | Type | Contains card data? |
|-------|------|---------------------|
| `enzonaTransactionId` | string | No — gateway transaction UUID |
| `orderId` | number | No |
| `amount` | number | No |
| `currency` | string | No |
| `method` | string | No |
| `status` | string | No |
| `qrCode` | string | No |
| `redirectUrl` | string | No |
| `metadata` | jsonb | No — only operational metadata |

**No `card_number`, `cvv`, `expiry`, or `token` fields exist in the payments table.**

---

## Security Controls Summary

| Control | Implementation |
|---------|---------------|
| XSS prevention (Magecart) | CSP nonces, `object-src 'none'`, `frame-ancestors 'none'`, `safeHtml` pipe |
| CSRF protection | Double-submit cookie with `timingSafeEqual` |
| Webhook authenticity | HMAC-SHA256 + `timingSafeEqual` |
| Rate limiting | Per-user + per-IP, endpoint-specific (5 req/min for payment creation) |
| Transport encryption | HSTS, HTTPS for all gateway communication, cert-manager in K8s |
| Access control | MFA mandatory for admins, JWT blacklist, RBAC guards |

---

**Document generated:** 2026-09-21  
**Compliance target:** PCI DSS v4.0 SAQ A  
**Next review:** After any payment flow changes
