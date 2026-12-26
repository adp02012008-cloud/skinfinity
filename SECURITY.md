# Security Policy

## Supported Versions

Skinfinity is currently in pre-deployment development (`0.1.0-alpha.1`). Commercial production launch has **not** started.

| Version | Supported |
|---|---|
| `main` (`0.1.0-alpha.1`) | Active development |

## Reporting a Vulnerability

Please report security issues privately using **GitHub Private Vulnerability Reporting** (Security tab of the repository) if enabled, or contact the repository owner directly.

Do **not** open a public GitHub issue containing:
- Credentials, API keys, JWT secrets, MFA secrets, or recovery codes
- Private customer or seller information
- Exploit details affecting live infrastructure

## Secret Exposure Response

If a credential or secret is accidentally committed:
1. Rotate or revoke the exposed credential immediately at the provider (MongoDB Atlas, Razorpay, etc.).
2. Remove the secret from current tracked files and commit the cleanup.
3. Review repository access logs and document any further history remediation required.

## Known Pre-Launch Security Restrictions

- Live payment processing, real refunds, and real seller payouts remain **disabled**.
- Real seller KYC document collection must remain **blocked** until application-level envelope encryption and malware scanning are implemented and verified.
- Email verification and password recovery remain pending until an approved mail provider is configured.
