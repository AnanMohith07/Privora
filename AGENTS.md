
# PRIVORA - Project Instructions

## Project identity
Project name: Privora
Full title: AI-Driven GDPR & CCPA Compliance Assessment Platform

This is an individual MCA major project.

The objective is to develop a website privacy assessment platform that examines observable website behaviour and evaluates privacy-related practices against GDPR, CCPA/CPRA and India's DPDP Act.

## Technology stack

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS

Backend:
- Python
- FastAPI
- Playwright

Planned technologies:
- spaCy / NLP
- LLM-based privacy policy analysis
- RAG for regulatory knowledge retrieval
- SQLite initially; PostgreSQL may be introduced later

## Current project status

The frontend dashboard has already been created.
It includes navigation, a dashboard, a New Scan page, URL input, regulation selection, simulated scan progress and a results page.

Some displayed dashboard statistics, scores and findings are currently mock/demo data. Do not treat them as actual scan results.

The FastAPI backend foundation exists.

Playwright has successfully produced real scan output for:
1. https://www.wikipedia.org
2. https://www.nytimes.com

The scanner has returned:
- Website URL
- Page title
- Meta description
- Cookie names and attributes
- Cookie count
- Third-party domains observed in network requests
- Third-party domain count
- Privacy policy links detected
- Network request count
- Scan status

The results are preliminary browser observations, not legal compliance conclusions.

## Immediate development goal

An internal project demonstration is scheduled in approximately one week.

Available development time is approximately four hours per day.

Prioritise a working end-to-end prototype over additional features.

Immediate priorities:
1. Verify and improve the existing Playwright scanner.
2. Integrate the scanner with FastAPI.
3. Connect React to the backend.
4. Display actual scan results instead of mock results.
5. Handle loading, success and error states.
6. Test using multiple real websites.
7. Prepare a stable demonstration.

## Final project direction

After the internal demonstration, improve Privora with:
- AI-based privacy policy information extraction.
- Policy versus observed behaviour comparison.
- Cookie and tracker intelligence.
- Regulatory knowledge base and RAG.
- Explainable compliance evaluation.
- Risk scoring and recommendations.
- PDF report generation.
- Deployment.

## Coding instructions

- Inspect existing code before modifying it.
- Preserve the existing project structure and design.
- Do not recreate existing components unnecessarily.
- Do not replace React or FastAPI with another framework.
- Use TypeScript properly; avoid unnecessary `any`.
- Keep backend code modular.
- Use Pydantic models for API request and response validation.
- Use asynchronous Playwright where appropriate.
- Handle website timeouts and failed requests gracefully.
- Never fabricate scan results.
- Never claim a website is legally compliant based only on a browser scan.
- Keep actual observations separate from AI inferences.
- Avoid unnecessary dependencies and complicated architecture.
- Explain important changes and list the files modified.
- Run appropriate checks after modifying code.
- Do not overwrite existing working code without understanding it.

## Working approach

Work in small, verifiable steps.

First inspect and report the existing architecture and implementation status.

Do not make code changes until the inspection and proposed plan have been reviewed.

For each implementation task:
1. Explain what will be changed.
2. Identify the files involved.
3. Implement the smallest complete feature.
4. Run relevant tests or checks.
5. Report what works and what remains incomplete.
