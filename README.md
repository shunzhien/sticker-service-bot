# Sticker Service Bot

WhatsApp customer-service and sticker-order bot built with Node.js and the WhatsApp Cloud API.

## Current status

This is an early development scaffold, not a production-ready payment or sticker-processing service.

Implemented:
- Health endpoint at `/health`
- Meta webhook verification at `/webhook`
- Incoming text-message parsing
- Basic menu replies
- Optional Meta webhook signature verification when `META_APP_SECRET` is configured

Not implemented yet:
- Order database and order IDs
- Payment proof handling and owner approval workflow
- Admin dashboard and editable service prices
- Media download, conversion, and sticker generation
- Owner notifications
- Production deployment and monitoring

## Requirements

- Node.js 20 or newer
- A Meta Developer app with WhatsApp Cloud API configured
- A public HTTPS endpoint for the webhook

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the values from your Meta WhatsApp setup.
3. Set a long random `META_VERIFY_TOKEN`; use the exact same value when configuring the webhook in Meta.
4. Set `META_APP_SECRET` before production so webhook signatures are verified.
5. Start the server:

   ```bash
   npm start
   ```

6. Check `http://localhost:3000/health`.

## Important security notes

- Never commit `.env`, access tokens, app secrets, payment credentials, or customer data.
- Keep this repository private before adding operational configuration or business data.
- Use a separate production hosting service with persistent availability; a development workspace is not a 24/7 production host.
- Configure a valid, currently supported Graph API version in `GRAPH_API_VERSION`; do not leave the example placeholder in production.
- Complete Meta business and WhatsApp setup before expecting messages to flow.

## Planned next milestones

1. Add persistent order storage and duplicate-webhook protection.
2. Add service catalog and admin price management.
3. Add secure owner approval for payment proofs.
4. Add media validation and sticker conversion pipeline.
5. Add deployment, logging, and production safeguards.
