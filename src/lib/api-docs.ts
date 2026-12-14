// Documentación de la API de compañías. La usa la página /developers/api y una prueba
// comprueba que coincide con las rutas reales del servidor.

export type ApiDocRoute = {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  // Igual que en el servidor (":id" en cada parámetro)
  path: string;
  // Como se muestra en la documentación
  display: string;
  module: string | null;
  summary: string;
  query?: { name: string; description: string }[];
  body?: string;
  notes?: string;
};
export type ApiDocGroup = { title: string; description: string; routes: ApiDocRoute[] };

export const API_BASE_URL = "https://jcmrealtygroup.com/api/v1";

export const API_GROUPS: ApiDocGroup[] = [
  {
    title: "Account",
    description: "Check which company and key you are using and which modules the key can use.",
    routes: [
      {
        method: "GET",
        path: "/me",
        display: "/me",
        module: null,
        summary: "Company, key type and the modules available to the key.",
      },
    ],
  },
  {
    title: "Properties",
    description:
      "Your company's listings. Field names are camelCase; ids for categories and features come from /categories and /property-options.",
    routes: [
      {
        method: "GET",
        path: "/properties",
        display: "/properties",
        module: "properties",
        summary: "List your properties.",
        query: [
          { name: "status", description: "active, inactive, rented or to_edit" },
          { name: "search", description: "Address, city or ZIP code" },
          { name: "page, limit", description: "Pagination (limit up to 100, default 20)" },
        ],
      },
      {
        method: "GET",
        path: "/properties/:id",
        display: "/properties/{id}",
        module: "properties",
        summary: "All the fields of one property, with its photos.",
      },
      {
        method: "POST",
        path: "/properties",
        display: "/properties",
        module: "properties",
        summary: "Create a property.",
        body: `{
  "categoryId": "…",
  "address": "123 Main St",
  "city": "Lynn",
  "state": "MA",
  "zipCode": "01902",
  "unitType": "Unit 2",
  "bathrooms": "1",
  "squareFeet": 850,
  "rent": 2200,
  "deposit": 2200,
  "availableDate": "2027-01-01",
  "amenityIds": [],
  "utilityIds": [],
  "petFriendly": false,
  "incomeToRentRatio": 3,
  "description": "Bright 2-bedroom apartment…",
  "status": "active"
}`,
        notes:
          "Optional: slug, virtualTourUrl, leaseTermId, parkingTypeId, parkingSpot, coolingSystemId, heatingSystemId, laundryId, maxPets, allowCats, allowSmallDogs, smallDogMaxWeight, allowLargeDogs, allowEvictionOlderThan5Years, restrictions, internalRestrictions.",
      },
      {
        method: "PATCH",
        path: "/properties/:id",
        display: "/properties/{id}",
        module: "properties",
        summary: "Change only the fields you send.",
        body: `{ "rent": 2300, "status": "inactive" }`,
        notes:
          'If the property is rented by a client and you change its status, send "releaseRental": true; the client goes back to their previous status.',
      },
      {
        method: "DELETE",
        path: "/properties/:id",
        display: "/properties/{id}",
        module: "properties",
        summary: "Delete a property and its photos.",
      },
      {
        method: "GET",
        path: "/properties/:id/images",
        display: "/properties/{id}/images",
        module: "properties",
        summary: "Photos of a property.",
      },
      {
        method: "POST",
        path: "/properties/:id/images",
        display: "/properties/{id}/images",
        module: "properties",
        summary: "Upload photos (multipart/form-data, one or more fields named file).",
        notes: "JPG, PNG, WEBP or GIF, up to 5 MB each, at most 25 photos per property.",
      },
      {
        method: "DELETE",
        path: "/properties/:id/images/:id",
        display: "/properties/{id}/images/{imageId}",
        module: "properties",
        summary: "Delete one photo.",
      },
      {
        method: "GET",
        path: "/categories",
        display: "/categories",
        module: "properties",
        summary: "Property categories (the same for every company).",
      },
      {
        method: "GET",
        path: "/property-options",
        display: "/property-options",
        module: "properties",
        summary: "Lease terms, parking, cooling, heating, laundry, amenities and utilities.",
      },
    ],
  },
  {
    title: "Clients",
    description: "Clients linked to your company, their status and notes.",
    routes: [
      {
        method: "GET",
        path: "/clients",
        display: "/clients",
        module: "clients",
        summary: "List clients (20 per page).",
        query: [
          { name: "search", description: "Name, email or phone" },
          {
            name: "status",
            description:
              "new, qualified, showing, application, approved, rejected, disqualified, rented",
          },
          { name: "agent, property", description: "Assigned agent id / property of interest id" },
          { name: "from, to", description: "Registration date (YYYY-MM-DD)" },
          { name: "qualification, application, showing", description: "yes or no" },
          { name: "page", description: "Page number" },
        ],
      },
      {
        method: "GET",
        path: "/clients/:id",
        display: "/clients/{id}",
        module: "clients",
        summary:
          "A client with status, assigned agent, property of interest, qualification and application ids.",
      },
      {
        method: "GET",
        path: "/clients/:id/status-history",
        display: "/clients/{id}/status-history",
        module: "clients",
        summary: "Status changes of a client.",
      },
      {
        method: "PUT",
        path: "/clients/:id/status",
        display: "/clients/{id}/status",
        module: "clients",
        summary: "Change the client's status.",
        body: `{ "status": "rented", "propertyId": "…" }`,
        notes: 'propertyId is required when the status is "rented".',
      },
      {
        method: "PUT",
        path: "/clients/:id/assignment",
        display: "/clients/{id}/assignment",
        module: "clients_assign",
        summary: "Assign an agent and a property of interest.",
        body: `{ "agentId": "…", "propertyOfInterestId": "…" }`,
        notes: "Use null to remove either one. Agent ids come from /agents.",
      },
      {
        method: "GET",
        path: "/agents",
        display: "/agents",
        module: "clients",
        summary: "Team members that can be assigned to clients.",
      },
      {
        method: "GET",
        path: "/clients/:id/notes",
        display: "/clients/{id}/notes",
        module: "clients",
        summary: "Internal notes about a client.",
      },
      {
        method: "POST",
        path: "/clients/:id/notes",
        display: "/clients/{id}/notes",
        module: "clients",
        summary: "Add an internal note.",
        body: `{ "body": "Called the client, will visit on Monday." }`,
      },
    ],
  },
  {
    title: "Qualifications",
    description:
      'Rental qualifications. "answers" uses the same fields as the website form (for example name, last_name, has_voucher, bedrooms, rent_budget, showing_time). They are synced with Airtable automatically.',
    routes: [
      {
        method: "GET",
        path: "/qualifications",
        display: "/qualifications",
        module: "qualifications",
        summary: "List qualifications of your clients and walk-ins.",
        query: [
          { name: "type", description: "standard, voucher or walkin" },
          { name: "clientId", description: "Only this client" },
          { name: "search", description: "Name, email or phone" },
          { name: "updatedSince", description: "ISO date-time; changes after it" },
          { name: "page, limit", description: "Pagination" },
        ],
      },
      {
        method: "GET",
        path: "/qualifications/:id",
        display: "/qualifications/{id}",
        module: "qualifications",
        summary: "One qualification with all its answers.",
      },
      {
        method: "POST",
        path: "/qualifications",
        display: "/qualifications",
        module: "qualifications",
        summary: "Create a qualification (clientId null = walk-in).",
        body: `{ "clientId": "…", "answers": { "name": "Ana", "last_name": "Diaz", "phone": "+16175551234", "email": "ana@mail.com", "cities": ["Lynn"], "has_voucher": false, … } }`,
        notes: "All required answers of the form must be included, as in the website.",
      },
      {
        method: "PATCH",
        path: "/qualifications/:id",
        display: "/qualifications/{id}",
        module: "qualifications",
        summary: "Change only the answers you send.",
        body: `{ "answers": { "rent_budget": "$2,000 to $2,500" } }`,
        notes:
          'If you link it to a client that already has another qualification, send "confirmOverwrite": true. PUT replaces all the answers.',
      },
      {
        method: "PUT",
        path: "/qualifications/:id",
        display: "/qualifications/{id}",
        module: "qualifications",
        summary: "Replace all the answers.",
      },
    ],
  },
  {
    title: "Applications",
    description: "Rental applications of your clients (documents are managed on the website).",
    routes: [
      {
        method: "GET",
        path: "/applications",
        display: "/applications",
        module: "applications",
        summary: "List applications.",
        query: [
          { name: "clientId", description: "Only this client" },
          { name: "search", description: "Name, email or phone" },
          { name: "page, limit", description: "Pagination" },
        ],
      },
      {
        method: "GET",
        path: "/applications/:id",
        display: "/applications/{id}",
        module: "applications",
        summary: "One application with all its answers.",
      },
      {
        method: "POST",
        path: "/applications",
        display: "/applications",
        module: "applications",
        summary: "Create an application for a client.",
        body: `{ "clientId": "…", "answers": { … } }`,
      },
      {
        method: "PATCH",
        path: "/applications/:id",
        display: "/applications/{id}",
        module: "applications",
        summary: "Change only the answers you send (PUT replaces all).",
      },
      {
        method: "PUT",
        path: "/applications/:id",
        display: "/applications/{id}",
        module: "applications",
        summary: "Replace all the answers.",
      },
      {
        method: "GET",
        path: "/clients/:id/property-applications",
        display: "/clients/{id}/property-applications",
        module: "applications",
        summary: "Applications of a client sent to property owners.",
      },
      {
        method: "POST",
        path: "/property-applications",
        display: "/property-applications",
        module: "applications",
        summary: "Send a client's application to the owner of a property.",
        body: `{ "clientId": "…", "propertyId": "…", "note": "Strong applicant" }`,
      },
      {
        method: "POST",
        path: "/property-applications/:id/withdraw",
        display: "/property-applications/{id}/withdraw",
        module: "applications",
        summary: "Withdraw an application sent to an owner.",
      },
    ],
  },
  {
    title: "Owner reviews",
    description: "Applications sent to your properties for your approval.",
    routes: [
      {
        method: "GET",
        path: "/owner-reviews",
        display: "/owner-reviews",
        module: "owner_reviews",
        summary: "List applications sent to your properties.",
        query: [
          { name: "status", description: "sent, approved, rejected, withdrawn or all" },
          { name: "page, limit", description: "Pagination" },
        ],
      },
      {
        method: "GET",
        path: "/owner-reviews/:id",
        display: "/owner-reviews/{id}",
        module: "owner_reviews",
        summary: "One review with the client's application.",
      },
      {
        method: "POST",
        path: "/owner-reviews/:id/decision",
        display: "/owner-reviews/{id}/decision",
        module: "owner_reviews",
        summary: "Approve or reject.",
        body: `{ "decision": "rejected", "note": "Income below 3x the rent" }`,
        notes: "A note is required to reject.",
      },
    ],
  },
  {
    title: "Showings",
    description: "Property visits. Times are 30-minute slots from /showing-times.",
    routes: [
      {
        method: "GET",
        path: "/showings",
        display: "/showings",
        module: "showings",
        summary: "List showings.",
        query: [
          { name: "status", description: "pending, confirmed, completed or cancelled" },
          { name: "clientId, propertyId", description: "Filter by client or property" },
          { name: "dateFrom, dateTo", description: "YYYY-MM-DD" },
          { name: "sort", description: "asc (default) or desc" },
          { name: "page, limit", description: "Pagination" },
        ],
      },
      {
        method: "GET",
        path: "/showings/:id",
        display: "/showings/{id}",
        module: "showings",
        summary: "One showing.",
      },
      {
        method: "GET",
        path: "/showing-times",
        display: "/showing-times",
        module: "showings",
        summary: 'Valid time slots, for example "9:00am / 9:30am".',
      },
      {
        method: "POST",
        path: "/showings",
        display: "/showings",
        module: "showings",
        summary: "Schedule a showing.",
        body: `{ "clientId": "…", "propertyId": "…", "date": "2027-01-05", "time": "9:00am / 9:30am", "status": "pending" }`,
      },
      {
        method: "PATCH",
        path: "/showings/:id",
        display: "/showings/{id}",
        module: "showings",
        summary: "Change the status and/or reschedule.",
        body: `{ "status": "confirmed" }  or  { "date": "2027-01-06", "time": "10:00am / 10:30am" }`,
      },
      {
        method: "DELETE",
        path: "/showings/:id",
        display: "/showings/{id}",
        module: "showings",
        summary: 'Delete a showing (needs the "showings_all" module).',
      },
    ],
  },
];

export const API_ROUTES: ApiDocRoute[] = API_GROUPS.flatMap((g) => g.routes);

export const API_ERRORS = [
  {
    status: 400,
    code: "invalid_request",
    meaning: "A field is missing or not valid. details lists each field.",
  },
  {
    status: 401,
    code: "unauthorized / key_revoked / key_expired",
    meaning: "The key is missing, wrong, revoked or expired.",
  },
  { status: 403, code: "read_only_key", meaning: "A read-only key tried to make a change." },
  {
    status: 403,
    code: "module_not_enabled / forbidden",
    meaning: "The company owner doesn't have that permission.",
  },
  {
    status: 404,
    code: "not_found",
    meaning: "It doesn't exist or doesn't belong to your company.",
  },
  { status: 409, code: "conflict / rental_linked", meaning: "It conflicts with existing data." },
  { status: 415, code: "unsupported_media_type", meaning: "Send JSON (or multipart for photos)." },
  { status: 429, code: "rate_limited", meaning: "Too many requests; wait a minute." },
  { status: 500, code: "server_error", meaning: "Unexpected error; try again." },
];
