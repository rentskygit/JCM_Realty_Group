# src/test
- Component tests mock @/hooks/useCompany globally (setup.ts) so they run as regular company staff; the company selector talks to the server.
- company-isolation.sql holds the cross-company assertions: it creates a temporary second company, always ends in a RAISE and therefore rolls back everything.
