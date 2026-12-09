# ITFleet — Enterprise IT Asset Management

ITFleet is an internal IT Asset Management (ITAM) platform built with **Laravel 13 (PHP 8.4/8.5)**, **Inertia.js v2 (React 18)**, **Tailwind CSS v4**, and **SQLite**. It tracks hardware inventory, lifecycle stages, depreciation, maintenance logs, employee allocations, software licenses, procurement, stockrooms, immutable audit trails, and AI-assisted hardware matching.

> **Implementation Status:** **Phase 1 (Core Foundation)** is implemented and verified (`FR-DISC-001..004`, `FR-HAM-001..004`, `FR-COMP-001`, `NFR-PERF-001..002`, `NFR-SEC-001..004`, Lifecycle State Machine, and `/api/v1` Sanctum REST API), alongside selected Phase 2 modules (Software Licenses, Procurement/POs, Straight-Line Depreciation). Phases 2–4 full scope remain on the reference roadmap below.

# Software Specification: Enterprise IT Asset Management (ITAM) Platform

## 1. System Overview & Scope

### 1.1 Purpose
This specification defines the complete functional, architectural, data, and non-functional requirements for an **Enterprise-Grade IT Asset Management (ITAM)** platform built on **Laravel**, **Inertia.js**, and **SQLite**. It serves as the single source of truth for Spec-Driven Development (SDD), governing domain modeling, Inertia/API contracts, and implementation.

### 1.2 Technology Stack & Architectural Context
* **Backend Framework:** Laravel (Eloquent ORM, Queues, Policies/Gates, Events/Listeners, Scheduled Tasks).
* **Frontend Architecture:** Inertia.js (Server-driven SPA routing, shared props for auth/permissions, form helpers).
* **Database:** SQLite (Configured with Write-Ahead Logging `WAL` mode, foreign key constraints enabled, and queued write batching for high-concurrency ingestion).
* **External API:** Laravel Sanctum / Passport token-authenticated REST API (`/api/v1/...`) for discovery agents, mobile scanners, and enterprise connectors.

### 1.3 Scope
The platform manages the end-to-end lifecycle, financial accountability, contractual compliance, and operational visibility of all organizational technology assets:
* **Hardware Assets (HAM):** Endpoints, servers, network gear, IoT/OT devices, mobile devices, and peripherals.
* **Software Assets (SAM):** On-premises licenses, enterprise agreements, open-source components, and SaaS subscriptions.
* **Cloud & Ephemeral Assets:** IaaS, PaaS, containers, serverless resources, and virtual infrastructure.
* **Supporting Records:** Contracts, vendors, purchase orders, stockrooms, warranties, and cost centers.

### 1.4 Non-Goals
* Full Enterprise Resource Planning (ERP) general ledger accounting (the platform integrates with ERPs rather than replacing them).
* Real-time Endpoint Detection and Response (EDR) threat remediation (the platform ingests security posture telemetry for compliance visibility).
* Full IT Service Management (ITSM) ticketing (the platform integrates bi-directionally with ITSM tools).

### 1.5 System Actors & Personas
| Actor | Role Description |
| :--- | :--- |
| **ITAM Administrator** | Configures schemas, discovery schedules, reconciliation rules, RBAC, and integrations. |
| **Asset Manager (HAM/SAM)** | Manages inventory, stockrooms, license entitlements, ELP audits, and disposal. |
| **Procurement / Vendor Manager** | Oversees requisitions, purchase orders, vendor contracts, and renewals. |
| **FinOps / IT Finance Analyst** | Tracks depreciation, TCO, budgets, chargebacks, and cloud/SaaS spend optimization. |
| **Security & Compliance Officer** | Audits chain of custody, prohibited software, EOL exposure, and ITAD certificates. |
| **IT Support / Technician** | Deploys, repairs, swaps, and reclaims assets linked to service tickets. |
| **End User (Employee)** | Views assigned assets, submits requests, and initiates returns via self-service. |
| **External System / API Client** | Automated agents, MDM, IdP, HRIS, ERP, ITSM, and cloud providers. |

---

## 2. Core Domain Model & Lifecycle State Machines

### 2.1 Primary Eloquent Models / Entities
* **`Asset`**: Base entity with immutable UUID (`asset_id`), global asset tag, serial number, asset class, lifecycle state, owner (`user_id`), location (`location_id`), cost center (`cost_center_id`), and financial attributes.
* **`ConfigurationItem (CI)`**: Operational counterpart of an asset representing technical attributes and topology relationships within the CMDB.
* **`SoftwareEntitlement`**: Contractual right to use software (metric type, quantity, publisher, downgrade rights, maintenance expiry, linked contract).
* **`SoftwareInstallation`**: Discovered instance of software tied to a `CI` or `User`, normalized against the Software Catalog.
* **`Contract`**: Legal agreement (MSA, ELA, Lease, Warranty, Support, SaaS Subscription) with terms, notice periods, auto-renewal flags, and financial schedules.
* **`Stockroom`**: Physical or virtual storage location with inventory thresholds, transfer orders, and bin tracking.
* **`Vendor`**: Manufacturer, reseller, publisher, or ITAD partner with risk ratings and contacts.
* **`AuditEvent`**: Append-only log of every state mutation, user action, and system integration event.

### 2.2 Hardware Asset Lifecycle State Machine
Implementations MUST enforce the following valid state transitions (e.g., via a Laravel State Machine / Enum transition guard). Any transition not listed MUST be rejected with `409 Conflict` (API) or a validation error (Inertia).

```text
[Requested] --> [Ordered] --> [Received] --> [In Stock]
[In Stock] <--> [In Transit]
[In Stock] --> [Reserved] --> [In Use]
[In Use] --> [In Maintenance] --> [In Use] | [In Stock] | [Pending Disposal]
[In Use] --> [Pending Reclamation] --> [In Stock] | [Pending Disposal]
[In Use] --> [Lost / Stolen] --> [In Use] | [Retired]
[In Stock] | [In Maintenance] | [Pending Reclamation] --> [Pending Disposal] --> [Disposed / Retired]
```

* **Invariant `INV-LIFE-01`**: Transition to `Disposed / Retired` REQUIRES an attached Certificate of Data Sanitization (NIST 800-88) or formal Loss/Theft Incident ID.
* **Invariant `INV-LIFE-02`**: Transition to `In Use` REQUIRES a non-null `assigned_to_user_id` or `assigned_to_location_id`.

---

## 3. Functional Requirements

Requirements follow MoSCoW prioritization (`P0` = Must Have, `P1` = Should Have, `P2` = Could Have).

### 3.1 Discovery, Ingestion & Normalization (`FR-DISC`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-DISC-001` | P0 | **Multi-Modal Discovery**: Support agent-based (Windows, macOS, Linux), agentless (SNMP v2c/v3, WMI, WinRM, SSH, Nmap), and passive network discovery. | Given a target CIDR block and valid credentials, discovery completes and queues normalized `Asset` payloads within the configured scan window. |
| `FR-DISC-002` | P0 | **Connector Ingestion**: Ingest asset and usage data from MDM (Intune, Jamf, Kandji), EDR (CrowdStrike, Defender), IdP (Okta, Entra ID), and Cloud APIs (AWS, Azure, GCP) via Laravel scheduled jobs. | Given an active connector, delta syncs update asset attributes without creating duplicate records. |
| `FR-DISC-003` | P0 | **Identity Resolution & Reconciliation**: Deduplicate incoming records using configurable matching keys (Serial Number, UUID, MAC, Hostname) and source-of-truth precedence rules per attribute. | When MDM and EDR report conflicting OS versions for the same serial number, the higher-precedence source overwrites the field and logs the reconciliation decision. |
| `FR-DISC-004` | P0 | **Catalog Normalization**: Normalize raw manufacturer, model, and software strings against a canonical catalog (UNSPSC, CPE, SWID tags, EOL/EOS dates). | Raw strings (e.g., `"MS Office ProPlus 2021"` and `"Microsoft Office 21"`) map to a single canonical `ProductID`. |
| `FR-DISC-005` | P1 | **Ghost & Rogue Asset Detection**: Flag assets not seen on the network/MDM past a configurable threshold (ghost) and unmanaged devices appearing on the network (rogue). | Any `In Use` asset with `last_seen > 45 days` automatically receives a `Stale` flag and triggers an alert. |

### 3.2 Hardware Asset Management (`FR-HAM`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-HAM-001` | P0 | **Full Asset Registry**: Maintain comprehensive hardware records (specs, serial, asset tag, purchase date, warranty, lease terms, assignment history, attachments). | CRUD operations validate required schema fields and persist full version history. |
| `FR-HAM-002` | P0 | **Stockroom & Inventory Management**: Track stock levels across global warehouses/depots, support inter-stockroom transfer orders, and enforce minimum stock thresholds. | When stockroom quantity drops below `min_threshold`, system dispatches a `LowStockEvent` and optionally generates a draft requisition. |
| `FR-HAM-003` | P0 | **Mobile Barcode / QR / RFID Scanning**: Support mobile receiving, physical inventory audits, check-in/check-out, and bulk updates via barcode/QR/RFID. | Scanning a serialized asset during a stockroom audit updates `last_audited_at` and reconciles expected vs. actual location. |
| `FR-HAM-004` | P0 | **Warranty, EOL & EOS Tracking**: Automatically fetch warranty status from major OEM APIs (Dell, Lenovo, HP, Apple) and track hardware End-of-Life / End-of-Support dates. | System flags all assets within 90 days of warranty expiration or EOL. |
| `FR-HAM-005` | P1 | **Loaner & RMA Management**: Manage short-term loaner pools with due dates and track Return Merchandise Authorizations (RMA) with vendors. | Overdue loaners automatically trigger escalating notifications to the borrower and their manager. |
| `FR-HAM-006` | P1 | **Logistics & Shipping Integration**: Integrate with shipping carriers (FedEx, UPS, DHL) for remote employee onboarding/offboarding kits and return labels. | Creating a remote deployment order generates a tracking number and transitions asset state to `In Transit` upon carrier pickup webhook. |

### 3.3 Software Asset Management (`FR-SAM`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-SAM-001` | P0 | **Entitlement & License Repository**: Store all software entitlements with license metrics (Per User, Per Device, Per Core, Per Processor, Concurrent, CAL, PVU, Subscription, Site/Enterprise). | Entitlements validate metric-specific required fields (e.g., core factor table for Per Core licenses). |
| `FR-SAM-002` | P0 | **Effective License Position (ELP) Engine**: Calculate real-time compliance (`Owned - Consumed = Variance`) factoring in downgrade rights, upgrade paths, and virtualization/cluster rules. | Running the ELP job produces an auditable compliance report identifying exact over-licensed and under-licensed counts and financial exposure. |
| `FR-SAM-003` | P0 | **Software Metering & Reclamation**: Track application execution frequency/duration (desktop) and last login/activity (SaaS) to identify unused licenses and automate reclamation workflows. | If a licensed app is unused for `N` consecutive days (configurable), the system notifies the user and, upon approval or timeout, triggers de-provisioning via MDM/IdP. |
| `FR-SAM-004` | P0 | **Publisher Audit Defense Packs**: Provide specialized calculation engines for complex enterprise publishers (Microsoft, Oracle, SAP, Adobe, IBM, VMware). | Given a VMware cluster running Oracle DB, the engine calculates licensing requirements based on host physical cores and cluster affinity rules. |
| `FR-SAM-005` | P1 | **Prohibited & Shadow Software Governance**: Maintain allowlists/denylists of software titles and alert on unauthorized installations or open-source license violations (e.g., GPL in proprietary stacks). | Discovering a denylisted title creates a `ComplianceViolation` record and notifies Security within 5 minutes. |

### 3.4 Cloud & SaaS Asset Management (`FR-CLOUD`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-CLOUD-001` | P0 | **Multi-Cloud Inventory**: Discover and track cloud resources (VMs, databases, storage buckets, load balancers, K8s clusters) across AWS, Azure, GCP, and OCI. | Resource tags are mapped to internal `cost_center_id` and `owner_id` automatically. |
| `FR-CLOUD-002` | P0 | **SaaS Discovery & Spend Management**: Discover shadow SaaS via SSO logs, CASB, browser extensions, and corporate expense/ERP feeds; track seat utilization and renewal dates. | Unmanaged SaaS applications detected via expense feeds are surfaced in the Shadow IT queue with estimated annual spend. |
| `FR-CLOUD-003` | P1 | **Cloud & SaaS Right-Sizing**: Identify idle/unattached cloud resources (orphaned volumes, zombie VMs) and over-provisioned SaaS tiers (e.g., Enterprise vs. Basic seat usage). | System generates actionable optimization recommendations with estimated monthly savings. |

### 3.5 CMDB & Dependency Mapping (`FR-CMDB`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-CMDB-001` | P0 | **Asset-to-CI Synchronization**: Maintain bi-directional synchronization between financial `Asset` records and operational `CI` records. | Updating an asset's lifecycle state to `Retired` automatically updates the linked CI operational status to `Retired`. |
| `FR-CMDB-002` | P1 | **Relationship Graph & Impact Analysis**: Model directed relationships (`Runs On`, `Depends On`, `Hosted By`, `Connects To`) and render visual dependency maps in the Inertia frontend. | Querying downstream impact for a physical server returns all dependent VMs, software instances, and business services via recursive CTE queries in SQLite. |
| `FR-CMDB-003` | P1 | **CMDB Health Scoring**: Compute completeness, correctness (staleness/orphans), and compliance scores per CI class. | Health dashboard displays daily trend metrics and drill-down lists of non-compliant CIs. |

### 3.6 Procurement, Contracts & Vendor Management (`FR-PROC`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-PROC-001` | P0 | **Requisition & Approval Workflow**: Allow users/managers to request catalog items with configurable multi-tier approval chains (Manager -> IT -> Finance) based on cost thresholds. | Requests exceeding `$5,000` automatically route to Finance approval before PO creation. |
| `FR-PROC-002` | P0 | **Purchase Order & Receiving**: Generate POs (or sync from ERP), track partial/full shipments, and auto-create `Asset` or `Entitlement` records upon receiving. | Receiving 10 laptops against a PO creates 10 `Received` asset records linked to that PO and cost center. |
| `FR-PROC-003` | P0 | **Contract Lifecycle Management**: Store contracts, leases, and maintenance agreements with automated renewal/cancellation notice alerts (e.g., 90/60/30 days prior to opt-out deadline). | System dispatches alerts to contract owners at exact configured notice intervals. |
| `FR-PROC-004` | P1 | **Vendor Management**: Track vendor profiles, SLA performance, compliance certifications (SOC 2, ISO), and spend aggregation. | Vendor detail view aggregates all active contracts, open POs, and total YTD spend. |

### 3.7 IT Financial Management (`FR-FIN`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-FIN-001` | P0 | **Depreciation Engine**: Calculate asset depreciation using configurable methods (Straight-Line, Double-Declining Balance, Sum-of-the-Years'-Digits) with salvage value and useful life rules. | Monthly scheduled depreciation job accurately computes book value and accumulated depreciation per asset, exportable to ERP journal format. |
| `FR-FIN-002` | P0 | **Total Cost of Ownership (TCO)**: Aggregate acquisition cost, maintenance, support, repairs, software licenses, and disposal costs per asset and per employee. | TCO view reflects real-time sum of all linked CapEx and OpEx line items. |
| `FR-FIN-003` | P1 | **Chargeback & Showback**: Allocate hardware, software, and cloud costs to Departments, Cost Centers, or Projects with monthly showback statements. | Generating a Q3 showback report accurately groups costs by `cost_center_id` with zero unallocated variance. |
| `FR-FIN-004` | P1 | **Multi-Currency Support**: Store transactions in native currency with historical exchange rate conversion to the organization's base reporting currency. | Financial rollups convert foreign currency POs using the exchange rate effective on the transaction date. |

### 3.8 Governance, Risk, Compliance & ITAD (`FR-COMP`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-COMP-001` | P0 | **Immutable Audit Trail**: Log all create, update, delete, state transition, and export actions via Eloquent Model Observers with actor, timestamp (UTC), IP address, and before/after JSON diff. | Audit logs cannot be modified or deleted by any role, including `ITAM Administrator`. |
| `FR-COMP-002` | P0 | **IT Asset Disposition (ITAD) & Chain of Custody**: Track asset handoff to certified disposal vendors, store data erasure/destruction certificates, and log environmental compliance (R2, e-Stewards, WEEE). | Exporting an audit package for disposed assets bundles chain-of-custody logs and PDF sanitization certificates. |
| `FR-COMP-003` | P1 | **Vulnerability & Security Posture Correlation**: Ingest CVE/vulnerability feeds (Qualys, Tenable, CrowdStrike) and disk encryption status to flag high-risk assets. | Filtering assets by `CVSS >= 9.0 AND encryption == false` returns matching assets with owner and location details. |

### 3.9 Workflow Automation & Self-Service (`FR-AUTO`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-AUTO-001` | P0 | **Joiner-Mover-Leaver (JML) Automation**: Trigger asset provisioning, role-based software assignment, department transfer updates, and offboarding reclamation automatically from HRIS/IdP events. | Receiving an HRIS `EmployeeTerminated` event automatically transitions all assigned assets to `Pending Reclamation`, creates a return shipping task, and revokes SaaS licenses. |
| `FR-AUTO-002` | P0 | **Employee Self-Service Portal**: Provide an Inertia.js portal for employees to view assigned hardware/software, request standard catalog items, report lost/stolen devices, and confirm asset possession (attestation). | Reporting a device as `Lost / Stolen` immediately updates asset state, notifies Security, and triggers an MDM remote wipe webhook. |
| `FR-AUTO-003` | P1 | **Low-Code Workflow & Rule Engine**: Allow admins to define event-driven triggers, conditions, and actions (webhooks, emails, field updates, ticket creation) without code deployments. | An admin-configured rule executes reliably via Laravel Queues within 10 seconds of the triggering event. |

### 3.10 Analytics, Reporting & Intelligence (`FR-RPT`)
| ID | Priority | Requirement | Acceptance Criteria (Testable) |
| :--- | :--- | :--- | :--- |
| `FR-RPT-001` | P0 | **Executive & Operational Dashboards**: Provide role-based Inertia dashboards (Compliance Risk, Spend Overview, Hardware Refresh Forecast, Stockroom Health, SaaS Utilization). | Dashboards load within 2 seconds using indexed summary queries and cached aggregates. |
| `FR-RPT-002` | P0 | **Custom Report Builder & Scheduled Exports**: Support ad-hoc reporting across all entities with queued, scheduled delivery (CSV, XLSX, PDF, SFTP, S3). | Users can save, share (RBAC-enforced), and schedule reports on cron intervals. |
| `FR-RPT-003` | P2 | **Predictive Analytics & Anomaly Detection**: Forecast 12-36 month hardware refresh budgets based on EOL dates and detect abnormal spend or license consumption spikes. | System flags any SaaS vendor whose monthly spend deviates by >20% from the 3-month rolling average. |

---

## 4. Non-Functional Requirements (NFRs)

### 4.1 SQLite Performance & Concurrency
| ID | Metric | Requirement |
| :--- | :--- | :--- |
| `NFR-PERF-001` | **SQLite Configuration** | Enforce `PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;`, `PRAGMA foreign_keys = ON;`, and `busy_timeout = 5000` on all connections. |
| `NFR-PERF-002` | **Write Serialization** | All bulk discovery ingestion, ELP calculations, and report exports MUST execute asynchronously via Laravel Queues in batched transactions to prevent SQLite write-lock contention. |
| `NFR-PERF-003` | **Response Latency** | `p95` response time `< 200ms` for Inertia page loads and single-record CRUD; `< 1,000ms` for paginated search/filter queries (using SQLite FTS5 for full-text search where applicable). |

### 4.2 Availability & Backup
| ID | Metric | Requirement |
| :--- | :--- | :--- |
| `NFR-AVAIL-001` | **Point-in-Time Backups** | Implement continuous SQLite WAL replication (e.g., Litestream) or automated hourly hot backups to off-site object storage (S3/R2). |
| `NFR-AVAIL-002` | **RPO / RTO** | Recovery Point Objective (RPO) `<= 15 minutes`; Recovery Time Objective (RTO) `<= 1 hour`. |
| `NFR-AVAIL-003` | **Zero-Downtime Deployments** | Support atomic deployments with backward-compatible Laravel database migrations. |

### 4.3 Security & Privacy
| ID | Category | Requirement |
| :--- | :--- | :--- |
| `NFR-SEC-001` | **Authentication** | Enforce SAML 2.0 / OIDC (SSO via Laravel Socialite), MFA, session-based CSRF-protected auth for Inertia.js, and scoped Laravel Sanctum tokens for API clients. |
| `NFR-SEC-002` | **Authorization** | Fine-grained **RBAC + ABAC** enforced via Laravel Policies (e.g., restrict regional IT managers to assets where `location.region == user.region` and mask financial fields in Inertia props/API resources for non-finance roles). |
| `NFR-SEC-003` | **Encryption** | TLS 1.3 for all data in transit; Laravel `encrypted` model casts for sensitive integration credentials and PII at rest. |
| `NFR-SEC-004` | **Data Privacy** | Support GDPR Right-to-Erasure by anonymizing PII in historical asset assignments without breaking financial or audit trail integrity. |

### 4.4 Extensibility & Maintainability
* **`NFR-EXT-001` Custom Fields & Schemas**: Admins MUST be able to define custom attributes (string, number, date, enum, reference) per asset class stored in validated JSON columns, searchable via SQLite JSON1 functions.
* **`NFR-EXT-002` Localization**: Support multi-language UI (i18n), UTC storage with user-timezone rendering, and regional date/currency formatting.
* **`NFR-EXT-003` Accessibility**: Inertia.js frontend UI MUST conform to **WCAG 2.1 Level AA**.

---

## 5. Integration & API Architecture

### 5.1 Application & API Design
* **Web UI (Inertia.js):** All interactive browser workflows use standard Laravel Controllers returning `Inertia::render(...)` responses with strictly typed props and Form Request validation.
* **External REST API:** External agents, mobile scanners, and third-party connectors interact with versioned REST endpoints (`/api/v1/...`) documented in **OpenAPI 3.1**.
* **Idempotency:** All mutating `POST`/`PUT` API endpoints MUST support an `Idempotency-Key` header.
* **Rate Limiting:** Configured via Laravel's `RateLimiter` returning standard `X-RateLimit-*` and `Retry-After` headers.
* **Webhooks:** Emit signed (`HMAC-SHA256`) webhook events (e.g., `asset.created`, `asset.state_changed`, `license.non_compliant`, `contract.expiring`) via queued jobs with exponential backoff retries and failed-job tracking.

### 5.2 Required Enterprise Ecosystem Connectors
| Category | Target Systems | Direction | Primary Data Exchanged |
| :--- | :--- | :--- | :--- |
| **IdP / Directory** | Okta, Microsoft Entra ID, Ping | Bi-directional | Users, groups, SSO app usage, SaaS provisioning |
| **HRIS** | Workday, BambooHR, SAP SuccessFactors | Inbound | Employee lifecycle (JML), org chart, cost centers |
| **MDM / UEM** | Intune, Jamf Pro, Kandji, Workspace ONE | Bi-directional | Device specs, installed apps, encryption, remote wipe |
| **ITSM** | ServiceNow, Jira Service Management | Bi-directional | Incidents, change requests, asset links, CMDB sync |
| **ERP / Finance** | SAP, NetSuite, Coupa, Workday Financials | Bi-directional | Purchase orders, invoices, vendors, depreciation journals |
| **Cloud Providers** | AWS, Azure, GCP, OCI | Inbound | Resource inventory, tags, billing/CUR data |
| **Security / EDR** | CrowdStrike, SentinelOne, Tenable, Qualys | Inbound | Endpoint health, active agents, CVEs, shadow IT |

---

## 6. Phased Implementation Roadmap (Reference)

| Phase | Target Scope | Included Requirement Groups |
| :--- | :--- | :--- |
| **Phase 1: Core Foundation** | Asset Registry, State Machine, RBAC/SSO, Audit Logs, Basic Discovery, Stockrooms | `FR-DISC-001..004`, `FR-HAM-001..004`, `FR-COMP-001`, `NFR-SEC-001..004` |
| **Phase 2: SAM, Finance & Procurement** | Entitlements, ELP Engine, Contracts, POs, Depreciation, TCO, JML Automation | `FR-SAM-001..003`, `FR-PROC-001..003`, `FR-FIN-001..002`, `FR-AUTO-001..002` |
| **Phase 3: Cloud, CMDB & Governance** | Multi-Cloud/SaaS, Dependency Graph, ITAD, Publisher Packs, CVE Correlation | `FR-CLOUD-001..002`, `FR-CMDB-001..002`, `FR-SAM-004..005`, `FR-COMP-002..003` |
| **Phase 4: Optimization & Intelligence** | FinOps Right-Sizing, Low-Code Workflows, Predictive Analytics, Showback | `FR-CLOUD-003`, `FR-FIN-003..004`, `FR-AUTO-003`, `FR-RPT-003` |
