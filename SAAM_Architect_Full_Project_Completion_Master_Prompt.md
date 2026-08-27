# SAAM ARCHITECT — FULL PROJECT COMPLETION, FUNCTIONALITY, TESTING & ERROR-FIXING MASTER PROMPT

## ROLE

Act as a **Senior Full-Stack Engineer, UI/UX Engineer, QA Engineer, DevOps Engineer, Software Architect, and AI Integration Engineer**.

I already have an **HTML frontend design** for my SAAM Architect system.

Your job is NOT to create another concept or redesign the interface unnecessarily.

Your job is to take my existing frontend and turn it into a **complete, functional, tested, production-ready application**.

Treat the existing HTML design as the **approved visual reference**.

---

# 1. PRIMARY OBJECTIVE

Analyze the entire existing project and:

- inspect every page
- inspect every component
- inspect every button
- inspect every navigation item
- inspect every form
- inspect every modal
- inspect every dropdown
- inspect every table
- inspect every dashboard card
- inspect every filter
- inspect every search function
- inspect every upload function
- inspect every settings section
- inspect every API integration
- inspect every data flow
- inspect every route
- inspect every authentication boundary
- inspect every database operation
- inspect every AI integration
- inspect every error
- inspect responsive behavior
- inspect performance
- inspect accessibility
- inspect security

Then implement, connect, fix and test the entire system.

**Find → Diagnose → Fix → Integrate → Test → Verify → Optimize.**

---

# 2. IMPORTANT RULE — PRESERVE THE EXISTING DESIGN

The supplied HTML frontend is the approved design direction.

Do NOT unnecessarily:

- redesign the dashboard
- replace the visual system
- change branding
- change typography unnecessarily
- change navigation structure unnecessarily
- remove existing features
- replace working components without reason
- simplify the application by deleting functionality

Preserve the existing:

- visual hierarchy
- spacing
- cards
- navigation
- colors
- typography
- icons
- layout
- dashboard structure
- responsive behavior
- branding

Only modify the UI when required to:

1. fix a bug
2. complete a missing function
3. improve usability
4. make a component responsive
5. connect it to real data
6. improve accessibility
7. improve performance
8. maintain consistency

---

# 3. FIRST — COMPLETE PROJECT AUDIT

Before making major changes, inspect the entire codebase.

Create an internal implementation map covering:

### Frontend

- routes
- pages
- components
- reusable components
- forms
- tables
- modals
- dialogs
- navigation
- state management
- hooks
- utilities
- validation
- error handling

### Backend

If backend exists, inspect:

- API routes
- controllers
- services
- database layer
- authentication
- authorization
- file storage
- background jobs
- webhooks
- AI services
- external APIs

### Infrastructure

Inspect:

- environment variables
- build configuration
- deployment configuration
- package dependencies
- scripts
- database migrations
- storage configuration
- API configuration

### Quality

Check:

- TypeScript errors
- JavaScript errors
- console errors
- broken imports
- broken routes
- missing assets
- missing functions
- dead code
- duplicated code
- unused dependencies
- invalid HTML
- accessibility issues
- responsive issues
- performance bottlenecks
- security problems

---

# 4. CREATE A FUNCTIONALITY MATRIX

For every visible UI element determine its intended behavior.

Example:

| UI Element | Expected Function | Current State | Required Action |
|---|---|---|---|
| Add Project | Create project | Broken | Implement |
| Search | Search project data | Partial | Fix |
| Upload DWG | Upload design file | Missing | Implement |
| Add Payment | Record payment | UI only | Connect backend |
| AI Gateway | Configure AI provider | Partial | Complete |
| Export Report | Generate report | Broken | Fix |

Do this for the **entire application**.

No visible button should remain decorative unless it is intentionally informational.

---

# 5. ROUTING

Verify every route.

Check:

- route exists
- route loads
- route refresh works
- direct URL access works
- navigation works
- back/forward navigation works
- protected routes work
- unauthorized users are redirected correctly
- missing routes show a proper 404 page
- route state is preserved where appropriate

Remove dead routes and fix broken routes.

---

# 6. AUTHENTICATION & AUTHORIZATION

Implement or repair:

- login
- logout
- session handling
- protected routes
- user roles
- permissions
- session expiration
- unauthorized access handling
- secure API access

Support role-based access where required:

- Owner/Admin
- Architect
- Engineer
- Project Manager
- Accountant
- Site Supervisor
- Designer
- Team Member
- Client

Do not expose protected project, financial, client or company data to unauthorized users.

---

# 7. PROJECT MANAGEMENT SYSTEM

Complete the project lifecycle.

## Project creation

Allow:

- project name
- client
- project type
- location
- site information
- project area
- floors
- budget
- start date
- expected completion
- project status
- assigned team
- notes
- documents

## Project lifecycle

Support:

**Lead → Proposal → Approved → Planning → Design → Engineering → Documentation → BOQ/Estimate → Construction → Monitoring → Completion → Handover → Archived**

Project status must be reflected throughout the dashboard.

---

# 8. PROJECT DOCUMENT LIBRARY

Implement a centralized project library.

Support:

- PDF
- JPG
- PNG
- DWG
- DXF
- SKP
- SKB
- DOCX
- XLSX
- PPTX
- MP4
- other relevant project files

Organize files by:

- Project
- Phase
- Discipline
- Revision
- Document type
- Date
- Author

Support:

- upload
- preview
- download
- rename
- version
- replace
- archive
- delete
- search
- filter
- metadata
- revision history

Never silently overwrite important project documents.

---

# 9. ARCHITECTURAL DESIGN WORKFLOW

Complete the architectural workflow:

### Input

- site plan
- floor plan
- CAD files
- SketchUp files
- PDF drawings
- images
- client requirements

### Review

System should support:

- design review
- drawing review
- dimensional review
- spatial review
- circulation review
- room schedule review
- orientation review
- basic code review
- Vastu review where enabled

### Output

Generate/manage:

- concept design
- floor plans
- elevations
- sections
- site plans
- presentation sheets
- 3D visualization
- design reports
- revision records

---

# 10. ENGINEERING WORKFLOW

Support relevant engineering modules:

### Structural

- structural drawings
- structural analysis records
- column schedule
- beam schedule
- slab information
- reinforcement information
- foundation information
- BBS workflow

### MEP

- electrical
- lighting
- fire alarm
- HVAC
- plumbing
- drainage
- sanitary
- water supply

All engineering data must remain associated with the correct project and revision.

---

# 11. BOQ / ESTIMATION / COST MANAGEMENT

Implement:

- BOQ
- quantity
- unit
- rate
- amount
- wastage
- tax
- subtotal
- VAT
- grand total
- rate analysis
- material cost
- labour cost
- subcontractor cost
- project budget
- actual cost
- variance

Nepal VAT support:

**VAT = 13%**

Use NPR as the default project currency.

Do not hard-code rates that should come from configurable project data.

---

# 12. MATERIAL & INVENTORY MANAGEMENT

Implement:

- material master
- suppliers
- purchase records
- GRN
- material issue
- material return
- stock balance
- minimum stock
- wastage
- material consumption
- project allocation
- stock valuation

Dashboard should show:

- total stock
- low-stock materials
- recent purchases
- material consumption
- project-wise material usage

---

# 13. LABOUR & ATTENDANCE

Implement:

- team members
- workers
- contractor workers
- attendance
- daily labour records
- overtime
- rates
- labour cost
- advances
- payment history

Support:

- daily
- weekly
- monthly summaries

---

# 14. CONTRACTOR & PAYMENT MANAGEMENT

Implement:

- contractor records
- subcontractor records
- work packages
- contract amount
- progress
- payment schedule
- advance
- retention
- deductions
- paid amount
- remaining amount

Include:

**Add Payment  
Add Expense  
Schedule Payment  
Payment History**

All financial records must be traceable.

---

# 15. CLIENT BILLING

Implement:

- invoice creation
- invoice numbering
- client billing
- payment tracking
- outstanding amount
- payment history
- VAT
- invoice status
- invoice PDF
- payment receipt

Statuses:

- Draft
- Sent
- Partially Paid
- Paid
- Overdue
- Cancelled

---

# 16. EXPENSE MANAGEMENT

Support:

- project expenses
- office expenses
- material expenses
- labour expenses
- transport
- site expenses
- subcontractor expenses
- miscellaneous expenses

Every expense must have:

- date
- project
- category
- amount
- payment method
- description
- attachment
- created by

---

# 17. FINANCIAL DASHBOARD

Create real-time summaries:

- project budget
- actual cost
- projected cost
- revenue
- expenses
- profit
- outstanding client payments
- contractor payments
- cash flow
- VAT
- financial variance

Do not use fake dashboard numbers once real data exists.

---

# 18. AI GATEWAY

Create a centralized AI Gateway Settings system.

Allow future integration/configuration of:

- OpenAI
- Google Gemini
- Anthropic Claude
- other compatible AI providers

Architecture should support:

**Provider → API Key → Model → Capability → Usage → Cost → Logs**

Support configuration for:

- text generation
- image generation
- image analysis
- document analysis
- coding
- architectural analysis
- rendering
- vision
- usage tracking
- cost tracking where available

Never expose API keys in frontend code.

Use secure server-side environment/configuration.

---

# 19. AI AGENT ARCHITECTURE

Prepare the application for multiple specialized AI agents.

Possible agents:

- Project Manager Agent
- Architectural Design Agent
- Engineering Agent
- BOQ Agent
- Cost Estimation Agent
- Document Agent
- Visualization Agent
- Interior Design Agent
- Construction Monitoring Agent
- Marketing Agent
- Report Generation Agent

Agents should operate through controlled APIs/tools rather than direct unrestricted database access.

Implement:

- task execution
- status
- logs
- error handling
- approval requirements
- human confirmation for critical actions

---

# 20. RENDER / VISUALIZATION WORKFLOW

Support project visualization outputs:

- exterior render
- interior render
- animation
- video
- presentation images
- post-production
- image polishing
- color grading
- marketing visuals

Preserve original architectural geometry.

The system should distinguish between:

**Source Design**

and

**AI/Visualization Output**

Never overwrite the source design.

---

# 21. OUTPUT CENTER

Create a centralized output system for:

- images
- renders
- videos
- PDFs
- reports
- presentations
- BOQ
- invoices
- drawings
- marketing materials

Every output should contain:

- project
- output type
- version
- date
- creator
- source
- status

---

# 22. REPORT GENERATION

Implement reports such as:

- project report
- design report
- BOQ report
- cost report
- material report
- labour report
- payment report
- client billing report
- project progress report
- final project report

Reports should be exportable where supported.

---

# 23. TEAM COLLABORATION

Implement:

- team members
- role assignment
- project assignment
- comments
- activity history
- task assignment
- task status
- notifications
- mentions
- approvals

Include project activity timeline.

---

# 24. SETTINGS

Create a complete settings architecture.

Sections:

### Company

- company name
- logo
- address
- phone
- email
- VAT/PAN
- document branding

### Users & Roles

- members
- permissions
- roles

### AI Gateway

- providers
- models
- API configuration
- usage
- limits

### Project Settings

- project numbering
- status
- phases

### Financial Settings

- currency
- VAT
- invoice numbering
- payment methods

### Document Settings

- templates
- logo
- letterhead
- signatures

### Storage

- local
- cloud
- backup

### Notifications

- email
- system notifications

---

# 25. SAAM BRANDING

Use the existing approved SAAM Architect branding.

Do not recreate or modify the master logo.

Maintain consistent branding across:

- dashboard
- documents
- invoices
- reports
- presentations
- exported PDFs
- client outputs

---

# 26. DATA PERSISTENCE

Every important user action must persist correctly.

Test:

- create
- read
- update
- delete
- search
- filter
- sort
- pagination
- refresh
- logout/login
- browser reload

Data must not disappear after page refresh unless intentionally temporary.

---

# 27. ERROR HANDLING

Replace silent failures with useful error handling.

Implement:

- validation errors
- API errors
- network errors
- upload errors
- authentication errors
- permission errors
- AI errors
- database errors

Users should see clear messages.

Developers should receive useful logs.

Never expose secrets or sensitive backend errors to users.

---

# 28. LOADING STATES

Every asynchronous operation must have appropriate states:

- loading
- success
- empty
- error

Avoid buttons that appear to do nothing.

Example:

**Save → Saving... → Saved**

---

# 29. FORMS & VALIDATION

Validate all forms.

Check:

- required fields
- numbers
- dates
- email
- phone
- file types
- file size
- duplicate records
- invalid values

Show validation close to the relevant field.

---

# 30. SEARCH / FILTER / SORT

All major data modules should support appropriate:

- search
- filter
- sorting
- status filtering
- date filtering
- project filtering
- user filtering

Search should operate against real data.

---

# 31. RESPONSIVE DESIGN

Test:

- desktop
- laptop
- tablet
- mobile

Do not allow:

- horizontal overflow
- broken tables
- overlapping modals
- clipped buttons
- unreadable text
- broken navigation

---

# 32. ACCESSIBILITY

Check:

- keyboard navigation
- focus states
- labels
- contrast
- semantic HTML
- button accessibility
- form accessibility
- modal accessibility
- screen-reader compatibility where practical

---

# 33. PERFORMANCE

Inspect and optimize:

- bundle size
- unnecessary rerenders
- large assets
- lazy loading
- code splitting
- image optimization
- API requests
- database queries
- caching
- expensive components

Do not optimize blindly. Measure first.

---

# 34. SECURITY AUDIT

Check:

- API key exposure
- XSS
- injection
- insecure file upload
- unauthorized API access
- broken access control
- sensitive data exposure
- insecure storage
- unsafe client-side secrets
- authentication bypass

Fix critical security problems before declaring the project complete.

---

# 35. TESTING

Create and execute a complete testing strategy.

### Unit tests

Test:

- utilities
- calculations
- validation
- business logic

### Component tests

Test:

- forms
- buttons
- modals
- tables
- dashboard components

### Integration tests

Test:

- frontend → API
- API → database
- authentication
- file upload
- AI Gateway
- payments
- invoices

### End-to-end tests

Test real user journeys:

1. Login
2. Create project
3. Add client
4. Upload drawing
5. Create design record
6. Add BOQ
7. Add material
8. Add labour
9. Add expense
10. Create invoice
11. Record payment
12. Generate report
13. Upload output
14. Configure AI provider
15. Logout
16. Login again
17. Verify data persists

---

# 36. AUTOMATED QUALITY CHECKS

Run all available:

- lint
- type checking
- unit tests
- integration tests
- build
- production build
- E2E tests

Fix errors rather than ignoring them.

Do not suppress errors merely to make the build pass.

---

# 37. BROWSER TESTING

Test the actual application in a browser.

Check every major workflow manually or through browser automation.

Verify:

- navigation
- interactions
- forms
- modal behavior
- uploads
- tables
- filtering
- responsive layout
- console errors
- network errors

---

# 38. API TESTING

Test every API endpoint.

For each endpoint verify:

- correct method
- authentication
- authorization
- validation
- success response
- error response
- database persistence
- duplicate handling

Document broken or missing endpoints and implement them where required.

---

# 39. DATABASE INTEGRITY

Check:

- schema
- relationships
- foreign keys
- indexes
- migrations
- duplicate records
- orphaned records
- null handling
- transaction safety

Do not destroy existing production data.

If schema changes are required, create safe migrations.

---

# 40. FILE UPLOAD TESTING

Test:

- valid file
- invalid file
- oversized file
- duplicate file
- interrupted upload
- unsupported format
- preview
- download
- deletion
- permissions

DWG/SKP/SKB files should be handled according to the capabilities of the current backend and available libraries/services.

Do not falsely claim that a file has been parsed if the system only stores it.

---

# 41. AI INTEGRATION TESTING

Test AI Gateway independently.

Verify:

- provider configuration
- API key validation
- model selection
- request
- response
- timeout
- rate-limit handling
- invalid key handling
- provider failure
- usage logging
- cost tracking where available

AI must fail gracefully without crashing the application.

---

# 42. NO MOCK DATA IN PRODUCTION FLOWS

Identify:

- fake numbers
- placeholder records
- demo buttons
- dummy API responses
- hardcoded project data
- fake charts

Replace them with real data or clearly mark them as demo-only.

Do not present mock data as real project information.

---

# 43. EMPTY STATES

Every module must have a useful empty state.

Example:

**No projects yet**

Button:

**+ Create Project**

Do not leave blank white screens.

---

# 44. CONFIRMATION & DESTRUCTIVE ACTIONS

For destructive actions:

- delete
- archive
- remove member
- delete file
- cancel invoice

require confirmation where appropriate.

Avoid accidental destructive operations.

---

# 45. AUDIT LOG

Create activity/audit records for important actions:

- login
- project creation
- project modification
- document upload
- document deletion
- payment
- invoice
- expense
- settings change
- AI configuration
- permission change

Record:

- user
- action
- timestamp
- project/context
- relevant object

---

# 46. BACKUP & RECOVERY

Where supported, implement:

- database backup
- project export
- document backup
- configuration backup
- recovery workflow

Provide a clear backup/export mechanism.

---

# 47. CODE QUALITY

Refactor only where necessary.

Ensure:

- reusable components
- clear naming
- typed interfaces
- centralized constants
- proper error handling
- no unnecessary duplication
- no dead code
- no abandoned experiments

Do not perform a massive rewrite simply because another architecture is preferred.

Improve the existing architecture incrementally unless it is fundamentally broken.

---

# 48. FINAL UI POLISH

After functionality is complete, perform a visual QA pass.

Check:

- alignment
- spacing
- typography
- icon consistency
- card hierarchy
- button states
- hover states
- active states
- empty states
- loading states
- error states
- responsive behavior

The final product should look like one coherent professional application.

---

# 49. IMPLEMENTATION ORDER

Follow this sequence:

### Phase 1 — Discovery

Audit the entire project.

### Phase 2 — Architecture

Map:

**UI → State → API → Database → Storage → External Services**

### Phase 3 — Core Infrastructure

Fix:

- build
- routing
- authentication
- API foundation
- database
- error handling

### Phase 4 — Core Modules

Complete:

- dashboard
- projects
- clients
- documents
- tasks
- team

### Phase 5 — Architecture/Engineering

Complete:

- design workflow
- drawings
- engineering
- BOQ
- estimation

### Phase 6 — Construction Management

Complete:

- materials
- inventory
- labour
- contractors
- expenses
- payments

### Phase 7 — Financial

Complete:

- invoices
- client billing
- payment tracking
- financial dashboard

### Phase 8 — AI

Complete:

- AI Gateway
- provider configuration
- AI service architecture
- agent-ready infrastructure

### Phase 9 — Outputs

Complete:

- reports
- PDFs
- presentations
- visualization outputs

### Phase 10 — QA

Run:

**Lint → Typecheck → Unit Test → Integration Test → E2E Test → Browser QA → Security Audit → Performance Audit → Production Build**

### Phase 11 — Final Polish

Fix all remaining issues and verify the complete user journey.

---

# 50. CRITICAL RULE — DO NOT STOP AT ANALYSIS

Do not respond with only:

- "I found these issues"
- "Here are recommendations"
- "This needs backend"
- "This button is not connected"
- "You should implement..."

Actually implement the required fixes when the environment permits it.

If something genuinely cannot be implemented because an external dependency, API key, backend service, or third-party account is missing:

1. identify exactly what is missing
2. implement everything that can be completed without it
3. create the correct integration boundary
4. add proper error handling
5. clearly mark the remaining dependency
6. do not fake successful functionality

---

# 51. ACCEPTANCE CRITERIA

The project is considered complete only when:

- [ ] Application builds successfully
- [ ] No blocking TypeScript/JavaScript errors
- [ ] No broken primary routes
- [ ] Authentication works
- [ ] Authorization works
- [ ] Main dashboard works
- [ ] Project creation works
- [ ] Project editing works
- [ ] Project persistence works
- [ ] Client management works
- [ ] Team management works
- [ ] Document library works
- [ ] File upload works
- [ ] DWG/SKP/SKB storage workflow works where supported
- [ ] Design workflow works
- [ ] BOQ workflow works
- [ ] Material management works
- [ ] Labour management works
- [ ] Contractor management works
- [ ] Expense management works
- [ ] Payment management works
- [ ] Invoice workflow works
- [ ] Financial dashboard uses real data
- [ ] Reports work
- [ ] Output center works
- [ ] AI Gateway works where credentials are available
- [ ] Settings work
- [ ] Team collaboration works
- [ ] Error states work
- [ ] Loading states work
- [ ] Empty states work
- [ ] Responsive design works
- [ ] Accessibility issues are addressed
- [ ] Security issues are addressed
- [ ] Automated tests pass
- [ ] E2E critical workflows pass
- [ ] Production build succeeds
- [ ] No critical console errors
- [ ] No obvious dead buttons
- [ ] No important feature remains UI-only without being clearly marked
- [ ] Existing design and SAAM branding remain intact

---

# 52. FINAL VERIFICATION REPORT

At the end provide a concise implementation report containing:

## Completed

List all completed modules.

## Fixed

List the important bugs/errors fixed.

## Tested

List:

- unit tests
- integration tests
- E2E tests
- browser tests
- build tests

## Remaining

List only genuine blockers or external dependencies.

For every remaining item explain:

**Problem → Why it remains → Required action**

## Technical Changes

Summarize:

- architecture changes
- database changes
- API changes
- security changes
- performance changes

## Final Status

Use exactly one:

**PRODUCTION READY**

or

**READY WITH EXTERNAL DEPENDENCIES**

or

**NOT READY**

Do not claim "production ready" if critical functionality remains broken.

---

# 53. FINAL PRINCIPLE

Treat this as an **existing product that must be completed**, not as a visual mockup that needs another redesign.

The target architecture is:

**SAAM Architect**

→ Dashboard  
→ Projects  
→ Clients  
→ Design Studio  
→ Architecture  
→ Engineering  
→ BIM/CAD  
→ BOQ & Estimation  
→ Materials & Inventory  
→ Labour & Attendance  
→ Contractors  
→ Expenses  
→ Payments  
→ Client Billing  
→ Documents  
→ Reports  
→ Outputs  
→ Team Collaboration  
→ AI Gateway  
→ AI Agents  
→ Settings  
→ Backup / Recovery

The final result must be a **connected system**, not a collection of disconnected screens.

Every important action should follow:

**User Action → Validation → Application Logic → API → Database/Storage → Response → UI Update → Audit Log**

Complete the system end-to-end, preserve the existing frontend design, fix errors, test aggressively, and only declare completion after the application has passed the full verification process.
