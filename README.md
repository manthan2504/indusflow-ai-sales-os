# 🚀 IndusFlow AI Sales OS

AI-powered industrial sales and sourcing operating system for B2B trading and manufacturing workflows.

## Overview

IndusFlow AI Sales OS is a demo-safe full-stack platform designed to convert incoming RFQ activity into structured commercial workflows across sales, sourcing, quotations, invoicing, and follow-ups.

At a high level, the product helps teams move from fragmented inbox-driven work to an organized operating system with:

- RFQ detection
- lead creation
- vendor intelligence
- vendor recommendations
- quotation generation
- invoice workflow
- AI follow-ups
- analytics

## Why This Project Exists

Industrial sales and sourcing teams often manage critical workflows across email threads, spreadsheets, chat messages, and individual team knowledge.

Common problems include:

- RFQs getting buried inside inboxes
- sales teams manually tracking leads, vendors, quotations, and invoices
- follow-ups being missed or delayed
- vendor sourcing depending too heavily on individual experience
- weak visibility into pipeline health and operational progress

IndusFlow AI Sales OS is built to solve that workflow gap by turning customer RFQs into a structured, traceable, AI-assisted operating flow from inquiry to quote to invoice.

## Core Workflow

```text
Zoho Mail / RFQ Email
        ↓
Smart RFQ Detection
        ↓
Lead + Company + Contact
        ↓
Vendor Intelligence + Recommendations
        ↓
Quotation Generation
        ↓
Invoice Conversion
        ↓
Payment / Follow-up / Analytics
```

## Key Features

### Sales CRM

- Companies
- Contacts
- Leads
- Notes
- Follow-ups
- Activity timelines

### RFQ Intelligence

- Smart RFQ Inbox
- Zoho Mail integration
- RFQ keyword scoring
- Email and thread summaries
- Attachment metadata
- RFQ conversion flow

### Vendor Intelligence

- Vendor profiles
- Website-aware AI analysis
- Other Details-based vendor knowledge
- AI vendor recommendations
- Vendor-to-RFQ matching

### Quotation & Invoice Workflow

- Quotation creation
- Line items
- PDF generation
- Quote duplication
- Send-to-customer composer
- Invoice conversion
- Payments received

### AI Copilot

- Lead summary
- RFQ and thread summary
- Follow-up email and WhatsApp draft generation
- Deal health reasoning
- Vendor insights
- Recommendation reasoning

### Operations

- Dashboard
- Analytics
- Work queue
- Notifications
- Documents and attachments
- Settings

## Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js, React, JavaScript, Tailwind CSS, Framer Motion, GSAP |
| Backend | Node.js, Express.js, PostgreSQL, JWT auth, REST APIs |
| AI / Integrations | Gemini API, Zoho Mail OAuth/API, Puppeteer for PDF generation |
| Database | PostgreSQL migrations, relational workflow schema |

## Project Architecture

```text
root
├── frontend
│   ├── src/app
│   ├── src/components
│   ├── src/hooks
│   └── src/lib
├── backend
│   ├── src
│   ├── scripts
│   └── package.json
├── database
│   └── migrations
└── docs
```

### Folder Guide

- `frontend`: Next.js application, pages, layouts, dashboard screens, and UI components
- `backend`: Express API, business logic, integrations, authentication, and document/PDF workflows
- `database`: SQL migrations and demo-safe seed support
- `docs`: supporting project notes and workflow references
- `shared`: shared workspace package reserved for cross-project utilities
- `prompts`: prompt and workflow reference assets used during development

## Backend Modules

The backend is organized around workflow-focused modules and services, including:

- auth
- companies
- company contacts
- leads
- notes
- followups
- rfqs
- RFQ inbox
- quotations
- invoices
- vendors
- purchase orders
- payments received
- documents
- analytics
- notifications
- settings
- AI services

## AI System Overview

The AI layer is designed to work with operational context already present inside the platform instead of acting as a disconnected chatbot.

It can use structured CRM and workflow context such as:

- leads
- notes
- follow-ups
- RFQs
- quotations
- vendors
- document metadata
- email threads

AI is used for:

- summaries
- follow-up drafts
- deal health reasoning
- vendor analysis
- RFQ and vendor matching

If a `GEMINI_API_KEY` is configured, the app can use live AI behavior where supported. If not, the demo-safe version is designed to degrade more gracefully for showcase purposes.

## Setup Instructions

### Prerequisites

- Node.js 18+
- PostgreSQL
- Git
- Optional: Zoho Mail developer credentials / Other mail service developer credentials
- Optional: Gemini API key / any other AI API key

### Clone

```bash
git clone <repo-url>
cd indusflow-ai-sales-os
```

### Install

```bash
npm install
```

### Environment

Copy the example environment files and fill in your local values:

```bash
cp .env.example .env
cp backend/.env.example backend/.env
```

Required backend variables:

```env
DATABASE_URL=
JWT_SECRET=
GEMINI_API_KEY=
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REDIRECT_URI=
ZOHO_ACCOUNTS_BASE_URL=
ZOHO_MAIL_BASE_URL=
```

### Database

Run migrations using the existing backend migration script:

```bash
npm run migrate --workspace backend
```

### Run Development

Run the backend and frontend in separate terminals:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

If you prefer workspace-level commands directly:

```bash
npm run dev --workspace backend
npm run dev --workspace frontend
```

### Build

```bash
npm run build
```

## Demo Data

- A demo-safe seed file is available at `database/seed/demo-safe-seed.sql`
- No real customer or vendor data is intended to be included in this demo version
- Demo records are synthetic and meant only for product walkthroughs and portfolio presentation

## Screenshots & Product Showcase

> Add screenshots or GIFs here:

### 🌐 Landing Experience

![Detailed Landing Showcase](assets/landingDetailed.gif)

![Landing Login](assets/LandingLogin.png)

---

### 📊 Dashboard Experience

![Dashboard Detailed Showcase](assets/dashboarddetailed.gif)

---

### 📥 Smart RFQ Inbox

![Smart RFQ Inbox](assets/SmartRFQInbox.png)

---

### 🧠 Vendor Intelligence & AI Matching

![Vendor Intelligence](assets/VendorIntelligence.png)

---

### 🔄 Lead Tracking & Workflow Pipeline

![Related Work Showcase](assets/relatedWork.gif)

![Lead Kanban](assets/Leadkanban.png)

---

### 📄 Quotation Preview & PDF Workflow

![Quotation Preview](assets/QuotePreview.gif)

---

### 📈 Analytics & Operational Intelligence

![Analytics Showcase](assets/analytics.gif)

## Deployment

Suggested deployment split:

- Frontend: Vercel
- Backend: Render or Railway
- Database: Neon or any managed PostgreSQL provider

Deployment notes:

- Configure environment variables through your hosting dashboard
- Never upload `.env` files into public repositories or deployment bundles
- Use demo-safe synthetic data only for public showcases

## Security & Privacy Notes

- Environment files are ignored from version control
- No real customer or vendor data should be included in this demo build
- Zoho Mail and Gemini credentials must be configured manually for private environments
- Public demo deployments should use synthetic data only

## Roadmap

- Stronger email thread sync
- Better PDF and table extraction
- Advanced vendor scoring
- Role-based access improvements
- Production observability improvements
- Public demo mode enhancements
- Workflow automation upgrades

## Project Status

Demo-ready / active development.

This repository is a portfolio and demo-safe version of the project, intended for product walkthroughs, technical evaluation, and recruiter review.

## Author

Built by Manthan Dahiphale

## 🤝 Contributing

Contributions, ideas, and workflow improvement suggestions are welcome.

If you'd like to contribute:

1. Fork the repository
2. Create a new feature branch
3. Commit your changes
4. Open a Pull Request

For major architectural or workflow changes, please open an issue first to discuss the proposal.

## ⭐ Support

If you found this project interesting or useful, consider giving it a star on GitHub.

## License

License: Not specified. This project is shared for portfolio/demo purposes.
